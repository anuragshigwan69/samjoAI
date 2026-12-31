import 'dotenv/config';
import crypto from 'crypto';
import dns from 'dns';
import net from 'net';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ACTIONS,
  BACKDROPS,
  LANGUAGES,
  LEVELS,
  LOOKS,
  MOODS,
  PROPS,
  TEST_MARKS,
  VISUALS,
  type Language,
  type Lesson,
  type Level,
  type Link,
  type Part,
  type TestQuestion,
  type Visual,
  type VisualKind,
} from './src/types/samjo.ts';
import { agrees, apply, linesOfOverview, linesOfPart, readCorrections, type Correction, type Line } from './facts.ts';
import { shuffled, varietyBrief, type Told } from './plots.ts';

// Prevent Node.js Happy Eyeballs IPv6 connect timeouts (UND_ERR_CONNECT_TIMEOUT) on Windows networks
net.setDefaultAutoSelectFamily(false);
dns.setDefaultResultOrder('ipv4first');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const MODELS = [...new Set([GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'])];
const FIREBASE_PROJECT_ID: string = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'),
).projectId;

/* ---------- Sign-in check: only signed-in students can use the AI ---------- */

let googleKeys: { expires: number; byId: Map<string, crypto.KeyObject> } | null = null;

async function getGoogleKey(kid: string) {
  if (!googleKeys || googleKeys.expires < Date.now()) {
    const res = await fetch(
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',
    );
    if (!res.ok) throw new Error(`Could not load Google sign-in keys (${res.status})`);
    const { keys } = (await res.json()) as { keys: (crypto.JsonWebKey & { kid: string })[] };
    googleKeys = {
      expires: Date.now() + 60 * 60 * 1000,
      byId: new Map(keys.map((k) => [k.kid, crypto.createPublicKey({ key: k, format: 'jwk' })])),
    };
  }
  return googleKeys.byId.get(kid);
}

/** Returns the user id of a valid Firebase ID token, or null. */
async function verifyToken(token: string): Promise<string | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header: { alg?: string; kid?: string };
  let claims: { aud?: string; iss?: string; sub?: string; exp?: number };
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  } catch {
    return null;
  }
  const claimsOk =
    claims.aud === FIREBASE_PROJECT_ID &&
    claims.iss === `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` &&
    typeof claims.sub === 'string' &&
    claims.sub.length > 0 &&
    typeof claims.exp === 'number' &&
    claims.exp * 1000 > Date.now();
  if (!claimsOk) return null;

  // The local Firebase emulator issues unsigned tokens. Never accepted in production.
  if (!IS_PRODUCTION && process.env.VITE_FIREBASE_EMULATOR === 'true') return claims.sub!;

  if (header.alg !== 'RS256' || !header.kid) return null;
  const key = await getGoogleKey(header.kid);
  if (!key) return null;
  const valid = crypto.verify(
    'RSA-SHA256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    key,
    Buffer.from(parts[2], 'base64url'),
  );
  return valid ? claims.sub! : null;
}

// shortcut: counts live in memory, so each server instance has its own. Use a shared store
// if this ever runs on more than a few instances.
const usage = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS = 40;

async function requireStudent(req: Request, res: Response, next: NextFunction) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const uid = await verifyToken(token);
    if (!uid) {
      res.status(401).json({ error: 'Please sign in again to continue.' });
      return;
    }
    const now = Date.now();
    if (usage.size > 5000) {
      for (const [id, u] of usage) if (u.resetAt < now) usage.delete(id);
    }
    const current = usage.get(uid);
    if (!current || current.resetAt < now) {
      usage.set(uid, { count: 1, resetAt: now + WINDOW_MS });
    } else if (++current.count > MAX_REQUESTS) {
      res.status(429).json({ error: 'You are going very fast! Take a short break and try again in a few minutes.' });
      return;
    }
    next();
  } catch (err) {
    console.error('Sign-in check failed:', err);
    res.status(503).json({ error: 'Could not check your sign-in. Please try again.' });
  }
}

/* ---------- Gemini ---------- */

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') throw new Error('MISSING_GEMINI_API_KEY');
  return new GoogleGenAI({ apiKey });
}

const TOTAL_LIMIT_MS = 75_000;
const QUICK_MODEL = MODELS[1] ?? MODELS[0];

// Models that were just overloaded or beaten by a backup are tried last for a few minutes.
const strugglingUntil = new Map<string, number>();
const markStruggling = (model: string) => strugglingUntil.set(model, Date.now() + 5 * 60 * 1000);

function modelQueue(): string[] {
  const struggling = (m: string) => (strugglingUntil.get(m) ?? 0) > Date.now();
  return [
    ...MODELS.filter((m) => !struggling(m)),
    QUICK_MODEL,
    ...MODELS.filter(struggling),
    QUICK_MODEL,
  ];
}

/**
 * Asks the main model first. If it fails, or is still not done after `patienceMs`, the next model
 * starts alongside it, and the first answer that `parse` accepts wins. This keeps waits short when
 * a model is overloaded.
 */
function generate<T>(
  contents: string,
  config: Record<string, unknown>,
  patienceMs: number,
  parse: (raw: string) => T,
  // How hard the backup models think. The main model decides for itself.
  thinking = ThinkingLevel.LOW,
): Promise<T> {
  const ai = getAiClient();
  const queue = modelQueue();
  const abort = new AbortController();

  return new Promise<T>((resolve, reject) => {
    const running: string[] = []; // in the order they started
    let finished = false;
    let lastError: unknown = new Error('No AI model answered in time');
    let patience: NodeJS.Timeout | undefined;

    const finish = (settle: () => void) => {
      if (finished) return;
      finished = true;
      clearTimeout(patience);
      clearTimeout(limit);
      settle();
      abort.abort();
    };
    const limit = setTimeout(() => finish(() => reject(lastError)), TOTAL_LIMIT_MS);

    const startNext = () => {
      if (finished) return;
      clearTimeout(patience);
      const model = queue.shift();
      if (!model) {
        if (running.length === 0) finish(() => reject(lastError));
        return;
      }
      running.push(model);
      patience = setTimeout(startNext, patienceMs);
      ai.models
        .generateContent({
          model,
          contents,
          config: {
            ...config,
            abortSignal: abort.signal,
            ...(model !== MODELS[0] && { thinkingConfig: { thinkingLevel: thinking } }),
          },
        })
        .then((response) => {
          const raw = response.text?.trim() ?? '';
          let result: T;
          try {
            result = parse(raw);
          } catch (err) {
            const reason = response.candidates?.[0]?.finishReason ?? 'unknown';
            throw new Error(
              `Unusable answer (${reason}, ${raw.length} characters): ${err instanceof Error ? err.message : err}`,
            );
          }
          // Anything that started earlier and is still going lost despite a head start.
          if (!finished) running.slice(0, running.indexOf(model)).forEach(markStruggling);
          finish(() => resolve(result));
        })
        .catch((err) => {
          running.splice(running.indexOf(model), 1);
          if (finished) return;
          lastError = err;
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(`Model ${model} failed:`, msg.slice(0, 180));
          if (/API_KEY_INVALID|PERMISSION_DENIED|403/.test(msg)) finish(() => reject(err));
          else {
            if (/503|429|UNAVAILABLE/.test(msg)) markStruggling(model);
            startNext();
          }
        });
    };
    startNext();
  });
}

