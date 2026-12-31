import { auth } from '../lib/firebase';
import type { ChatMessage, Lesson, LessonRequest, SavedLesson, TestQuestion } from '../types/samjo';

async function post<T>(url: string, body: unknown): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? ''}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('No connection. Check your internet and try again.');
  }
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload) {
    throw new Error(payload?.error || 'SAMJO could not finish that. Please try again.');
  }
  return payload as T;
}

/** `earlier` is the student's history, newest first, so that the new story differs from it. */
export async function createLesson(request: LessonRequest, earlier: SavedLesson[]): Promise<Lesson> {
  const told = earlier.slice(0, 6).map(({ lesson }) => ({
    places: [...new Set(lesson.scenes.map((s) => s.backdrop))],
    names: lesson.characters.map((c) => c.name),
    story: lesson.scenes[0]?.narration ?? '',
  }));
  return (await post<{ lesson: Lesson }>('/api/lesson', { ...request, told })).lesson;
}

/** What the AI needs to know about a lesson to answer or ask questions on it. */
function about({ lesson, topic, field, year, level, language }: SavedLesson) {
  const context = [
    `Definition: ${lesson.explanation.definition}`,
    `How it works: ${lesson.howItWorks.map((s) => `${s.title}: ${s.detail}`).join(' ')}`,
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
