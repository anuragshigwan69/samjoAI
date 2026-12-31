import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Logo } from './components/Logo';
import { Notice } from './components/Notice';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { LessonPage } from './pages/LessonPage';
import { SignInPage } from './pages/SignInPage';
import { createLesson } from './services/api';
import { loadLessons, removeLesson, saveLesson, saveMessages, saveTest } from './services/lessons';
import type { ChatMessage, LessonRequest, SavedLesson, TestResult } from './types/samjo';

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => {
      setHash(window.location.hash);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
}

function Workspace({ user, name, onLogout }: { user: User; name: string; onLogout: () => void }) {
  const hash = useHash();
  const [lessons, setLessons] = useState<SavedLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [cloudOk, setCloudOk] = useState(true);
  const [busy, setBusy] = useState<LessonRequest | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadLessons(user.uid).then((result) => {
      if (!active) return;
      // Keep anything created while the history was still loading.
      setLessons((prev) => [
        ...prev.filter((p) => !result.lessons.some((l) => l.id === p.id)),
        ...result.lessons,
      ]);
      setCloudOk(result.cloudOk);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [user.uid]);

  async function create(request: LessonRequest) {
    setBusy(request);
    setError(null);
    try {
      const lesson = await createLesson(request, lessons);
      const saved = await saveLesson(user.uid, request, lesson);
      if (saved.id.startsWith('local_')) setCloudOk(false);
      setLessons((prev) => [saved, ...prev]);
      window.location.hash = `#/lesson/${saved.id}`;
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Please try again.');
      return false;
    } finally {
      setBusy(null);
    }
  }

  function updateMessages(id: string, messages: ChatMessage[]) {
    setLessons((prev) => prev.map((l) => (l.id === id ? { ...l, messages } : l)));
    void saveMessages(user.uid, id, messages);
  }

  function addTest(saved: SavedLesson, test: TestResult) {
    setLessons((prev) => prev.map((l) => (l.id === saved.id ? { ...l, tests: [test, ...l.tests] } : l)));
    void saveTest(user.uid, saved, test);
  }

  async function remove(id: string) {
    await removeLesson(user.uid, id);
    setLessons((prev) => prev.filter((l) => l.id !== id));
  }

  const lessonId = hash.match(/^#\/lesson\/(.+)$/)?.[1];
  const openLesson = lessons.find((l) => l.id === lessonId);
  const page = lessonId ? 'lesson' : hash === '#/history' ? 'history' : 'home';

  return (
    <div className="flex min-h-svh flex-col">
      <header className="on-film flex h-16 shrink-0 items-center justify-between gap-x-2 bg-accent-deep px-5 text-white sm:px-8">
        <a href="#/" aria-label="SAMJO home" className="flex min-h-11 items-center rounded"><Logo light /></a>
        <nav className="-mr-1.5 flex items-center text-[0.94rem] sm:-mr-3 sm:text-base">
          {page !== 'home' && <a href="#/" className="btn-quiet !px-1.5 sm:!px-3">New topic</a>}
          {page !== 'history' && <a href="#/history" className="btn-quiet !px-1.5 sm:!px-3">History</a>}
          <button type="button" className="btn-quiet !px-1.5 sm:!px-3" onClick={onLogout}>Sign out</button>
        </nav>
      </header>

      {!cloudOk && (
        <div className="bg-white px-5 py-3 sm:px-8">
          <Notice tone="info">Your account could not be reached. New lessons are saved on this device only.</Notice>
        </div>
      )}

      <main className="flex flex-1 flex-col">
        {/* Kept mounted so a typed topic survives a visit to the history page. */}
        <div className={page === 'home' ? 'flex flex-1 flex-col' : 'hidden'}>
          <HomePage name={name} recent={lessons} busy={busy} error={error} onCreate={create} />
        </div>
        {page !== 'home' && loading && !openLesson && <p role="status" className="px-5 py-14 text-center">Opening your lessons…</p>}
        {page === 'history' && !loading && <HistoryPage lessons={lessons} onDelete={remove} />}
        {page === 'lesson' && openLesson && <LessonPage key={openLesson.id} saved={openLesson} onMessages={updateMessages} onTest={addTest} />}
        {page === 'lesson' && !openLesson && !loading && (
          <div className="px-5 py-14 text-center">
            <h1 className="text-3xl">This lesson is not in your history</h1>
            <a href="#/" className="btn-main mt-5">Start a new topic</a>
          </div>
        )}
      </main>
    </div>
  );
}

function Root() {
  const { user, name, ready, logout } = useAuth();
  if (!ready) {
    return <div className="grid min-h-screen place-items-center" role="status"><Logo /><span className="sr-only">Loading</span></div>;
  }
  if (!user) return <SignInPage />;
  return (
    <Workspace
      key={user.uid}
      user={user}
      name={name}
      onLogout={() => {
        window.location.hash = '';
        void logout();
      }}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Root />
      </AuthProvider>
    </ErrorBoundary>
  );
}