function aiError(err: unknown): { status: number; error: string } {
  console.error('AI request failed:', err);
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === 'MISSING_GEMINI_API_KEY') {
    return { status: 503, error: 'The AI key is missing. Add GEMINI_API_KEY to .env and restart the server.' };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|403/.test(raw)) {
    return { status: 503, error: 'The AI key was rejected. Check GEMINI_API_KEY in .env.' };
  }
  if (/RESOURCE_EXHAUSTED|429/.test(raw)) {
    return { status: 429, error: 'SAMJO is busy right now. Wait a minute and try again.' };
  }
  return { status: 502, error: 'SAMJO could not finish that. Please try again.' };
}

function sendAiError(res: Response, err: unknown) {
  const { status, error } = aiError(err);
  res.status(status).json({ error });
}

/* ---------- Input and output cleaning ---------- */

/** Trims to `max` characters, ending at a sentence or word so nothing is cut in the middle. */
function text(value: unknown, max: number): string {
  if (typeof value !== 'string') return '';
  const full = value.trim();
  if (full.length <= max) return full;
  const cut = full.slice(0, max - 1);
  const sentence = Math.max(...['.', '!', '?', '।'].map((mark) => cut.lastIndexOf(mark)));
  if (sentence > max / 3) return cut.slice(0, sentence + 1);
  const space = cut.lastIndexOf(' ');
  return `${space > 0 ? cut.slice(0, space) : cut}…`;
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function list(value: unknown): Record<string, any>[] {
  return Array.isArray(value) ? value.filter((v) => v && typeof v === 'object') : [];
}

function readRequest(body: any) {
  return {
    topic: text(body?.topic, 150),
    field: text(body?.field, 80),
    year: text(body?.year, 40),
    level: pick<Level>(body?.level, LEVELS.map((l) => l.id), 'beginner'),
    language: pick<Language>(body?.language, LANGUAGES.map((l) => l.value), 'English'),
  };
}

/** What the student's last lessons were about, so that the next story is a new one. */
function readTold(value: unknown): Told[] {
  return list(value)
    .slice(0, 6)
    .map((t) => ({
      places: (Array.isArray(t.places) ? t.places : []).filter((p: any) => BACKDROPS.includes(p)).slice(0, 5),
      names: (Array.isArray(t.names) ? t.names : []).map((n: unknown) => text(n, 30)).slice(0, 2),
      story: text(t.story, 160),
    }));
}

const strings = (v: unknown, count: number, max: number) =>
  (Array.isArray(v) ? v : []).map((x) => text(x, max)).filter(Boolean).slice(0, count);

/** The AI counts items from 1. Drops links that lead nowhere. */
const cleanLinks = (value: unknown, count: number): Link[] =>
  list(value)
    .map((l) => ({ from: Number(l.from) - 1, to: Number(l.to) - 1, label: text(l.label, 60) }))
    .filter((l) => [l.from, l.to].every((n) => Number.isInteger(n) && n >= 0 && n < count) && l.from !== l.to)
    .slice(0, 14);

type Outline = Pick<Lesson, 'title' | 'conciseTakeaway'> &
  Required<Pick<Lesson, 'relations' | 'uses'>> & {
    parts: Pick<Part, 'title' | 'covers'>[];
    definition: string;
    body: string[];
    keyPoints: string[];
  };

function cleanOutline(raw: any, topic: string): Outline {
  const parts = list(raw?.parts)
    .map((p) => ({ title: text(p.title, 90), covers: strings(p.covers, 8, 160) }))
    .filter((p) => p.title && p.covers.length)
    .slice(0, MAX_PARTS);
  const outline = {
    title: text(raw?.title, 120) || topic,
    definition: text(raw?.definition, 600),
    body: strings(raw?.body, 3, 1200),
    parts,
    relations: cleanLinks(raw?.relations, parts.length),
    keyPoints: strings(raw?.keyPoints, 8, 260),
    uses: strings(raw?.uses, 5, 260),
    conciseTakeaway: text(raw?.takeaway, 300),
  };
  if (parts.length < MIN_PARTS || !outline.definition || !outline.body.length || !outline.conciseTakeaway) {
    throw new Error('Incomplete plan from AI');
  }
  return outline;
}

/** Guarantees that whatever the AI returns can be put on the stage: one scene for every part. */
function cleanStory(raw: any, parts: number): Pick<Lesson, 'characters' | 'scenes'> {
  const characters = list(raw?.characters)
    .slice(0, 2)
    .map((c, i) => ({
      name: text(c.name, 30) || ['Riya', 'Aman'][i],
      look: pick(c.look, LOOKS, i === 0 ? 'girl' : 'boy'),
    }));
  if (characters.length < 1) characters.push({ name: 'Riya', look: 'girl' });
  if (characters.length < 2) characters.push({ name: 'Aman', look: 'boy' });

  const scenes = list(raw?.scenes)
    .slice(0, parts)
    .map((s) => ({
      backdrop: pick(s.backdrop, BACKDROPS, 'home'),
      action: pick(s.action, ACTIONS, 'show'),
      prop: pick(s.prop, PROPS, 'box'),
      propLabel: text(s.propLabel, 40),
      speaker: (s.speaker === 1 ? 1 : 0) as 0 | 1,
      moods: {
        left: pick(s.leftMood, MOODS, 'happy'),
        right: pick(s.rightMood, MOODS, 'happy'),
      },
      narration: text(s.narration, 400),
      line: text(s.line, 160),
      link: {
        story: text(s.storyPart, 120),
        concept: text(s.conceptPart, 120),
        why: text(s.why, 400),
      },
    }))
    .filter((s) => s.narration && s.link.story && s.link.concept && s.link.why);
  if (scenes.length !== parts) throw new Error(`${scenes.length} scenes for ${parts} parts`);
  return { characters, scenes };
}

/** Null when the picture could not be drawn from what the AI sent. */
function cleanVisual(v: any): Visual | null {
  const items = list(v?.items)
    .map((i) => ({ label: text(i.label, 70), detail: text(i.detail, 260) }))
    .slice(0, 10);
  const columns = strings(v?.columns, 6, 80);
  const number = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  const visual: Visual = {
    kind: pick(v?.kind, VISUALS, 'flow'),
    title: text(v?.title, 120),
    caption: text(v?.caption, 400),
    items,
    links: cleanLinks(v?.links, items.length),
    columns,
    rows: list(v?.rows)
      .map((r) => ({ cells: (Array.isArray(r.cells) ? r.cells : []).map((c: unknown) => text(c, 260)) }))
      .filter((r) => r.cells.length === columns.length && r.cells.some(Boolean))
      .slice(0, 12),
    xLabel: text(v?.xLabel, 60),
    yLabel: text(v?.yLabel, 60),
    series: list(v?.series)
      .map((s) => ({
        name: text(s.name, 50),
        points: list(s.points)
          .filter((p) => number(p.x) && number(p.y))
          .map((p) => ({ x: p.x, y: p.y }))
          .sort((a, b) => a.x - b.x)
          .slice(0, 40),
      }))
      .filter((s) => s.points.length > 1)
      .slice(0, 3),
    bars: list(v?.bars)
      .filter((b) => number(b.value) && b.value >= 0 && b.label)
      .map((b) => ({ label: text(b.label, 60), value: b.value }))
      .slice(0, 8),
  };
  const { kind, links, rows, series, bars } = visual;
  const drawable =
    kind === 'table' ? columns.length > 1 && rows.length > 1
    : kind === 'line' ? series.length > 0
    : kind === 'bars' ? bars.length > 1 && bars.some((b) => b.value > 0)
    : items.length > 1 && items.every((i) => i.label) && (links.length > 0 || (kind !== 'network' && kind !== 'tree'));
  return drawable ? visual : null;
}

function cleanPart(p: any, planned: Outline['parts'][number]): Part {
  const part: Part = {
    ...planned,
    explanation: strings(p?.explanation, 6, 1400),
    terms: list(p?.terms)
      .map((t) => ({ term: text(t.term, 70), meaning: text(t.meaning, 300) }))
      .filter((t) => t.term && t.meaning)
      .slice(0, 6),
    formula: text(p?.formula, 1500),
    visuals: list(p?.visuals).map(cleanVisual).filter((v) => v !== null).slice(0, 3),
    example: text(p?.example, 1000),
    worked: {
      problem: text(p?.worked?.problem, 800),
      steps: strings(p?.worked?.steps, 10, 700),
      result: text(p?.worked?.result, 500),
    },
    connection: text(p?.connection, 500),
    mistake: text(p?.mistake, 500),
  };
  if (!part.worked.steps.length) part.worked = { problem: '', steps: [], result: '' };
  const length = part.explanation.join(' ').length;
  if (length < 1000 || !part.visuals.length || !part.example) {
    throw new Error(`Too little from AI on ${planned.title}: ${length} characters, ${part.visuals.length} pictures`);
  }
  return part;
}

/** Extra questions asked for, because the check below drops some. */
const SPARE = 4;

/** Puts the options in random order. Throws unless there are enough questions with four different options. */
function cleanTest(raw: any): TestQuestion[] {
  const questions = list(raw?.questions)
    .map((q) => {
      const right = text(q.correct, 200);
      const wrong = (Array.isArray(q.wrong) ? q.wrong : []).map((w: unknown) => text(w, 200));
      const options = shuffled([right, ...wrong.slice(0, 3)]);
      return {
        question: text(q.question, 400),
        options,
        answer: options.indexOf(right),
        why: text(q.why, 400),
      };
    })
    .filter(
      (q, i, all) =>
        q.question &&
        q.why &&
        q.options.every(Boolean) &&
        new Set(q.options.map((o) => o.toLowerCase())).size === 4 &&
        all.findIndex((other) => other.question === q.question) === i,
    )
    .slice(0, TEST_MARKS + SPARE);
  if (questions.length < TEST_MARKS) throw new Error(`Only ${questions.length} usable questions from AI`);
  return questions;
}

const oneOf = (values: readonly string[]) => ({ type: Type.STRING, enum: [...values] });
const object = (properties: Record<string, unknown>) => ({
  type: Type.OBJECT,
  properties,
  required: Object.keys(properties),
  propertyOrdering: Object.keys(properties),
});
const arrayOf = (items: unknown, minItems: number, maxItems: number) => ({
  type: Type.ARRAY,
  items,
  minItems: String(minItems),
  maxItems: String(maxItems),
});

const MIN_PARTS = 5;
const MAX_PARTS = 8;

/* The language is repeated on every field: the lighter models otherwise drift into English. */
const written = (language: Language) => ({ type: Type.STRING, description: `Written in ${language}` });
const NUMBER = { type: Type.INTEGER };

function outlineSchema(language: Language) {
  const S = written(language);
  return object({
    // Not shown to anyone. Listing everything first is what stops the plan from leaving things out.
    syllabus: arrayOf({ type: Type.STRING, description: 'One idea a complete textbook chapter on this topic teaches, in English' }, 8, 30),
    title: { type: Type.STRING },
    definition: S,
    body: arrayOf(S, 2, 3),
    parts: arrayOf(object({ title: S, covers: arrayOf(S, 4, 8) }), MIN_PARTS, MAX_PARTS),
    relations: arrayOf(object({ from: NUMBER, to: NUMBER, label: S }), 3, 10),
    keyPoints: arrayOf(S, 5, 8),
    uses: arrayOf(S, 3, 5),
    takeaway: S,
  });
}

function storySchema(language: Language, parts: number) {
  const S = written(language);
  return object({
    // Not shown to anyone. Deciding this first is what makes the light models vary the scenes.
    plan: object({
      situation: { type: Type.STRING, description: 'The chosen situation, adapted to the topic, in one English sentence' },
      mirrors: arrayOf({ type: Type.STRING, description: 'What happens in the story that behaves like this part of the topic, in English' }, parts, parts),
      places: arrayOf({ ...oneOf(BACKDROPS), description: 'A different place each time, in story order' }, 3, 5),
      props: arrayOf({ ...oneOf(PROPS), description: 'A different object each time, in story order' }, 3, 6),
    }),
    characters: arrayOf(object({ name: S, look: oneOf(LOOKS) }), 2, 2),
    scenes: arrayOf(
      object({
        backdrop: oneOf(BACKDROPS),
        narration: S,
        speaker: NUMBER,
        line: S,
        leftMood: oneOf(MOODS),
        rightMood: oneOf(MOODS),
        action: oneOf(ACTIONS),
        prop: oneOf(PROPS),
        propLabel: S,
        storyPart: S,
        conceptPart: S,
        why: S,
      }),
      parts,
      parts,
    ),
  });
}

function partSchema(language: Language) {
  const S = written(language);
  const plain = { type: Type.STRING };
  const value = { type: Type.NUMBER };
  // No limits on the lists: this many of them inside each other is more than Gemini accepts. cleanPart sees to them.
  const many = (items: unknown) => ({ type: Type.ARRAY, items });
  const items = many(object({ label: S, detail: S }));
  /** Every kind asks for exactly the fields it is drawn from. With all fields optional, some came back empty. */
  const visual = (kinds: VisualKind[], fields: Record<string, unknown>) => object({ kind: oneOf(kinds), title: S, ...fields, caption: S });
  return object({
    explanation: many(S),
    terms: many(object({ term: plain, meaning: S })),
    formula: plain,
    // Not shown to anyone. Deciding where each idea is shown is what makes the pictures complete.
    visualPlan: many(object({ idea: plain, picture: oneOf(VISUALS) })),
    visuals: many({
      anyOf: [
        visual(['flow', 'cycle', 'layers', 'timeline'], { items }),
        visual(['network', 'tree'], { items, links: many(object({ from: NUMBER, to: NUMBER, label: S })) }),
        visual(['table'], { columns: many(S), rows: many(object({ cells: many(S) })) }),
        visual(['line'], { xLabel: S, yLabel: S, series: many(object({ name: S, points: many(object({ x: value, y: value })) })) }),
        visual(['bars'], { yLabel: S, bars: many(object({ label: S, value })) }),
      ],
    }),
    example: S,
    worked: object({ problem: S, steps: many(S), result: S }),
    connection: S,
    mistake: S,
  });
}

function reviewSchema(parts: number) {
  const plain = { type: Type.STRING };
  // The first answers are only there to make the examiner look closely before judging.
  return object({
    parts: arrayOf(
      object({ number: NUMBER, recalculated: plain, missing: plain, problems: { type: Type.ARRAY, items: plain } }),
      parts,
      parts,
    ),
  });
}

const FACTS_SCHEMA = (() => {
  const plain = { type: Type.STRING };
  const many = (items: unknown) => ({ type: Type.ARRAY, items });
  // The checks are only there to make the AI work every line out before it judges.
  return object({
    checks: many(object({ line: NUMBER, own: plain, right: { type: Type.BOOLEAN } })),
    corrections: many(object({ line: NUMBER, reason: plain, wrong: plain, right: plain })),
  });
})();

function testSchema(language: Language) {
  const S = { type: Type.STRING, description: `Written in ${language}` };
  return object({
    // `why` comes before the options, so the fact is settled before the answer is written.
    questions: arrayOf(
      object({
        question: S,
        why: S,
        correct: S,
        wrong: arrayOf(S, 3, 3),
      }),
      TEST_MARKS + SPARE,
      TEST_MARKS + SPARE,
    ),
  });
}

const LEVEL_GUIDE: Record<Level, string> = {
  beginner: `BEGINNER. The student has never met this topic. Assume no background: build every idea from something familiar, in plain words, and explain each technical word the moment it appears. Simple language, but the whole topic: never leave a part out because it is hard.`,
  intermediate: `INTERMEDIATE. The student has heard of the topic but it is fuzzy. Use the proper terms, each briefly explained, show exactly how the mechanism works, and clear up the common confusions.`,
  expert: `MASTER. The student knows the topic and wants the exact concept. Be rigorous: precise definitions, conditions, derivations or proofs in short form, edge cases, limits, and formula or complexity where relevant.`,
};

const SCRIPTS: Partial<Record<Language, RegExp>> = {
  Hindi: /\p{Script=Devanagari}/gu,
  Marathi: /\p{Script=Devanagari}/gu,
  Tamil: /\p{Script=Tamil}/gu,
  Telugu: /\p{Script=Telugu}/gu,
  Bengali: /\p{Script=Bengali}/gu,
  Gujarati: /\p{Script=Gujarati}/gu,
  Kannada: /\p{Script=Kannada}/gu,
  Malayalam: /\p{Script=Malayalam}/gu,
  Punjabi: /\p{Script=Gurmukhi}/gu,
};

function languageRule(language: Language): string {
  if (language === 'English') return 'Write everything in simple English.';
  return `LANGUAGE (strict): write EVERY text field as full ${language} sentences in ${language} script, including titles, labels inside diagrams, table cells, captions and steps. Never write a whole sentence in English. Code and formulas stay as they are. Only the names of technical terms may stay in English, inside a ${language} sentence. Enum values stay in English.`;
}

/** Rejects an answer that slipped into English, so another model gets a try. */
function checkLanguage(parts: string[], language: Language) {
  const script = SCRIPTS[language];
  if (!script) return;
  for (const part of parts.filter(Boolean)) {
    const native = part.match(script)?.length ?? 0;
    const english = part.match(/[a-z]/gi)?.length ?? 0;
    if (native < english * 0.6) {
      throw new Error(`Not written in ${language}: ${part.slice(0, 80)}`);
    };
  }
}

const STYLE_RULES = `STYLE
- Clear and accurate. Every fact, number and formula must be correct: work each calculation out again before writing its result.
- Plain text: no markdown, no LaTeX, no emojis, no filler. Write formulas with ordinary characters such as x², √, ×, →, ≤, Δ, H₂O.`;

const OUTLINE_RULES = `You are SAMJO, an expert teacher planning a COMPLETE lesson. A student who finishes it must understand the whole topic and be able to answer any normal exam question on it, without another book.

- syllabus: first list every idea a good textbook chapter on this topic teaches at the student's level: what it is, why it exists or what problem it solves, its components or types, how it works step by step, the conditions, rules, laws or formulas, variations, special cases and comparisons, the standard problem types set in exams, advantages and limits, real uses. For Ohm's law, for example, that includes resistors in series and in parallel.
- parts: group the WHOLE syllabus into ${MIN_PARTS} to ${MAX_PARTS} parts, in the order they should be learned. Every syllabus idea must be in the covers of exactly one part. A narrow topic needs ${MIN_PARTS} parts, a normal one 6 to ${MAX_PARTS}. Every method, algorithm, law, stage or type that has its own procedure gets its own part: never squeeze two of them into one ("Deadlock prevention" and "Deadlock avoidance" are two parts). If the topic is a whole subject, the parts are its main branches.
  title: at most 7 words, the real name of that part. Never "Introduction", "Conclusion" or "Summary".
  covers: the 4-8 exact ideas taught there, each 2-12 words. Name the actual members: "Mutual exclusion", "Hold and wait", not "the conditions".
- relations: how the parts depend on each other. from and to are part numbers, counting from 1. label: 1-4 words that read from the first part to the second, such as "is prevented by", "produces", "is needed for". Every part appears at least once.
- definition: one exact sentence a student could write in an exam.
- body: 2-3 paragraphs of 50-80 words that give the big picture: what problem this solves, the core idea, and how the parts fit together.
- keyPoints: 5-8 facts to revise before an exam, one full sentence each, together touching every part.
- uses: 3-5 specific real uses, each naming a real product, place, industry or event and what the topic does there.
- takeaway: one memorable sentence.
- If the topic is misspelled, teach the obvious intended one and use the right spelling in title. title is the clean topic name only, with its usual capitals and punctuation, such as "Newton's Laws of Motion".

${STYLE_RULES}`;

const PART_RULES = `You are SAMJO, an expert teacher writing one part of a complete lesson. The plan of the whole lesson is given. Write ONLY the part you are asked for, in full depth.

- explanation: 4-6 paragraphs of 50-100 words. Teach EVERY idea in the covers of that part: what it is, WHY it is so, and HOW it works step by step, cause leading to effect. Say when a rule holds, when it does not, and how to read the result. A sentence that only names an idea does not teach it. Do not repeat what belongs to other parts.
- terms: the technical words this part introduces, each with a plain meaning.
- formula: the formula, reaction, syntax or short code this part needs, with what each symbol means. Otherwise an empty string.
- example: a specific real-world example of THIS part, 40-90 words, with names and numbers. It must really exist or have happened: a known product, place, person, experiment or event, or an ordinary situation described as such. Never an invented person or invented figures presented as fact. Say what in the example corresponds to what in the topic.
- worked: whenever the part has anything to calculate, trace, derive, classify or decide, one full worked problem with concrete values, every step with its reason, and the result. Use a problem of the size an exam would ask, with values that are realistic in nature and practice, so that the result is too. Track every quantity from step to step: the totals must add up, and no step may contradict another. In history, law, literature and similar subjects, never make up statistics to calculate with: use a typical exam question instead, answered step by step from real facts (causes, evidence, judgement). If there is truly nothing to work out, an empty problem, no steps and an empty result.
- connection: 1-2 sentences on how this part follows from, or leads to, other parts, naming them.
- mistake: the most common misunderstanding of this part, and the correct idea.

- visualPlan: not shown to the student. For each idea in the covers, the kind of picture that will show it.

VISUALS: the student should understand the part from its pictures alone. Give 2 or 3 for the part. Together they must show ALL the ideas in its covers, with the real names and values from the topic, not a selection. Never a picture that only repeats headings. When there is a worked example, one picture shows its real values: the state at every step, the graph, or the curve. Choose the kind that shows the real structure:
- flow: steps in order. items = 4-9 steps, none skipped, with the decisions and what follows from each. label: the step, at most 5 words. detail: what happens in it and why, one sentence.
- cycle: steps that return to the start. items like flow.
- network: things that act on each other, such as states, circuits, systems, food webs, graphs. 4-8 items = the things, links = ALL the arrows between them. Show the case that matters most, complete: if the idea is a loop, the arrows must close the loop. label of a link: 1-3 words saying what passes or happens. label of an item: at most 3 words.
- tree: types, or parts inside parts. The first item is the root. links go from parent to child, each child has one parent, and the label of a link is an empty string. detail: what marks out that type.
- layers: levels on top of each other. items from top to bottom.
- timeline: events. label: the date or stage. detail: what happened.
- table: comparisons, properties, truth tables, or the values at each step of a trace. At least 3 rows, one for every member or step, none left out. Every row with one cell for each column.
- line: how one quantity changes with another. 1-3 series, 6-20 points each, calculated from the real formula or well-known data, with xLabel and yLabel including units.
- bars: sizes to compare. Real values, never negative, with yLabel giving the unit.
Links count items from 1. Use a different kind for each visual. caption: one or two sentences on what to notice and what it proves.

${STYLE_RULES}`;

const STORY_RULES = `You are SAMJO, a warm teacher who makes any concept easy using an illustrated story. The parts of the topic are given.

STORY (scenes)
- Exactly one scene for each part, in the same order. Scene 1 mirrors part 1, scene 2 mirrors part 2, and so on. Together the scenes mirror the WHOLE topic.
- ONE connected story with the same two characters: a real problem with something at stake, what they try, a turn they did not expect, how it resolves. Common Indian life, with people who have jobs, plans and opinions. Never silly or babyish.
- Never write the default story of two friends passing a note, a letter or a box at home.
- characters[0] stands on the left, characters[1] on the right.
- narration: 2 short sentences, at most 40 words.
- line: what the speaker says, at most 14 words, natural speech. speaker is 0 or 1.
- This is a real story about people and everyday objects (work, food, travel, sport, shops, neighbours). narration, line and propLabel must contain NO technical words from the topic. Bad: "The MMU translates the address." Good: "Priya checks the register to find which shelf holds the file."
- What happens in each scene must truly behave like its part: the same causes, the same results.

DRAWING each scene (it is animated on a small stage)
- backdrop: must be the place the narration describes. Set the story only in places from the backdrop list. Decide plan first: 3 to 5 different places and at least 3 different props. The scenes must use all of them, so the story travels, and the narration says how it got there. Two scenes in a row never share both place and prop.
- The prop must be something the narration mentions.
- prop: the object that matters most in that scene. propLabel: its name in the story, 1-3 words.
- action: how the prop moves. Pick the one that matches what is happening:
  show = just look at it; give = passes from left person to right person; stack = piles up one on another; queue = things move along in a line; split = one becomes many; combine = many become one; loop = goes round and round; block = is stopped by a barrier; grow = gets bigger; choose = one is picked out of several.
- Use a different action in every scene.
- characters: choose looks that fit the roles. girl and boy are college students, woman and man are working adults, elder is an older man.

LINK each scene to its part
- storyPart: the thing or event in this scene (2-6 words). conceptPart: exactly what it stands for in that part (2-6 words). why: 1-2 sentences, at most 40 words, on how they behave the same way.

STYLE
- No filler, no emojis, no markdown.`;

const REVIEW_RULES = `You are a strict subject examiner checking a lesson before students see it. The plan says what each part must cover. For every part, check:
1. Is each idea in its covers really explained, not just named?
2. Are all facts, formulas, calculations and worked results right? Recalculate them. Are the given values and the results of a realistic size? Is a person, event or figure in the example invented but told as real? That is a defect. Naming a real company, product, place or person is wanted and never a defect.
3. Do its pictures show all its ideas, with correct arrows, order and values, agreeing with the text?
Go through ALL parts in order and give for each:
- number: the number of the part.
- recalculated: work out the worked example and the numbers in the example and pictures again yourself, from the given values, and write down what you get for each. If there are no numbers, name the least certain fact and say whether it is right.
- missing: the ideas of its covers that are only named, or that no picture shows.
- problems: every real defect that would leave a student with a gap or a wrong idea, each with the correct content, in one or two English sentences. Not style, wording or length. An empty list for a good part.`;

const FACT_RULES = `You are a fact-checker for a textbook. You get a piece of a lesson as numbered lines, each with the place where it stands. Whoever wrote it makes confident mistakes, and nobody checks it after you.

checks: go through EVERY line in order, and do not trust the text:
- own: what you get yourself, without copying, in at most 25 English words. Calculate every number, formula, worked step, table cell and point of a graph again from the given values. For a rule, property, cause, date, name, unit or complexity, state what is true. Ask of every general statement whether it always holds.
- right: whether the line agrees with that.
Also compare the lines with each other: the same quantity must be the same everywhere.

corrections: one for every place that states something false. A mistake in a table or a formula usually stands in the text too, in other words: for each one you find, look through all the lines again and correct every sentence that says the same.
- line: its number.
- reason: why it is false, in one English sentence.
- wrong: the exact words to be replaced, copied character by character from that line, as few as possible, but enough to stand only once in the line. For a table cell, a value or another short line, the whole line.
- right: the words to put in their place, in the language of the lesson. They must fit into the sentence.
If a correction changes a value that later steps use, correct those steps too. Points of a graph are written as "x → y; x → y": keep that form, and give the same number of points.

False means that an expert would mark it wrong in an exam. Not false: a simplification that suits the level, a usual convention or rounding, something left out, wording, style, or a value that the lesson chose for its own example. If you are not sure that it is false, do not correct it. An empty list is a good answer.`;

const BLANKS_RULES = `You are a subject expert filling in the blanks of a textbook. In its tables, timelines and worked problems some values were left out. They are marked ____ and numbered. The lines without a number are there to help you.
For every blank, in order, give:
- number: the number of the blank.
- reason: how you get the value, in at most 30 English words. Calculate it from what is given, or recall the exact fact, and ask whether it really holds. Mind the unit in the heading.
- value: exactly what belongs there, as short as the rest of the table, in its language, with its symbols, and without a unit that the heading already gives. "?" if it cannot be known because the textbook chose it freely, or if it is an opinion or an argument and not a value.`;

const SECOND_OPINION_RULES = `You settle doubts about facts in a textbook. In every question, a few words of one line are left out as ____, and two versions of them are given. When the line is part of a table or another picture, all of that is shown first, with every disputed value left out. Use it to see what is meant, such as an amount per year or in total: a version that does not fit the heading, the caption and the other rows is not accepted. But anything shown may have mistakes too, so judge by what is true.
For every question, in order, give:
- number: the number of the question.
- own: work out or recall yourself what is true, in at most 40 English words, before you look at the versions.
- accepted: the numbers in brackets of EVERY version that makes the statement true. Both, if both can be defended at this level. Neither, if both are false.`;

const TEST_LEVEL: Record<Level, string> = {
  beginner: 'BEGINNER: the basic idea in plain words, few technical terms.',
  intermediate: 'INTERMEDIATE: proper terms and how the parts work together.',
  expert: 'MASTER: exact terms, conditions and edge cases.',
};

const TEST_RULES = `You are SAMJO, a careful examiner. Write a short multiple-choice test on the topic a student has just learned.

- ${TEST_MARKS + SPARE} questions, from easy to hard. Every question checks a different idea, and together they cover every part of the lesson.
- Test the real topic. Never ask about the characters, places, events or comparisons of the story, and never mention "the lesson" in a question or in why.
- Ask only what the lesson below taught, or what follows directly from it. At least 4 questions must need understanding or applying the idea to a small new situation, not remembering a phrase.
- question: one clear sentence, at most 30 words, that makes sense on its own. No "which is NOT" questions.
- why: one sentence, at most 25 words, saying why the right answer is right.
- correct: the one right answer, at most 12 words.
- wrong: 3 answers that are clearly wrong to someone who understands the topic, but tempting to someone who does not. None of them may be partly right, or another wording of the right one: "First In Last Out" is not a wrong answer when "Last In First Out" is right, because both mean the same. Same length and style as the correct one, so that nothing gives the answer away.
- Never use "all of the above", "none of the above", or letters like A and B: the options are shown in random order.
- Facts must be correct. Plain text, no markdown, no emojis.`;

/**
 * Has the test answered by the AI without showing it the key, and keeps the questions where exactly
 * one option is acceptable and it is the expected one. Writers do not notice their own mistakes,
 * such as offering "First In Last Out" as wrong when "Last In First Out" is right.
 */
async function checkTest(topic: string, questions: TestQuestion[]): Promise<TestQuestion[]> {
  const sheet = questions
    .map((q, i) => `${i + 1}. ${q.question}\n${q.options.map((o, k) => `   [${k}] ${o}`).join('\n')}`)
    .join('\n');
  const checks = await generate(
    `Topic: ${JSON.stringify(topic)}\n\n${sheet}`,
    {
      systemInstruction: `You check a multiple-choice test before students see it. Go through every question in order and give:
- number: the number of the question.
- accepted: the numbers in brackets of EVERY option a fair teacher would have to accept. An option that says the same as a right one in other words is also accepted: "First In Last Out" and "Last In First Out" describe the same rule. Leave it empty if no option is right.
- needsLesson: true if it can only be answered by remembering which example, comparison or story a certain lesson used, instead of knowing the topic.`,
      responseMimeType: 'application/json',
      responseSchema: object({
        checks: arrayOf(
          object({ number: { type: Type.INTEGER }, accepted: arrayOf({ type: Type.INTEGER }, 0, 4), needsLesson: { type: Type.BOOLEAN } }),
          questions.length,
          questions.length,
        ),
      }),
    },
    8_000,
    (raw) => {
      const found = list(JSON.parse(raw)?.checks);
      if (found.length < questions.length) throw new Error('Not every question was checked');
      return found;
    },
  );
  return questions.filter((q, i) => {
    const check = checks.find((c) => c.number === i + 1);
    const good = check && !check.needsLesson && Array.isArray(check.accepted) && check.accepted.length === 1 && check.accepted[0] === q.answer;
    if (!good) console.log('Dropped test question:', q.question, '|', q.options.join(' / '), '| key', q.answer, '| accepted', check?.accepted);
    return good;
  });
}

/** Pictures with too little in them to teach anything. The examiner overlooks these, so they are counted. */
function thinPictures({ visuals }: Part): string[] {
  const thin = visuals.filter(
    ({ kind, items, links, rows }) =>
      (kind === 'table' && rows.length < 3) ||
      ((kind === 'flow' || kind === 'timeline') && items.length < 4) ||
      (kind === 'cycle' && items.length < 3) ||
      (kind === 'network' && (items.length < 4 || links.length < items.length)),
  );
  return thin.map(
    (v) =>
      `The ${v.kind} "${v.title}" shows too little to teach the idea. Show the complete case with every member, step, value and arrow, or choose a kind of picture that has more to show.`,
  );
}

/** Asks once more after a pause, when a lesson has used up the requests of this minute. */
async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!/429|503/.test(message)) throw err;
    const seconds = Math.min(60, Math.ceil(Number(message.match(/retry in ([\d.]+)s/i)?.[1] ?? 20)) + 1);
    console.log(`Gemini is busy, asking again in ${seconds} seconds`);
    await new Promise((done) => setTimeout(done, seconds * 1000));
    return ask();
  }
}

