import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import type { User } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Logo } from './components/Logo';
import { Notice } from './components/Notice';
import { Emblem, flood, OnSilk } from './components/Emblem';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { HistoryPage } from './pages/HistoryPage';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { LessonPage } from './pages/LessonPage';
import { SignInPage } from './pages/SignInPage';
import { createLesson, type Progress } from './services/api';
import { loadLessons, removeLesson, saveLesson, saveMessages, saveTest } from './services/lessons';
import type { ChatMessage, LessonRequest, SavedLesson, TestResult } from './types/samjo';

/** Lessons and the history are uncovered; the opening pages share the petals, which glide from one to the next. */
const isOpening = (hash: string) => !/^#\/(lesson|history)/.test(hash);

function useHash(): string {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const show = () => {
      flushSync(() => setHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    let from = window.location.hash;
    const update = () => {
      const covered = isOpening(from) && isOpening(window.location.hash);
      from = window.location.hash;
      if (covered || !document.startViewTransition || document.hidden) return show();
      // A newer page change may cut this one short, which is fine.
      document.startViewTransition(show).ready.catch(() => {});
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
}

function Workspace({ user, name, hash, onLogout }: { user: User; name: string; hash: string; onLogout: () => void }) {
  const [lessons, setLessons] = useState<SavedLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [cloudOk, setCloudOk] = useState(true);
  const [busy, setBusy] = useState<LessonRequest | null>(null);
  const [progress, setProgress] = useState<Progress>({ step: 'plan', parts: [] });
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
    setProgress({ step: 'plan', parts: [] });
    setError(null);
    try {
      const lesson = await createLesson(request, lessons, setProgress);
      const saved = await saveLesson(user.uid, request, lesson);
      if (saved.id.startsWith('local_')) setCloudOk(false);
      await flood();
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
    <div className={`flex min-h-svh flex-col ${page === 'home' ? '' : 'bg-page'}`}>
      {page === 'home' && <Emblem />}
      <header className={`flex shrink-0 items-center justify-between gap-x-2 ${page === 'home' ? 'h-24 px-6 text-accent sm:px-12 xl:px-20' : 'on-film h-18 bg-accent-deep px-2 text-page sm:px-8'}`}>
        <a href="#/" aria-label="SAMJO home" className="flex min-h-11 items-center rounded">{page === 'home' ? <OnSilk><Logo /></OnSilk> : <Logo />}</a>
        <nav className="-mr-1.5 flex items-center text-[0.94rem] sm:-mr-3 sm:text-base">
          {page !== 'home' && <a href="#/" className="btn-quiet !px-1.5 sm:!px-3">New topic</a>}
          {page !== 'history' && <a href="#/history" className="btn-quiet !px-1.5 sm:!px-3">{page === 'home' ? <OnSilk>History</OnSilk> : 'History'}</a>}
          <button type="button" className="btn-quiet !px-1.5 sm:!px-3" onClick={onLogout}>{page === 'home' ? <OnSilk>Sign out</OnSilk> : 'Sign out'}</button>
        </nav>
      </header>

      {!cloudOk && (
        <div className="relative bg-white px-5 py-3 sm:px-8">
          <Notice tone="info">Your account could not be reached. New lessons are saved on this device only.</Notice>
        </div>
      )}

      <main className="flex flex-1 flex-col">
        {/* Kept mounted so a typed topic survives a visit to the history page. */}
        <div className={page === 'home' ? 'flex flex-1 flex-col' : 'hidden'}>
          <HomePage name={name} recent={lessons} busy={busy} progress={progress} error={error} onCreate={create} />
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
  const hash = useHash();
  if (!ready) {
    return <div className="grid min-h-screen place-items-center text-accent" role="status"><Logo /><span className="sr-only">Loading</span></div>;
  }
  // Links to a lesson or the history go straight to signing in.
  if (!user) {
    return (
      <>
        <Emblem />
        {hash.length > 2 ? <SignInPage key={hash} start={hash === '#/register' ? 'register' : 'signin'} /> : <LandingPage />}
      </>
    );
  }
  return (
    <Workspace
      key={user.uid}
      user={user}
      name={name}
      hash={hash}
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
