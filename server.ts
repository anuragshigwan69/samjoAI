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
  type Language,
  type Lesson,
  type Level,
  type TestQuestion,
} from './src/types/samjo.ts';
import { shuffled, varietyBrief, type Told } from './plots.ts';

// Prevent Node.js Happy Eyeballs IPv6 connect timeouts (UND_ERR_CONNECT_TIMEOUT) on Windows networks
net.setDefaultAutoSelectFamily(false);
dns.setDefaultResultOrder('ipv4first');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';
const MODELS = [...new Set([GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.5-flash'])];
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
            // The lighter backup models follow the lesson rules better with a little thinking.
            ...(model !== MODELS[0] && { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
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

function sendAiError(res: Response, err: unknown) {
  console.error('AI request failed:', err);
  const raw = err instanceof Error ? err.message : String(err);
  if (raw === 'MISSING_GEMINI_API_KEY') {
    res.status(503).json({ error: 'The AI key is missing. Add GEMINI_API_KEY to .env and restart the server.' });
  } else if (/API_KEY_INVALID|PERMISSION_DENIED|403/.test(raw)) {
    res.status(503).json({ error: 'The AI key was rejected. Check GEMINI_API_KEY in .env.' });
  } else if (/RESOURCE_EXHAUSTED|429/.test(raw)) {
    res.status(429).json({ error: 'SAMJO is busy right now. Wait a minute and try again.' });
  } else {
    res.status(502).json({ error: 'SAMJO could not finish that. Please try again.' });
  }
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

/** Guarantees that whatever the AI returns can be drawn. Throws if the lesson is unusable. */
function cleanLesson(raw: any, topic: string): Lesson {
  const characters = list(raw?.characters)
    .slice(0, 2)
    .map((c, i) => ({
      name: text(c.name, 30) || ['Riya', 'Aman'][i],
      look: pick(c.look, LOOKS, i === 0 ? 'girl' : 'boy'),
    }));
  if (characters.length < 1) characters.push({ name: 'Riya', look: 'girl' });
  if (characters.length < 2) characters.push({ name: 'Aman', look: 'boy' });

  const scenes = list(raw?.scenes)
    .slice(0, 5)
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
        why: text(s.why, 300),
      },
    }))
    .filter((s) => s.narration);

  const howItWorks = list(raw?.howItWorks)
    .slice(0, 5)
    .map((s) => ({ title: text(s.title, 80), detail: text(s.detail, 400) }))
    .filter((s) => s.title && s.detail);

  const strings = (v: unknown, count: number, max: number) =>
    (Array.isArray(v) ? v : []).map((x) => text(x, max)).filter(Boolean).slice(0, count);

  const lesson: Lesson = {
    title: text(raw?.title, 120) || topic,
    characters,
    scenes,
    howItWorks,
    explanation: {
      definition: text(raw?.definition, 500),
      body: strings(raw?.body, 3, 900),
      keyPoints: strings(raw?.keyPoints, 4, 220),
      example: text(raw?.example, 900),
    },
    conciseTakeaway: text(raw?.takeaway, 300),
  };
  if (scenes.length < 3 || howItWorks.length < 2 || !lesson.explanation.definition) {
    throw new Error('Incomplete lesson from AI');
  }
  return lesson;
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

/** The language is repeated on every field: the lighter models otherwise drift into English. */
function lessonSchema(language: Language) {
  const S = { type: Type.STRING, description: `Written in ${language}` };
  return object({
    // Not shown to anyone. Deciding this first is what makes the light models vary the scenes.
    plan: object({
      situation: { type: Type.STRING, description: 'The chosen situation, adapted to the topic, in one English sentence' },
      places: arrayOf({ ...oneOf(BACKDROPS), description: 'A different place each time, in story order' }, 3, 4),
      props: arrayOf({ ...oneOf(PROPS), description: 'A different object each time, in story order' }, 3, 4),
    }),
    title: { type: Type.STRING },
    characters: arrayOf(object({ name: S, look: oneOf(LOOKS) }), 2, 2),
    scenes: arrayOf(
      object({
        backdrop: oneOf(BACKDROPS),
        narration: S,
        speaker: { type: Type.INTEGER },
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
      4,
      5,
    ),
    howItWorks: arrayOf(object({ title: S, detail: S }), 3, 5),
    definition: S,
    body: arrayOf(S, 1, 2),
    keyPoints: arrayOf(S, 3, 4),
    example: { type: Type.STRING },
    takeaway: S,
  });
}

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
  beginner: `BEGINNER. The student has never met this topic. Use the simplest daily-life story (food, travel, sport, shops, neighbours, work). No jargon in the story. In howItWorks and the explanation, introduce at most 3 technical words and explain each in plain words the moment it appears.`,
  intermediate: `INTERMEDIATE. The student has heard of the topic but it is fuzzy. Use a daily-life story that mirrors the real mechanism closely. In howItWorks and the explanation, use the proper terms, each briefly explained, and clear up the most common confusion.`,
  expert: `MASTER. The student already knows the topic and wants exact clarity. Tell an everyday-life story, brief and precise, that mirrors the subtle part people get wrong. In howItWorks and the explanation, be rigorous: exact terms, conditions, edge cases, and formula or complexity where relevant. Do not re-teach basics.`,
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
  return `LANGUAGE (strict): write EVERY text field as full ${language} sentences in ${language} script: narration, line, propLabel, storyPart, conceptPart, why, howItWorks title and detail, definition, body, keyPoints, takeaway. Never write a whole sentence in English. Only the names of technical terms may stay in English, inside a ${language} sentence. Enum values stay in English.`;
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

const LESSON_RULES = `You are SAMJO, a warm teacher who makes any concept easy using a short illustrated story.

STORY (scenes)
- 4 or 5 scenes telling ONE connected story with the same two characters: a real problem with something at stake, what they try, a turn they did not expect, how it resolves. Common Indian life, with people who have jobs, plans and opinions. Never silly or babyish.
- Never write the default story of two friends passing a note, a letter or a box at home.
- characters[0] stands on the left, characters[1] on the right.
- narration: 1-2 short sentences, at most 30 words.
- line: what the speaker says, at most 12 words, natural speech. speaker is 0 or 1.
- At EVERY level, including Master, this is a real story about people and everyday objects (work, food, travel, sport, shops, neighbours). narration, line and propLabel must contain NO technical words from the topic. Bad: "The MMU translates the address." Good: "Priya checks the register to find which shelf holds the file."
- The story must truly behave like the concept.

DRAWING each scene (it is animated on a small stage)
- backdrop: must be the place the narration describes. Set the story only in places from the backdrop list. Decide plan first: 3 or 4 different places and 3 or 4 different props. The scenes must use all of them, so the story travels, and the narration says how it got there. Two scenes in a row never share both place and prop.
- The prop must be something the narration mentions.
- prop: the object that matters most in that scene. propLabel: its name in the story, 1-3 words.
- action: how the prop moves. Pick the one that matches what is happening:
  show = just look at it; give = passes from left person to right person; stack = piles up one on another; queue = things move along in a line; split = one becomes many; combine = many become one; loop = goes round and round; block = is stopped by a barrier; grow = gets bigger; choose = one is picked out of several.
- Use a different action in every scene, and at least 3 different props in a lesson.
- characters: choose looks that fit the roles. girl and boy are college students, woman and man are working adults, elder is an older man.

LINK each scene to the topic
- storyPart: the thing or event in this scene (2-6 words). conceptPart: exactly what it stands for in the real topic (2-6 words). why: one sentence, at most 25 words, on why they match.

HOW IT WORKS
- 3-5 steps of the real topic, in order. title at most 6 words, detail at most 2 short sentences.

EXPLANATION (the real topic, no story)
- definition: one clear, correct sentence a student could write in an exam.
- body: 1-2 short paragraphs, at most 60 words each.
- keyPoints: 3-4 points, one line each.
- example: a short formula, code snippet or worked example ONLY if the topic truly needs it, otherwise an empty string.
- takeaway: one memorable sentence.

STYLE
- Short, clear, accurate. Facts must be correct. No filler, no emojis, no markdown.
- If the topic is broad, teach its core idea. If it is misspelled, teach the obvious intended topic and use the right spelling in title.
- title is the clean topic name only.`;

const TEST_LEVEL: Record<Level, string> = {
  beginner: 'BEGINNER: the basic idea in plain words, few technical terms.',
  intermediate: 'INTERMEDIATE: proper terms and how the parts work together.',
  expert: 'MASTER: exact terms, conditions and edge cases.',
};

const TEST_RULES = `You are SAMJO, a careful examiner. Write a short multiple-choice test on the topic a student has just learned.

- ${TEST_MARKS + SPARE} questions, from easy to hard. Every question checks a different idea.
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
${varietyBrief(readTold(req.body?.told))}
${languageRule(language)}`;
    try {
      const lesson = await generate(
        prompt,
        {
          systemInstruction: LESSON_RULES,
          responseMimeType: 'application/json',
          responseSchema: lessonSchema(language),
        },
        12_000,
        (raw) => {
          const cleaned = cleanLesson(JSON.parse(raw), topic);
          checkLanguage(
            [
              cleaned.scenes.map((s) => s.narration + s.link.why).join(' '),
              cleaned.howItWorks.map((s) => s.detail).join(' '),
              cleaned.explanation.definition,
              cleaned.explanation.body.join(' '),
            ],
            language,
          );
          return cleaned;
        },
      );
      res.json({ lesson });
    } catch (err) {
      sendAiError(res, err);
    }
  });

  app.post('/api/ask', requireStudent, async (req, res) => {
    const { topic, field, year, level, language } = readRequest(req.body);
    const question = text(req.body?.question, 600);
    const context = text(req.body?.context, 3000);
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
    const context = text(req.body?.context, 5000);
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