/** What the AI finds wrong in these lines, worked out line by line. Nothing if it could not be asked. */
function findMistakes(brief: string, name: string, lines: Line[]): Promise<Correction[]> {
  return patiently(() => generate(
    `${brief}\n\nThe lines of ${name}:\n${lines.map((l, i) => `${i + 1}. [${l.where}] ${l.text}`).join('\n')}`,
    { systemInstruction: FACT_RULES, responseMimeType: 'application/json', responseSchema: FACTS_SCHEMA, maxOutputTokens: 20_000 },
    20_000,
    (raw) => {
      const answer = JSON.parse(raw);
      const checked = new Set(list(answer?.checks).map((c) => Number(c.line)));
      if (checked.size < lines.length * 0.8) throw new Error(`Only ${checked.size} of ${lines.length} lines were checked`);
      return readCorrections(lines, list(answer?.corrections));
    },
    ThinkingLevel.HIGH,
  )).catch((err) => {
    console.warn(`Facts of ${name} were not checked:`, err instanceof Error ? err.message : err);
    return [];
  });
}

/** Has the values worked out again without showing them, and reports those that come out differently. */
function fillBlanks(brief: string, lines: Line[]): Promise<Correction[]> {
  const blanks = lines.filter((l) => l.sheet === 'blank');
  if (!blanks.length) return Promise.resolve([]);
  const sheet = lines
    .filter((l) => l.sheet)
    .map((l) => (l.sheet === 'blank' ? `${blanks.indexOf(l) + 1}. [${l.where}] ____` : `[${l.where}] ${l.text}`))
    .join('\n');
  return patiently(() => generate(
    `${brief}\n\n${sheet}`,
    {
      systemInstruction: BLANKS_RULES,
      responseMimeType: 'application/json',
      responseSchema: object({
        blanks: { type: Type.ARRAY, items: object({ number: NUMBER, reason: { type: Type.STRING }, value: { type: Type.STRING } }) },
      }),
      maxOutputTokens: 20_000,
    },
    20_000,
    (raw) => {
      const found = list(JSON.parse(raw)?.blanks);
      if (found.length < blanks.length * 0.8) throw new Error(`Only ${found.length} of ${blanks.length} blanks were filled`);
      return found.flatMap((f): Correction[] => {
        const line = blanks[Number(f.number) - 1];
        const value = text(f.value, 260);
        // A long answer is an argument in other words, not another value.
        return line && value.length <= 100 && !agrees(value, line) ? [{ line, wrong: line.text, right: value }] : [];
      });
    },
    ThinkingLevel.HIGH,
  )).catch((err) => {
    console.warn('Values were not worked out again:', err instanceof Error ? err.message : err);
    return [];
  });
}

