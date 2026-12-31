import { auth } from '../lib/firebase';
import type { ChatMessage, Lesson, LessonRequest, SavedLesson, TestQuestion } from '../types/samjo';

const FAILED = 'SAMJO could not finish that. Please try again.';

async function request(url: string, body: unknown): Promise<Response> {
  const token = await auth.currentUser?.getIdToken();
  try {
    return await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await request(url, body);
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload) throw new Error(payload?.error || FAILED);
  return payload as T;
}

/** How far a new lesson is. The titles of its parts are known once the plan is made. */
export interface Progress {
  step: 'plan' | 'write' | 'check' | 'facts';
  parts: string[];
}

/** `earlier` is the student's history, newest first, so that the new story differs from it. */
export async function createLesson(
  wanted: LessonRequest,
  earlier: SavedLesson[],
  onProgress: (progress: Progress) => void,
): Promise<Lesson> {
  const told = earlier.slice(0, 6).map(({ lesson }) => ({
    places: [...new Set(lesson.scenes.map((s) => s.backdrop))],
    names: lesson.characters.map((c) => c.name),
    story: lesson.scenes[0]?.narration ?? '',
  }));
  const res = await request('/api/lesson', { ...wanted, told });
  if (!res.ok || !res.body) throw new Error((await res.json().catch(() => null))?.error || FAILED);

  // One line of JSON for every step. The last one has the lesson, or the error.
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = '';
  for (;;) {
    const { done, value } = await reader.read().catch(() => {
      throw new Error('The connection was lost. Check your internet and try again.');
    });
    const lines = (waiting + (done ? '\n' : value)).split('\n');
    waiting = lines.pop()!;
    for (const line of lines.filter(Boolean)) {
      const message = JSON.parse(line) as Partial<Progress> & { lesson?: Lesson; error?: string };
      if (message.error) throw new Error(message.error);
      if (message.lesson) return message.lesson;
      if (message.step) onProgress({ step: message.step, parts: message.parts ?? [] });
    }
    if (done) throw new Error(FAILED);
  }
}

/** What the AI needs to know about a lesson to answer or ask questions on it. */
function about({ lesson, topic, field, year, level, language }: SavedLesson) {
  const context = [
    `Definition: ${lesson.explanation.definition}`,
    ...(lesson.parts?.map((p, i) => `Part ${i + 1}, ${p.title}: ${p.explanation.join(' ')} ${p.formula}`)
      ?? [`How it works: ${lesson.howItWorks.map((s) => `${s.title}: ${s.detail}`).join(' ')}`]),
    `Key points: ${lesson.explanation.keyPoints.join(' ')}`,
    `Story: ${lesson.scenes.map((s) => `${s.narration} (${s.link.story} = ${s.link.concept})`).join(' ')}`,
  ].join('\n');
  return { topic, field, year, level, language, context };
}

export async function askDoubt(saved: SavedLesson, history: ChatMessage[], question: string): Promise<string> {
  const { reply } = await post<{ reply: string }>('/api/ask', { ...about(saved), history: history.slice(-8), question });
  return reply;
}

export async function createTest(saved: SavedLesson): Promise<TestQuestion[]> {
  const body = about(saved);
  const { questions } = await post<{ questions: TestQuestion[] }>('/api/test', {
    ...body,
    context: `${body.context}\nExplanation: ${saved.lesson.explanation.body.join(' ')}`,
    asked: saved.tests.slice(0, 2).flatMap((t) => t.questions.map((q) => q.question)),
  });
  return questions;
}
