import { useState, type FormEvent } from 'react';
import { Logo } from '../components/Logo';
import { Notice } from '../components/Notice';
import { StoryPlayer } from '../components/StoryPlayer';
import { useAuth } from '../contexts/AuthContext';
import { chosenTopic } from '../lib/chosenTopic';
import { SAMPLE_STORY } from '../lib/sampleStory';

type Mode = 'signin' | 'register' | 'reset';

const COPY: Record<Mode, { title: string; button: string }> = {
  signin: { title: 'Sign in', button: 'Sign in' },
  register: { title: 'Create your account', button: 'Create account' },
  reset: { title: 'Reset your password', button: 'Send reset link' },
};

function explain(err: unknown): string | null {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google window. Allow pop-ups for this site and try again.';
    case 'auth/operation-not-allowed':
      return 'Email sign-in is switched off for this app. Use Google instead.';
    case 'auth/unauthorized-domain':
      return 'Google sign-in is not allowed on this web address yet. Add it in Firebase under Authentication, Settings, Authorized domains.';
    case 'auth/email-already-in-use':
      return 'This email already has an account. Sign in instead.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password do not match. Check both and try again.';
    case 'auth/weak-password':
      return 'Use a password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'That email address does not look right.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, or reset your password.';
    case 'auth/network-request-failed':
      return 'No connection. Check your internet and try again.';
    default:
      console.error('Sign-in failed:', err);
      return 'Could not sign you in. Please try again.';
  }
}

export function SignInPage({ start = 'signin' }: { start?: 'signin' | 'register' }) {
  const { signIn, register, resetPassword, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<Mode>(start);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [topic] = useState(chosenTopic.read);

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setSent(false);
    try {
      await work();
    } catch (err) {
      setError(explain(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      if (mode === 'signin') await signIn(email, password);
      else if (mode === 'register') await register(name, email, password);
      else {
        await resetPassword(email);
        setSent(true);
      }
    });
  }

  function switchTo(next: Mode) {
    setMode(next);
    setError(null);
    setSent(false);
  }

  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,34rem)_1fr]">
      <main className="flex flex-col bg-white">
        <div className="bg-accent-deep px-5 pb-8 pt-5 text-white sm:px-10">
          <a href="#/" aria-label="SAMJO, back to the first page" className="inline-flex min-h-11 items-center rounded"><Logo light /></a>
          <h1 className="mt-4 max-w-[11em] break-words text-[2.6rem] sm:text-5xl">{topic ? `Your story on ${topic} is next` : 'Understand any topic through a story'}</h1>
          <p className="mt-3 max-w-md text-lg leading-snug text-white/90">
            {topic ? 'Sign in and we keep your topic ready.' : 'Type a topic, watch a short story, then see how it explains the real concept.'}
          </p>
        </div>
        <div className="my-auto w-full max-w-md px-5 py-7 sm:box-content sm:px-10">
          <h2 className="text-3xl">{COPY[mode].title}</h2>
          <form onSubmit={submit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <label className="block">
                <span className="label">Your name</span>
                <input className="field" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
              </label>
            )}
            <label className="block">
              <span className="label">Email</span>
              <input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {mode !== 'reset' && (
              <label className="block">
                <span className="label">Password</span>
                <input
                  className="field"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            {error && <Notice>{error}</Notice>}
            {sent && <Notice tone="info">If this email has an account, a reset link is on its way.</Notice>}
            <button type="submit" className="btn-main w-full" disabled={busy}>
              {busy ? 'Please wait…' : COPY[mode].button}
            </button>
          </form>

          {mode !== 'reset' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => run(signInWithGoogle)}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-3 rounded-lg border border-[#8b999f] bg-white text-lg font-medium transition-colors hover:border-ink hover:bg-page disabled:opacity-50"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.7 12.3c0-.8-.1-1.4-.2-2.1H12v4.5h6.6a5.7 5.7 0 0 1-2.4 3.7v3h3.9c2.3-2 3.6-5.1 3.6-9.1z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3a7.2 7.2 0 0 1-10.7-3.8h-4v3.1A12 12 0 0 0 12 24z" />
                <path fill="#FBBC05" d="M5.3 14.2a7.2 7.2 0 0 1 0-4.4V6.6h-4a12 12 0 0 0 0 10.8l4-3.2z" />
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8L20 3.1A12 12 0 0 0 1.3 6.6l4 3.2A7.2 7.2 0 0 1 12 4.8z" />
              </svg>
              Continue with Google
            </button>
          )}

          <div className="mt-6 flex flex-wrap justify-between gap-x-6 gap-y-2">
            {mode === 'signin' ? (
              <>
                <button type="button" className="text-link" onClick={() => switchTo('register')}>
                  Create an account
                </button>
                <button type="button" className="text-link" onClick={() => switchTo('reset')}>
                  Forgot password?
                </button>
              </>
            ) : (
              <button type="button" className="text-link" onClick={() => switchTo('signin')}>
                Back to sign in
              </button>
            )}
          </div>
        </div>
      </main>
      <StoryPlayer lesson={SAMPLE_STORY} className="lg:sticky lg:top-0 lg:h-svh" film="h-[22rem] sm:h-[30rem] lg:h-auto lg:min-h-0 lg:flex-1" />
    </div>
  );
}