/**
 * Keeps the corrections that hold up. A fact-checker also "corrects" things that were right, so each one is
 * judged again without saying which version is the new one, and only counts if that is the only true one.
 */
async function confirmed(brief: string, corrections: Correction[]): Promise<Correction[]> {
  if (!corrections.length) return [];
  const versions = corrections.map((c) => shuffled([c.wrong, c.right]));
  const disputed = new Map(corrections.map((c) => [c.line, c.wrong]));
  const pictures = [...new Set(corrections.flatMap((c) => (c.line.picture ? [c.line.picture] : [])))]
    .map((lines) => lines.filter((l) => l.text).map((l) => `[${l.where}] ${disputed.has(l) ? l.text.replace(disputed.get(l)!, () => '____') : l.text}`).join('\n'))
    .join('\n\n');
  const answers = await patiently(() => generate(
    `${brief}\n\n${pictures ? `PICTURES that the questions are about:\n${pictures}\n\n` : ''}QUESTIONS\n${corrections
      .map(({ line, wrong }, i) => `${i + 1}. [${line.where}] ${line.text.replace(wrong, () => '____')}\n${versions[i].map((v, k) => `   [${k}] ${v}`).join('\n')}`)
      .join('\n\n')}`,
    {
      systemInstruction: SECOND_OPINION_RULES,
      responseMimeType: 'application/json',
      responseSchema: object({
        answers: {
          type: Type.ARRAY,
          items: object({ number: NUMBER, own: { type: Type.STRING }, accepted: { type: Type.ARRAY, items: NUMBER } }),
        },
      }),
    },
    15_000,
    (raw) => {
      const found = list(JSON.parse(raw)?.answers);
      if (found.length < corrections.length) throw new Error('Not every correction was judged');
      return found;
    },
    ThinkingLevel.HIGH,
  )).catch((err): Record<string, any>[] => {
    console.warn('Corrections were not confirmed, so none are used:', err instanceof Error ? err.message : err);
    return [];
  });
  return corrections.filter(({ line, wrong, right }, i) => {
    const accepted = answers.find((a) => a.number === i + 1)?.accepted;
    const good = Array.isArray(accepted) && accepted.length === 1 && versions[i][accepted[0]] === right;
    console.log(`Fact ${good ? 'corrected' : 'left as it was'}: [${line.where}] ${JSON.stringify(wrong)} -> ${JSON.stringify(right)}`);
    return good;
  });
}

