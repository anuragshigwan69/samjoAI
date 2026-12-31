import type { Lesson, Part, Visual } from './src/types/samjo.ts';

/*
 * The fact-check reads a lesson as numbered lines, one for every cell, step, value and paragraph, so that
 * nothing is skimmed over and a mistake can be corrected in its own place without writing the rest again.
 * Whoever reads a wrong value tends to agree with it, so the values in tables, timelines and results are also
 * left blank and filled in again.
 */

export interface Line {
  /** Where in the lesson it stands, such as the row and the column of a table cell. */
  where: string;
  text: string;
  /** Puts a new text in its place. False when the lesson cannot take it. */
  set: (value: string) => boolean;
  /** On the sheet with blanks: a value to fill in, or something that helps to find it. */
  sheet?: 'blank' | 'shown';
  /** Set on the result of a worked example, which cannot change without its steps. */
  resultOf?: Part;
  /** All the lines of the picture it belongs to: a cell only means something in its table. */
  picture?: Line[];
}

export interface Correction {
  line: Line;
  wrong: string;
  right: string;
}

/** A line for a text field of the lesson. */
function field<T, K extends keyof T>(where: string, owner: T, key: K): Line {
  return { where, text: String(owner[key]), set: (value) => { owner[key] = value as T[K]; return true; } };
}
const each = (where: (i: number) => string, texts: string[]) => texts.map((_, i) => field(where(i), texts, i));

