import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { TEST_MARKS, type ChatMessage, type Lesson, type LessonRequest, type SavedLesson, type TestResult } from '../types/samjo';

/*
 * Lessons with their chats, and tests, live in Firestore. If the cloud refuses or is offline, they are kept
 * in this browser instead, so a student never loses a lesson.
 */

const COLLECTION = 'learningSessions';
const TESTS = 'assessments';
const MAX_MESSAGES = 60;
const isLocal = (id: string) => id.startsWith('local_');

const localKey = (uid: string) => `samjo:lessons:${uid}`;
// Chats that could not reach the cloud, for lessons that did.
const chatKey = (uid: string) => `samjo:chats:${uid}`;

// Tests that could not reach the cloud.
const testKey = (uid: string) => `samjo:tests:${uid}`;

function readLocal<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) || 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.warn('Could not save in this browser:', err);
  }
}

/** Stops a save from hanging forever: Firestore queues writes silently while offline. */
function withTimeout<T>(work: Promise<T>, ms = 10000): Promise<T> {
  return Promise.race([
    work,
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Timed out')), ms)),
  ]);
}

async function loadTests(uid: string): Promise<TestResult[]> {
  const local = readLocal<TestResult[]>(testKey(uid), []);
  try {
    const snap = await withTimeout(getDocs(query(collection(db, TESTS), where('userId', '==', uid), limit(500))));
    const cloud = snap.docs
      // Tests made before the redesign have a different shape.
      .filter((d) => typeof d.data().questions?.[0]?.answer === 'number' && Array.isArray(d.data().questions[0].options))
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          lessonId: data.sessionId,
          questions: data.questions,
          answers: data.userAnswers,
          score: data.score,
          takenAt: (data.completedAt instanceof Timestamp ? data.completedAt.toDate() : new Date()).toISOString(),
        } as TestResult;
      });
    return [...local, ...cloud].sort((a, b) => b.takenAt.localeCompare(a.takenAt));
  } catch (err) {
    console.error('Could not load tests from Firestore:', err);
    return local;
  }
}

export async function loadLessons(
  uid: string,
): Promise<{ lessons: SavedLesson[]; cloudOk: boolean }> {
  const local = readLocal<SavedLesson[]>(localKey(uid), []);
  const localChats = readLocal<Record<string, ChatMessage[]>>(chatKey(uid), {});
  let cloud: SavedLesson[] = [];
  let cloudOk = true;
  const loadingTests = loadTests(uid);
  try {
    // shortcut: sorted here rather than in the query, which would need a Firestore index.
    // Add orderBy + paging if students start passing 500 lessons.
    const snap = await withTimeout(
      getDocs(query(collection(db, COLLECTION), where('userId', '==', uid), limit(500))),
    );
    cloud = snap.docs
      // Lessons made before the redesign have a different shape and cannot be shown.
      .filter((d) => Array.isArray(d.data().content?.scenes))
      .map((d) => {
        const data = d.data();
        const { learner, ...lesson } = data.content;
        return {
          id: d.id,
          topic: data.topic,
          level: data.level,
          language: data.language,
          field: learner?.field ?? '',
          year: learner?.year ?? '',
          lesson: lesson as Lesson,
          messages: localChats[d.id] ?? data.messages ?? [],
          tests: [],
          createdAt: (data.createdAt instanceof Timestamp
            ? data.createdAt.toDate()
            : new Date()
          ).toISOString(),
        };
      });
  } catch (err) {
    console.error('Could not load lessons from Firestore:', err);
    cloudOk = false;
  }
  const tests = await loadingTests;
  const lessons = [...local, ...cloud]
    .map((l) => ({ ...l, tests: tests.filter((t) => t.lessonId === l.id) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { lessons, cloudOk };
}

export async function saveLesson(
  uid: string,
  request: LessonRequest,
  lesson: Lesson,
): Promise<SavedLesson> {
  const base = { ...request, lesson, messages: [], tests: [], createdAt: new Date().toISOString() };
  try {
    const ref = await withTimeout(
      addDoc(collection(db, COLLECTION), {
        userId: uid,
        topic: request.topic,
        level: request.level,
        language: request.language,
        style: 'balanced',
        isSaved: false,
        content: { ...lesson, learner: { field: request.field, year: request.year } },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return { ...base, id: ref.id };
  } catch (err) {
    console.error('Could not save lesson to Firestore, keeping it in this browser:', err);
    const saved = { ...base, id: `local_${Date.now()}` };
    writeLocal(localKey(uid), [saved, ...readLocal<SavedLesson[]>(localKey(uid), [])]);
    return saved;
  }
}

export async function saveMessages(
  uid: string,
  id: string,
  allMessages: ChatMessage[],
): Promise<void> {
  const messages = allMessages.slice(-MAX_MESSAGES);
  if (isLocal(id)) {
    writeLocal(
      localKey(uid),
      readLocal<SavedLesson[]>(localKey(uid), []).map((l) => (l.id === id ? { ...l, messages } : l)),
    );
    return;
  }
  const localChats = readLocal<Record<string, ChatMessage[]>>(chatKey(uid), {});
  try {
    await withTimeout(updateDoc(doc(db, COLLECTION, id), { messages, updatedAt: serverTimestamp() }));
    delete localChats[id];
  } catch (err) {
    console.error('Could not save chat to Firestore, keeping it in this browser:', err);
    localChats[id] = messages;
  }
  writeLocal(chatKey(uid), localChats);
}

/** The student sees the mark at once; this only stores it. */
export async function saveTest(uid: string, saved: SavedLesson, test: TestResult): Promise<void> {
  try {
    if (isLocal(saved.id)) throw new Error('The lesson itself is only in this browser');
    await withTimeout(
      addDoc(collection(db, TESTS), {
        userId: uid,
        sessionId: saved.id,
        topic: saved.topic,
        level: saved.level,
        language: saved.language,
        questions: test.questions,
        userAnswers: test.answers,
        score: test.score,
        totalQuestions: TEST_MARKS,
        accuracyPercent: Math.round((test.score / TEST_MARKS) * 100),
        // Required by the database rules, not used.
        strongAreas: [],
        weakAreas: [],
        remediationGuide: [],
        completedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    console.error('Could not save test to Firestore, keeping it in this browser:', err);
    writeLocal(testKey(uid), [test, ...readLocal<TestResult[]>(testKey(uid), [])]);
  }
}

/** Deletes a lesson along with its tests. */
export async function removeLesson(uid: string, id: string): Promise<void> {
  if (isLocal(id)) {
    writeLocal(
      localKey(uid),
      readLocal<SavedLesson[]>(localKey(uid), []).filter((l) => l.id !== id),
    );
  } else {
    await withTimeout(deleteDoc(doc(db, COLLECTION, id)));
    try {
      const mine = await withTimeout(
        getDocs(query(collection(db, TESTS), where('userId', '==', uid), where('sessionId', '==', id))),
      );
      await withTimeout(Promise.all(mine.docs.map((d) => deleteDoc(d.ref))));
    } catch (err) {
      console.error('The lesson is gone, but its tests could not be deleted:', err);
    }
  }
  writeLocal(testKey(uid), readLocal<TestResult[]>(testKey(uid), []).filter((t) => t.lessonId !== id));
}