/** Works a problem out again whose result was wrong. An example that cannot be put right is left out: none is better than a wrong one. */
async function redoWorked(brief: string, line: Line, result: string) {
  const part = line.resultOf!;
  const { problem } = part.worked;
  part.worked = await patiently(() => generate(
    `${brief}\n\nWrite the solution of this worked problem for a student: every step with its reason and its values, then the result, which is ${JSON.stringify(result)}.\nProblem: ${problem}\n\n${STYLE_RULES}`,
    {
      responseMimeType: 'application/json',
      responseSchema: object({ steps: { type: Type.ARRAY, items: { type: Type.STRING } }, result: { type: Type.STRING } }),
      maxOutputTokens: 8_000,
    },
    15_000,
    (raw) => {
      const answer = JSON.parse(raw);
      const worked = { problem, steps: strings(answer?.steps, 10, 700), result: text(answer?.result, 500) };
      if (!worked.steps.length || !agrees(result, { ...line, text: worked.result })) throw new Error('The new solution has another result');
      return worked;
    },
    ThinkingLevel.HIGH,
  )).catch((err) => {
    console.warn('Left out a wrong worked example:', err instanceof Error ? err.message : err);
    return { problem: '', steps: [], result: '' };
  });
}

/** Checks every line of the finished lesson and corrects what is false, in place. */
async function checkFacts(brief: string, lesson: Lesson & { parts: Part[]; uses: string[] }) {
  const pieces = [
    { name: 'the overview', lines: linesOfOverview(lesson) },
    ...lesson.parts.map((part) => ({ name: `"${part.title}"`, lines: linesOfPart(part) })),
  ];
  // Two at a time: one by one, a lesson would use up all the requests that a free key allows in a minute.
  const pairs = pieces.filter((_, i) => i % 2 === 0).map((first, i) => [first, ...pieces.slice(2 * i + 1, 2 * i + 2)]);
  pieces.forEach(({ name, lines }) => lines.forEach((l) => { l.where = `${name}: ${l.where}`; }));
  const all = pieces.flatMap((p) => p.lines);
  const found = await Promise.all([
    ...pairs.map((pair) => findMistakes(brief, pair.map((p) => p.name).join(' and '), pair.flatMap((p) => p.lines))),
    // Twice, because a value that is often got wrong comes out right only some of the time.
    fillBlanks(brief, all),
    fillBlanks(brief, all),
  ]);
  const different = found.flat().filter((c, i, list) => list.findIndex((o) => o.line === c.line && o.wrong === c.wrong && o.right === c.right) === i);
  const good = await confirmed(brief, different);
  // A value that was filled in says that the whole solution is wrong, unless the other corrections have already mended it.
  const results = good.filter((c) => c.line.resultOf && c.wrong === c.line.text);
  good.filter((c) => !results.includes(c)).forEach(apply);
  const redo = results.filter((c, i) => !agrees(c.right, c.line) && results.findIndex((o) => o.line === c.line) === i);
  await Promise.all(redo.map((c) => redoWorked(brief, c.line, c.right)));
}