/** Short, and with something in it that can be calculated or looked up. */
const checkable = (text: string) => text.length <= 60 && /[\p{Nd}^=√%]|O\(/u.test(text);
const onSheet = (line: Line): Line => ({ ...line, sheet: checkable(line.text) ? 'blank' : 'shown' });

const NUMBER = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i;

function linesOfVisual(v: Visual): Line[] {
  const at = `${v.kind} "${v.title}"`;
  const names = v.items.map((item) => item.label);
  const under = (i: number) => {
    const parent = v.kind === 'tree' && v.links.find((l) => l.to === i);
    return parent ? ` (under item ${parent.from + 1} "${names[parent.from]}")` : '';
  };
  const lines: Line[] = [
    ...v.items.flatMap((item, i) => v.kind === 'timeline' ? [
      // The date is not repeated beside what happened, or the blank would be filled in already.
      onSheet(field(`${at}, date of item ${i + 1}`, item, 'label')),
      { ...field(`${at}, what happened in item ${i + 1}`, item, 'detail'), sheet: 'shown' as const },
    ] : [
      field(`${at}, name of item ${i + 1}${under(i)}`, item, 'label'),
      field(`${at}, item ${i + 1} "${item.label}"`, item, 'detail'),
    ]),
    ...v.links.map((link) => field(`${at}, arrow from "${names[link.from]}" to "${names[link.to]}"`, link, 'label')),
    ...v.rows.flatMap((row) => each((c) => `${at}, ${c ? `row "${row.cells[0]}", ` : 'row heading, '}column "${v.columns[c]}"`, row.cells).map((line, c) => (c ? onSheet(line) : line))),
    ...v.series.map((s): Line => ({
      where: `${at}, ${[s.name, v.yLabel].filter(Boolean).join(', ')} for each ${v.xLabel}`,
      text: s.points.map((p) => `${p.x} → ${p.y}`).join('; '),
      set: (value) => {
        const points = value.split(';').map((pair) => pair.split('→').map((n) => n.trim()));
        if (points.length !== s.points.length || !points.every((p) => p.length === 2 && p.every((n) => NUMBER.test(n)))) return false;
        s.points = points.map(([x, y]) => ({ x: Number(x), y: Number(y) })).sort((a, b) => a.x - b.x);
        return true;
      },
    })),
    ...v.bars.map((bar): Line => ({
      where: `${at}, ${[v.yLabel, bar.label].filter(Boolean).join(', ')}`,
      text: String(bar.value),
      set: (value) => {
        if (!NUMBER.test(value.trim()) || Number(value) < 0) return false;
        bar.value = Number(value);
        return true;
      },
    })),
    field(`${at}, caption`, v, 'caption'),
  ];
  lines.forEach((l) => { l.picture = lines; });
  return lines;
}

const filled = (lines: Line[]) => lines.filter((l) => l.text.trim());

export const linesOfPart = (part: Part): Line[] =>
  filled([
    ...each((i) => `explanation, paragraph ${i + 1}`, part.explanation),
    ...part.terms.map((t) => field(`meaning of "${t.term}"`, t, 'meaning')),
    field('formula', part, 'formula'),
    ...part.visuals.flatMap(linesOfVisual),
    field('example', part, 'example'),
    field('worked example, problem', part.worked, 'problem'),
    ...each((i) => `worked example, step ${i + 1} of the problem ${JSON.stringify(part.worked.problem)}`, part.worked.steps),
    { ...field(`worked example, result of the problem ${JSON.stringify(part.worked.problem)}`, part.worked, 'result'), sheet: /\p{Nd}/u.test(part.worked.result) ? 'blank' : undefined, resultOf: part },
    field('common mistake, with the correct idea', part, 'mistake'),
  ]);

export const linesOfOverview = (lesson: Pick<Lesson, 'explanation' | 'conciseTakeaway'> & { uses: string[] }): Line[] =>
  filled([
    field('definition', lesson.explanation, 'definition'),
    ...each((i) => `overview, paragraph ${i + 1}`, lesson.explanation.body),
    ...each((i) => `key point ${i + 1}`, lesson.explanation.keyPoints),
    ...each((i) => `use ${i + 1}`, lesson.uses),
    field('takeaway', lesson, 'conciseTakeaway'),
  ]);

/** Two numbers that differ no more than rounding does. Whole numbers that may be years have to be the same. */
function close(a: number, b: number, share: number): boolean {
  const year = (n: number) => Number.isInteger(n) && n >= 1000 && n <= 2100;
  return a === b || (!(year(a) && year(b)) && Math.abs(a - b) <= share * Math.abs(b));
}

/** Reads the corrections of the AI. Drops those that change nothing or do not say exactly what to replace. */
export function readCorrections(lines: Line[], raw: Record<string, any>[]): Correction[] {
  return raw.flatMap((c) => {
    const line = lines[Number(c.line) - 1];
    const [wrong, right] = [c.wrong, c.right].map((t) => (typeof t === 'string' ? t.trim() : ''));
    if (!line || !wrong || !right || wrong === right || right.length > wrong.length + 400) return [];
    if (NUMBER.test(wrong) && NUMBER.test(right) && close(Number(right), Number(wrong), 0.005)) return [];
    return line.text.split(wrong).length === 2 ? [{ line, wrong, right }] : [];
  });
}

/** Every number in a text, also when it is written as 5.96 x 10^7. */
const numbersIn = (text: string) =>
  [...text.replace(/(\d),(?=\d{3})/g, '$1').matchAll(/-?\d+(?:\.\d+)?(?:\s*[x×*]\s*10\s*\^?\s*\(?(-?\d+)\)?)?/g)]
    .map((n) => parseFloat(n[0]) * 10 ** Number(n[1] ?? 0));
const allIn = (some: number[], others: number[]) => some.every((x) => others.some((y) => close(x, y, 0.03)));

/**
 * Whether a value that was filled in blind says the same as the line, as far as that can be seen without asking.
 * Other wording and rounding do not count as different, nor do numbers of the problem that a result repeats.
 */
export function agrees(value: string, { text, resultOf }: Line): boolean {
  const plain = (t: string) => t.toLowerCase().replace(/[\s"'`]+/g, '').replace(/[.।]$/, '');
  const [a, b] = [plain(value), plain(text)];
  if (!a || a === '?' || a === b) return true;
  const at = b.indexOf(a);
  if (at >= 0 && !/[\d.,^-]/.test((b[at - 1] ?? ' ') + (b[at + a.length] ?? ' '))) return true;
  const [x, y] = [numbersIn(value), numbersIn(text)];
  if (!x.length || !y.length || (!resultOf && (x.length > 1 || y.length > 1))) return false;
  return allIn(x, y) && allIn(y, [...x, ...numbersIn(resultOf?.worked.problem ?? '')]);
}

/** False when an earlier correction has already changed these words, or the lesson cannot take the new ones. */
export function apply({ line, wrong, right }: Correction): boolean {
  if (line.text.split(wrong).length !== 2) return false;
  const corrected = line.text.replace(wrong, () => right);
  if (!line.set(corrected)) return false;
  line.text = corrected;
  return true;
}
