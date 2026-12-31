import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import type { Link, Visual as VisualData } from '../types/samjo';

/* Pictures of the real topic, drawn from data, so every label is exact and in the student's own language. */

type Item = VisualData['items'][number];

function useWidth(): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const sizes = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    sizes.observe(ref.current!);
    return () => sizes.disconnect();
  }, []);
  return [ref, width];
}

const Number = ({ n }: { n: number }) => (
  <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent font-semibold leading-none tabular-nums text-white">{n}</span>
);

/** Steps joined by a line: numbered for a process, plain marks for moments in time. */
function Steps({ items, numbered }: { items: Item[]; numbered: boolean }) {
  return (
    <ol>
      {items.map((item, i) => (
        <li key={i} className="relative flex gap-4 pb-6 last:pb-0">
          {i < items.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[0.94rem] top-8 w-0.5 bg-accent/35" />}
          {numbered ? <Number n={i + 1} /> : (
            <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center"><span className="h-3.5 w-3.5 rounded-full bg-accent" /></span>
          )}
          <div className="min-w-0 pt-0.5">
            <p className="text-lg font-semibold leading-snug">{item.label}</p>
            {item.detail && <p className="mt-1 leading-normal text-ink-soft">{item.detail}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

type Spot = { x: number; y: number };
type Box = Spot & { w: number; h: number };

/** The size of a label on an arrow, wrapped at 8.25rem. */
function labelSize(text: string): { w: number; h: number } {
  const pen = (labelSize.pen ??= document.createElement('canvas').getContext('2d')!);
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  pen.font = `500 ${rem * 0.9}px ${getComputedStyle(document.body).fontFamily}`;
  let widest = 0, line = '', lines = 1;
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && pen.measureText(longer).width > rem * 8.25) { lines++; line = word; } else line = longer;
    widest = Math.max(widest, pen.measureText(line).width);
  }
  return { w: Math.ceil(widest + rem * 0.75) + 2, h: Math.ceil(lines * rem * 1.125) };
}
labelSize.pen = undefined as CanvasRenderingContext2D | undefined;

/** Puts each label on its arrow, or beside it, wherever it hides the least. Gives up when one of them has no clean place. */
function placeLabels(curves: { at: (t: number) => Spot; label: string }[], boxes: Box[], width: number, height: number): (Box | null)[] | null {
  const steps = Array.from({ length: 41 }, (_, i) => i / 40);
  const lines = curves.map((c) => steps.map(c.at));
  const taken = [...boxes];
  const overlap = (a: Box, b: Box, gap: number) =>
    Math.max(0, (a.w + b.w) / 2 + gap - Math.abs(a.x - b.x)) * Math.max(0, (a.h + b.h) / 2 + gap - Math.abs(a.y - b.y));

  const placed: (Box | null)[] = [];
  for (const [own, { at, label }] of curves.entries()) {
    if (!label) { placed.push(null); continue; }
    const { w, h } = labelSize(label);
    let best: Box | null = null, least = Infinity;
    for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) {
      const p = at(t), before = at(t - 0.05), after = at(t + 0.05);
      const long = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      const across = { x: -(after.y - before.y) / long, y: (after.x - before.x) / long };
      const clear = (Math.abs(across.x) * w + Math.abs(across.y) * h) / 2 + 5;
      for (const side of [0, 1, -1]) {
        const box = { x: p.x + across.x * clear * side, y: p.y + across.y * clear * side, w, h };
        const out = Math.max(0, w / 2 - box.x, box.x + w / 2 - width, h / 2 - box.y, box.y + h / 2 - height);
        // A label on its arrow reads best, so beside it costs as much as hiding a third of it.
        let cost = (side ? 0.33 : 0) + Math.abs(t - 0.5) * 0.3 + out;
        for (const b of taken) cost += overlap(box, b, 4) / 60;
        lines.forEach((line, i) => {
          const hidden = line.map((q) => Math.abs(q.x - box.x) < w / 2 && Math.abs(q.y - box.y) < h / 2);
          cost += (hidden.filter(Boolean).length / line.length) * (i === own ? 1 : 2);
          if (hidden[hidden.length - 1] || hidden[hidden.length - 3]) cost += 2; // an arrow without its head says nothing
        });
        if (cost < least) { least = cost; best = box; }
      }
    }
    if (!best || least > 0.6) return null;
    taken.push(best);
    placed.push(best);
  }
  return placed;
}

/** Things around a ring with arrows between them. */
export function Ring({ items, links }: { items: Item[]; links: Link[] }) {
  const [ref, width] = useWidth();
  const arrow = useId();
  const count = items.length;
  const wide = width >= 520;
  const nodeW = Math.min(180, width * (count > 6 ? 0.25 : 0.29));
  const nodeH = wide ? 62 : 58;
  const height = count === 2 ? 150 : Math.min(width * (wide ? 0.8 : 1.12), 330 + count * 34);
  const place = items.map((_, i) => {
    const turn = (count === 2 ? Math.PI : -Math.PI / 2) + (i * 2 * Math.PI) / count;
    return { x: width / 2 + Math.cos(turn) * (width / 2 - nodeW / 2 - 2), y: height / 2 + Math.sin(turn) * (height / 2 - nodeH / 2 - 2) };
  });

  const drawn = links.map(({ from, to, label }) => {
    const a = place[from], b = place[to];
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    // Bent a little to its own side, so that there and back are two separate arrows.
    const both = links.some((l) => l.from === to && l.to === from);
    const bend = both ? 26 : 0;
    const mid = { x: (a.x + b.x) / 2 - ((b.y - a.y) / long) * bend * 2, y: (a.y + b.y) / 2 + ((b.x - a.x) / long) * bend * 2 };
    /** Where the line from the middle of a box towards `target` leaves the box. */
    const edge = (p: { x: number; y: number }, target: { x: number; y: number }, gap: number) => {
      const dx = target.x - p.x, dy = target.y - p.y;
      const reach = Math.min((nodeW / 2 + gap) / (Math.abs(dx) || 0.001), (nodeH / 2 + gap) / (Math.abs(dy) || 0.001));
      return { x: p.x + dx * reach, y: p.y + dy * reach };
    };
    const start = edge(a, mid, 2), end = edge(b, mid, 5);
    const at = (t: number) => {
      const on = (k: 'x' | 'y') => (1 - t) ** 2 * start[k] + 2 * t * (1 - t) * mid[k] + t ** 2 * end[k];
      return { x: on('x'), y: on('y') };
    };
    return { d: `M${start.x},${start.y} Q${mid.x},${mid.y} ${end.x},${end.y}`, at, label };
  });
  const labels = wide ? placeLabels(drawn, place.map((p) => ({ ...p, w: nodeW, h: nodeH })), width, height) : null;

  return (
    <div>
      <div ref={ref} className="relative" style={{ height: width ? height : 320 }}>
        {width > 0 && (
          <>
            <svg aria-hidden="true" width={width} height={height} className="absolute inset-0 overflow-visible">
              <defs>
                <marker id={arrow} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                  <path d="M0,0 L10,5 L0,10 z" fill="var(--color-accent)" />
                </marker>
              </defs>
              {drawn.map((l, i) => <path key={i} d={l.d} fill="none" stroke="var(--color-accent)" strokeWidth="2" markerEnd={`url(#${arrow})`} />)}
            </svg>
            {labels?.map((box, i) => box && (
              <span key={i} aria-hidden="true" className="absolute -translate-x-1/2 -translate-y-1/2 rounded bg-white px-1.5 text-center text-[0.9rem] font-medium leading-tight text-story" style={{ left: box.x, top: box.y, width: box.w }}>{links[i].label}</span>
            ))}
            {items.map((item, i) => (
              <div
                key={i}
                className={`absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-lg bg-accent-deep px-2 text-center font-semibold leading-tight text-white ${wide ? 'text-base' : 'text-[0.82rem]'}`}
                style={{ left: place[i].x, top: place[i].y, width: nodeW, height: nodeH }}
              >
                <span className="line-clamp-3 min-w-0 hyphens-auto break-words">{i + 1}. {item.label}</span>
              </div>
            ))}
          </>
        )}
      </div>
      {/* Where the arrows have no room for their words, the words go below. Screen readers always get them here. */}
      {links.some((l) => l.label) && (
        <ul className={labels ? 'sr-only' : 'mt-5 space-y-1.5 text-[0.95rem] leading-snug'}>
          {links.map((l, i) => l.label && (
            <li key={i}>{items[l.from].label} <span className="font-semibold text-story">→ {l.label} →</span> {items[l.to].label}</li>
          ))}
        </ul>
      )}
      {items.some((i) => i.detail) && (
        <ol className="mt-7 grid gap-x-8 gap-y-4 @xl:grid-cols-2">
          {items.map((item, i) => (
            <li key={i} className="flex gap-3">
              <Number n={i + 1} />
              <p className="min-w-0 pt-0.5 leading-normal"><span className="font-semibold">{item.label}. </span><span className="text-ink-soft">{item.detail}</span></p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Tree({ items, links }: { items: Item[]; links: Link[] }) {
  // Every item hangs under one parent. What the AI left loose hangs under the root.
  const parent = items.map((_, i) => (i === 0 ? -1 : links.find((l) => l.to === i)?.from ?? 0));
  const reachesRoot = (i: number) => {
    let at = i;
    for (let k = 0; k < items.length && at > 0; k++) at = parent[at];
    return at === 0;
  };
  items.forEach((_, i) => { if (i && !reachesRoot(i)) parent[i] = 0; });
  const childrenOf = (i: number) => items.map((_, k) => k).filter((k) => parent[k] === i);

  const branch = (i: number): ReactNode => {
    const below = childrenOf(i);
    return (
      <li key={i} className="relative pl-6 before:absolute before:left-0 before:top-3.5 before:h-0.5 before:w-4 before:bg-accent/40">
        <p className="font-semibold leading-snug">{items[i].label}</p>
        {items[i].detail && <p className="mt-0.5 leading-normal text-ink-soft">{items[i].detail}</p>}
        {below.length > 0 && <ul className="mt-3 space-y-3 border-l-2 border-accent/40">{below.map(branch)}</ul>}
      </li>
    );
  };
  const main = childrenOf(0);
  return (
    <div>
      <div className="mx-auto w-fit max-w-full rounded-lg bg-accent-deep px-6 py-3 text-center text-white">
        <p className="text-lg font-semibold leading-snug">{items[0].label}</p>
        {items[0].detail && <p className="mt-0.5 max-w-[52ch] leading-snug text-white/85">{items[0].detail}</p>}
      </div>
      <div aria-hidden="true" className="mx-auto h-6 w-0.5 bg-accent/40" />
      <ul className={`grid gap-4 ${main.length === 3 || main.length > 4 ? '@xl:grid-cols-3' : main.length > 1 ? '@xl:grid-cols-2' : ''}`}>
        {main.map((i) => (
          <li key={i} className="rounded-lg border-t-3 border-accent bg-page p-4">
            <p className="text-lg font-semibold leading-snug">{items[i].label}</p>
            {items[i].detail && <p className="mt-1 leading-normal text-ink-soft">{items[i].detail}</p>}
            {childrenOf(i).length > 0 && <ul className="mt-3 space-y-3 border-l-2 border-accent/40">{childrenOf(i).map(branch)}</ul>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Layers({ items }: { items: Item[] }) {
  return (
    <ol className="space-y-1">
      {items.map((item, i) => (
        <li key={i} className="grid overflow-hidden rounded-md @lg:grid-cols-[13rem_1fr]">
          <p className="flex items-center px-4 py-3 text-lg font-semibold leading-snug text-white" style={{ backgroundColor: `color-mix(in oklab, var(--color-accent-deep) ${(100 * i) / Math.max(1, items.length - 1)}%, var(--color-accent))` }}>{item.label}</p>
          <p className="bg-page px-4 py-3 leading-normal text-ink-soft">{item.detail}</p>
        </li>
      ))}
    </ol>
  );
}

function Table({ columns, rows, title }: { columns: string[]; rows: { cells: string[] }[]; title: string }) {
  return (
    <div className="overflow-x-auto rounded-md" role="region" aria-label={title} tabIndex={0}>
      <table className="w-full border-collapse text-left leading-snug">
        <thead>
          <tr>{columns.map((c, i) => <th key={i} scope="col" className="min-w-16 bg-accent-deep px-3 py-3 align-bottom font-semibold text-white">{c}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="border-b border-line last:border-0 odd:bg-page">
              {row.cells.map((cell, c) => c === 0
                ? <th key={c} scope="row" className="px-3 py-3 align-top font-semibold">{cell}</th>
                : <td key={c} className="px-3 py-3 align-top">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Red, ochre and blue: checked to stay apart for colour-blind students, always in this order. */
const SERIES = ['#a8172d', '#c07a10', '#1f6fa8'];
const show = (n: number) => (Math.abs(n) >= 1e6 || (n !== 0 && Math.abs(n) < 0.001) ? n.toExponential(1) : n.toLocaleString('en-IN', { maximumFractionDigits: 3 }));

/** Round values that cover the range. */
function ticks(min: number, max: number, wanted: number): number[] {
  const rough = (max - min) / wanted || 1;
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * size).find((s) => s >= rough)!;
  const first = Math.floor(min / step + 1e-9);
  const last = Math.ceil(max / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) => +((first + i) * step).toPrecision(12));
}

function LineChart({ visual }: { visual: VisualData }) {
  const { series, xLabel, yLabel, title } = visual;
  const [ref, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const xs = [...new Set(series.flatMap((s) => s.points.map((p) => p.x)))].sort((a, b) => a - b);
  const ys = series.flatMap((s) => s.points.map((p) => p.y));
  const yTicks = ticks(Math.min(0, ...ys), Math.max(...ys, Math.min(...ys) + 1e-9), 5);
  const xTicks = ticks(xs[0], xs[xs.length - 1], width < 480 ? 4 : 7).filter((t) => t >= xs[0] && t <= xs[xs.length - 1]);
  const height = 300;
  const left = 14 + Math.max(...yTicks.map((t) => show(t).length)) * 8.5, right = 16, top = 12, bottom = 30;
  const [low, high] = [yTicks[0], yTicks[yTicks.length - 1]];
  const px = (x: number) => left + ((x - xs[0]) / (xs[xs.length - 1] - xs[0] || 1)) * (width - left - right);
  const py = (y: number) => top + (1 - (y - low) / (high - low || 1)) * (height - top - bottom);

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setAt(xs.reduce((best, v, i) => (Math.abs(px(v) - x) < Math.abs(px(xs[best]) - x) ? i : best), 0));
  };
  const step = (e: KeyboardEvent) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setAt((v) => Math.max(0, Math.min(xs.length - 1, (v ?? (move > 0 ? -1 : xs.length)) + move)));
  };
  const now = at === null ? null : series.map((s) => s.points.find((p) => p.x === xs[at])?.y);

  return (
    <div>
      {series.length > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-6 gap-y-1">
          {series.map((s, i) => <li key={i} className="flex items-center gap-2 leading-snug"><span aria-hidden="true" className="h-1 w-6 rounded-full" style={{ backgroundColor: SERIES[i] }} /> {s.name}</li>)}
        </ul>
      )}
      <p className="text-ink-soft">{yLabel}</p>
      <div ref={ref} className="relative" style={{ height }}>
        {width > 0 && (
          <svg
            width={width} height={height} role="img" aria-label={title} tabIndex={0} className="touch-pan-y text-[0.85rem]"
            onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onKeyDown={step} onBlur={() => setAt(null)}
          >
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={left} x2={width - right} y1={py(t)} y2={py(t)} stroke="var(--color-line)" strokeWidth={t === 0 ? 2 : 1} />
                <text x={left - 8} y={py(t)} dy="0.33em" textAnchor="end" fill="var(--color-ink-soft)">{show(t)}</text>
              </g>
            ))}
            {xTicks.map((t) => <text key={t} x={px(t)} y={height - 8} textAnchor="middle" fill="var(--color-ink-soft)">{show(t)}</text>)}
            {at !== null && <line x1={px(xs[at])} x2={px(xs[at])} y1={top} y2={height - bottom} stroke="var(--color-ink-soft)" />}
            {series.map((s, i) => (
              <g key={i}>
                <path d={s.points.map((p, k) => `${k ? 'L' : 'M'}${px(p.x)},${py(p.y)}`).join('')} fill="none" stroke={SERIES[i]} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                {now && now[i] !== undefined && <circle cx={px(xs[at!])} cy={py(now[i])} r="5" fill={SERIES[i]} stroke="#fff" strokeWidth="2" />}
              </g>
            ))}
          </svg>
        )}
        {now && (
          <div role="status" className="pointer-events-none absolute top-2 z-10 max-w-56 rounded-md bg-ink px-3 py-2 leading-snug text-white" style={px(xs[at!]) > width / 2 ? { right: width - px(xs[at!]) + 12 } : { left: px(xs[at!]) + 12 }}>
            <p className="text-[0.85rem] text-white/85">{xLabel}: {show(xs[at!])}</p>
            {series.map((s, i) => now[i] !== undefined && (
              <p key={i} className="flex items-center gap-2"><span aria-hidden="true" className="h-0.5 w-3 shrink-0" style={{ backgroundColor: SERIES[i], outline: '1px solid #fff' }} /><strong>{show(now[i])}</strong> <span className="text-[0.85rem] text-white/85">{s.name}</span></p>
            ))}
          </div>
        )}
      </div>
      <p className="text-center text-ink-soft">{xLabel}</p>
      <details className="mt-3">
        <summary className="w-fit cursor-pointer font-medium text-accent">Show the numbers</summary>
        <div className="mt-3">
          <Table title={title} columns={[xLabel, ...series.map((s) => s.name || yLabel)]} rows={xs.map((x) => ({ cells: [show(x), ...series.map((s) => { const y = s.points.find((p) => p.x === x)?.y; return y === undefined ? '' : show(y); })] }))} />
        </div>
      </details>
    </div>
  );
}

function Bars({ bars, unit }: { bars: VisualData['bars']; unit: string }) {
  const most = Math.max(...bars.map((b) => b.value));
  return (
    <div>
      {unit && <p className="mb-3 text-ink-soft">{unit}</p>}
      <ul className="space-y-3">
        {bars.map((bar, i) => (
          <li key={i} className="group">
            <p className="leading-snug">{bar.label}</p>
            <div className="mt-1 flex items-center gap-2.5">
              <span aria-hidden="true" className="h-5 min-w-0.5 rounded-r transition-colors group-hover:!bg-accent-deep" style={{ width: `${(bar.value / most) * 78}%`, backgroundColor: SERIES[0] }} />
              <strong className="tabular-nums">{show(bar.value)}</strong>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Drawing({ visual }: { visual: VisualData }) {
  const { kind, items, links } = visual;
  switch (kind) {
    case 'flow': return <Steps items={items} numbered />;
    case 'timeline': return <Steps items={items} numbered={false} />;
    case 'cycle': return <Ring items={items} links={items.map((_, i) => ({ from: i, to: (i + 1) % items.length, label: '' }))} />;
    case 'network': return <Ring items={items} links={links} />;
    case 'tree': return <Tree items={items} links={links} />;
    case 'layers': return <Layers items={items} />;
    case 'table': return <Table columns={visual.columns} rows={visual.rows} title={visual.title} />;
    case 'line': return <LineChart visual={visual} />;
    case 'bars': return <Bars bars={visual.bars} unit={visual.yLabel} />;
  }
}

export function Visual({ visual }: { visual: VisualData }) {
  return (
    <figure className="@container min-w-0 rounded-xl border border-line bg-white p-5 sm:p-7">
      <h4 className="mb-5 text-xl font-semibold leading-snug text-accent">{visual.title}</h4>
      <Drawing visual={visual} />
      {visual.caption && <figcaption className="mt-5 border-t border-line pt-4 leading-normal">{visual.caption}</figcaption>}
    </figure>
  );
}