/** What the reviewer and the chapter writers are shown of the plan. */
const planText = (parts: Outline['parts']) =>
  parts.map((p, i) => `${i + 1}. ${p.title}. Covers: ${p.covers.join('; ')}`).join('\n');

/**
 * A whole topic does not fit in one good answer, so a lesson is made in five steps: plan everything the topic
 * contains, write the parts and the story side by side, have the parts examined, rewrite the ones that failed, and
 * check every fact in the result.
 */
async function writeLesson(
  brief: string,
  topic: string,
  language: Language,
  variety: string,
  progress: (step: { step: 'write' | 'check' | 'facts'; parts: string[] }) => void,
): Promise<Lesson> {
  const json = (systemInstruction: string, responseSchema: unknown) => ({
    systemInstruction,
    responseMimeType: 'application/json',
    responseSchema,
  });

  const outline = await generate(
    brief,
    json(OUTLINE_RULES, outlineSchema(language)),
    14_000,
    (raw) => {
      const cleaned = cleanOutline(JSON.parse(raw), topic);
      checkLanguage([cleaned.definition, cleaned.body.join(' '), cleaned.keyPoints.join(' ')], language);
      return cleaned;
    },
    ThinkingLevel.HIGH,
  );
  const { parts: planned, relations, uses, title, conciseTakeaway, definition, body, keyPoints } = outline;
  const titles = planned.map((p) => p.title);
  progress({ step: 'write', parts: titles });
  const plan = `${brief}\n\nPLAN of the whole lesson "${title}":\n${planText(planned)}`;

  // Each part gets a request of its own. Together in one answer, all of them come out shallow.
  const writePart = (i: number, extra = '') =>
    generate(
      `${plan}\n\nWrite part ${i + 1}, "${titles[i]}", only.${extra}`,
      // The limit stops an answer that has started to repeat itself.
      { ...json(PART_RULES, partSchema(language)), maxOutputTokens: 20_000 },
      25_000,
      (raw) => {
        const cleaned = cleanPart(JSON.parse(raw), planned[i]);
        checkLanguage([cleaned.explanation.join(' ')], language);
        return cleaned;
      },
      ThinkingLevel.HIGH,
    );

  const [story, ...parts] = await Promise.all([
    generate(
      `${plan}\n\n${variety}\n\nWrite the story in exactly ${planned.length} scenes, one for each part.`,
      json(STORY_RULES, storySchema(language, planned.length)),
      25_000,
      (raw) => {
        const cleaned = cleanStory(JSON.parse(raw), planned.length);
        checkLanguage([cleaned.scenes.map((s) => s.narration + s.link.why).join(' ')], language);
        return cleaned;
      },
      ThinkingLevel.MEDIUM,
    ),
    ...planned.map((_, i) => writePart(i)),
  ]);

  progress({ step: 'check', parts: titles });
  // The lesson is already usable here, so a failed check or rewrite only means it stays as it is.
  // If the examiner cannot be reached, thin pictures are still redrawn.
  const reviews = await generate(
    `${plan}\n\nTHE LESSON:\n${parts.map((p, i) => `Part ${i + 1}: ${JSON.stringify(p)}`).join('\n\n')}\n\nIn this JSON, links count items from 0. The app itself draws the arrows of a flow, cycle or timeline from the order of its items, so those have no links.`,
    json(REVIEW_RULES, reviewSchema(parts.length)),
    20_000,
    (raw) => list(JSON.parse(raw)?.parts),
    ThinkingLevel.HIGH,
  ).catch((err): Record<string, any>[] => {
    console.warn('The lesson was not examined:', err instanceof Error ? err.message : err);
    return [];
  });
  await Promise.all(
    parts.map(async (part, i) => {
      const review = reviews.find((r) => Number(r.number) === i + 1);
      const problems = [...strings(review?.problems, 6, 600), ...thinPictures(part)];
      if (!problems.length) return;
      const notes = problems.map((p) => `- ${p}`).join('\n');
      console.log(`Rewriting "${titles[i]}":\n${notes}`);
      try {
        parts[i] = await writePart(
          i,
          `\n\nAn examiner found these problems in the last version. Check each remark, and correct what is right about it:\n${notes}\n\nLast version:\n${JSON.stringify(parts[i])}\nIn this version links count items from 0. In yours they must count from 1.`,
        );
      } catch (err) {
        console.warn('Kept the first version:', err instanceof Error ? err.message : err);
      }
    }),
  );

  progress({ step: 'facts', parts: titles });
  const lesson = {
    title,
    ...story,
    parts,
    relations,
    uses,
    howItWorks: [],
    explanation: { definition, body, keyPoints, example: '' },
    conciseTakeaway,
  };
  await checkFacts(brief, lesson);
  return lesson;
}

/* ---------- Routes ---------- */

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '200kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'samjo-ai' });
  });

  app.post('/api/lesson', requireStudent, async (req, res) => {
    const { topic, field, year, level, language } = readRequest(req.body);
    if (topic.length < 2) {
      res.status(400).json({ error: 'Type a topic first.' });
      return;
    }
    const prompt = `Topic: ${JSON.stringify(topic)}
Student: studies ${JSON.stringify(field || 'general studies')}, ${JSON.stringify(year || 'year not given')}. Teach the topic's normal, widely known meaning, even if it is outside the student's field. Only when the exact term is a standard textbook topic in this field with its own meaning (for example "tree" or "stack" in computing) use that meaning. Never invent a special meaning. The field is otherwise just a hint for familiar examples.
Level: ${LEVEL_GUIDE[level]}
${languageRule(language)}`;
    // The answer is one line of JSON for every step of the work, so the student can see how far it is.
    // The last line has the lesson, or the error.
    const send = (line: object) => {
      if (!res.headersSent) res.setHeader('Content-Type', 'application/x-ndjson');
      res.write(`${JSON.stringify(line)}\n`);
    };
    try {
      const lesson = await writeLesson(prompt, topic, language, varietyBrief(readTold(req.body?.told)), send);
      send({ lesson });
      res.end();
    } catch (err) {
      if (!res.headersSent) sendAiError(res, err);
      else {
        send({ error: aiError(err).error });
        res.end();
      }
    }
  });

  app.post('/api/ask', requireStudent, async (req, res) => {
    const { topic, field, year, level, language } = readRequest(req.body);
    const question = text(req.body?.question, 600);
    const context = text(req.body?.context, 24_000);
    if (!topic || !question) {
      res.status(400).json({ error: 'Type your question first.' });
      return;
    }
    const history = list(req.body?.history)
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Student' : 'SAMJO'}: ${text(m.text, 600)}`)
      .join('\n');
    try {
      const reply = await generate(
        `${history ? `Conversation so far:\n${history}\n\n` : ''}Student: ${question}`,
        {
          systemInstruction: `You are SAMJO, a warm teacher answering a doubt about the lesson below.
Topic: ${JSON.stringify(topic)}. Student studies ${JSON.stringify(field || 'general studies')}, ${JSON.stringify(year)}.
Level: ${LEVEL_GUIDE[level]}
Lesson: ${context}

Answer in ${language}. Be short: at most 90 words unless the student asks for more. Accurate, plain words, one daily-life example if it helps. Reuse the story when useful. Plain text with short paragraphs, no headings, no tables, no emojis.`,
        },
        7_000,
        (raw) => {
          if (!raw) throw new Error('Empty reply');
          return raw.slice(0, 4000);
        },
      );
      res.json({ reply });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  app.post('/api/test', requireStudent, async (req, res) => {
    const { topic, field, year, level, language } = readRequest(req.body);
    const context = text(req.body?.context, 24_000);
    if (!topic || !context) {
      res.status(400).json({ error: 'Open a lesson first.' });
      return;
    }
    const asked = (Array.isArray(req.body?.asked) ? req.body.asked : [])
      .slice(0, 2 * TEST_MARKS)
      .map((q: unknown) => text(q, 200))
      .filter(Boolean);
    const write = (seen: string[]) =>
      generate(
        `Topic: ${JSON.stringify(topic)}
Student: studies ${JSON.stringify(field || 'general studies')}, ${JSON.stringify(year || 'year not given')}.
Level of the student: ${TEST_LEVEL[level]}
The lesson: ${context}
${seen.length ? `Already asked, so ask something else:\n${seen.map((q) => `- ${JSON.stringify(q)}`).join('\n')}\n` : ''}${
          language === 'English'
            ? 'Write everything in simple English.'
            : `LANGUAGE (strict): write every question, why, correct and wrong in ${language}, in ${language} script. Only the names of technical terms may stay in English.`
        }`,
        { systemInstruction: TEST_RULES, responseMimeType: 'application/json', responseSchema: testSchema(language) },
        12_000,
        (raw) => {
          const cleaned = cleanTest(JSON.parse(raw));
          checkLanguage([cleaned.map((q) => q.question).join(' '), cleaned.map((q) => q.why).join(' ')], language);
          return cleaned;
        },
      );
    try {
      let questions = await checkTest(topic, await write(asked));
      if (questions.length < TEST_MARKS) {
        const more = await write([...asked, ...questions.map((q) => q.question)]);
        questions = [...questions, ...(await checkTest(topic, more))].slice(0, TEST_MARKS);
      }
      if (questions.length < TEST_MARKS) throw new Error(`Only ${questions.length} questions passed the check`);
      questions = questions.slice(0, TEST_MARKS);
      res.json({ questions });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) res.sendFile(indexPath);
      else res.status(404).send('Build output not found. Run npm run build first.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAMJO AI running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SAMJO AI server:', err);
  process.exit(1);
});
