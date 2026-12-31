import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createTest } from '../services/api';
import { TEST_MARKS, type SavedLesson, type TestQuestion, type TestResult } from '../types/samjo';
import { Notice } from './Notice';

const verdict = (score: number) =>
  score >= 8 ? 'You know this topic well.'
  : score >= 5 ? 'Good. Go through the ones you missed below.'
  : 'Read the concept once more, then take a new test.';

/** Ten questions on the lesson, one mark each. The last result stays until a new test is taken. */
export function TopicTest({ saved, onTest }: {
  saved: SavedLesson;
  onTest: (saved: SavedLesson, test: TestResult) => void;
}) {
  const [questions, setQuestions] = useState<TestQuestion[] | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [at, setAt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const last = saved.tests[0];

  // Keyboard and screen reader users land on what just appeared.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    heading.current?.focus({ preventScroll: true });
    if ((heading.current?.getBoundingClientRect().top ?? 0) < 0) heading.current?.scrollIntoView({ block: 'start' });
  }, [at, questions]);

  async function start() {
    setLoading(true);
    setError(null);
    try {
      const fresh = await createTest(saved);
      moved.current = true;
      setAnswers([]);
      setAt(0);
      setQuestions(fresh);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not prepare the test. Try again.');
    } finally {
      setLoading(false);
    }
  }

  function go(to: number) {
    moved.current = true;
    setAt(to);
  }

  function finish() {
    moved.current = true;
    const now = new Date();
    onTest(saved, {
      id: `local_${now.getTime()}`,
      lessonId: saved.id,
      questions: questions!,
      answers,
      score: questions!.filter((q, i) => q.answer === answers[i]).length,
      takenAt: now.toISOString(),
    });
    setQuestions(null);
  }

  const startButton = (label: string) => (
    <div className="mt-7" aria-live="polite">
      {error && <div className="mb-5 rounded-lg bg-white p-1 text-ink"><Notice>{error}</Notice></div>}
      <button type="button" className="btn-main" onClick={start} disabled={loading}>{loading ? 'Preparing your questions…' : label}</button>
      {loading && <p className="mt-3 text-white/90">Every question is checked before you see it. This can take half a minute.</p>}
    </div>
  );

  const question = questions?.[at];
  return (
    <section className="on-film bg-plum px-5 py-16 text-white sm:px-8 sm:py-20">
      <div className="mx-auto max-w-7xl">
        {question ? (
          <div className="mx-auto max-w-3xl">
            <p className="text-lg text-white/90">Question {at + 1} of {TEST_MARKS}</p>
            <div className="mt-3 flex gap-1.5" aria-hidden="true">
              {questions.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= at ? 'bg-marigold' : 'bg-white/30'}`} />)}
            </div>
            <h2 ref={heading} tabIndex={-1} id="test-question" className="mt-7 scroll-mt-24 !font-sans text-2xl !font-semibold !leading-snug !outline-none sm:text-[1.75rem]">
              {question.question}
            </h2>
            <div key={at} role="radiogroup" aria-labelledby="test-question" className="mt-6 grid gap-3">
              {question.options.map((option, i) => (
                <label
                  key={i}
                  className="flex min-h-14 cursor-pointer items-center gap-4 rounded-lg bg-white px-5 py-3 text-lg leading-snug text-ink transition-colors hover:bg-plum-wash has-checked:bg-marigold has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-white"
                >
                  <input
                    type="radio"
                    name="test-option"
                    className="h-5 w-5 shrink-0 accent-ink outline-none"
                    checked={answers[at] === i}
                    onChange={() => setAnswers((prev) => { const next = [...prev]; next[at] = i; return next; })}
                  />
                  {option}
                </label>
              ))}
            </div>
            <div className="mt-7 flex items-center justify-between">
              <button type="button" className="btn-quiet -ml-3" onClick={() => go(at - 1)} disabled={at === 0}>
                <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Back
              </button>
              {at < TEST_MARKS - 1 ? (
                <button type="button" className="btn-main" onClick={() => go(at + 1)} disabled={answers[at] === undefined}>
                  Next <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : (
                <button type="button" className="btn-main" onClick={finish} disabled={answers[at] === undefined}>See my marks</button>
              )}
            </div>
          </div>
        ) : last ? (
          <>
            <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-4xl !outline-none sm:text-5xl">
              You got <span className="whitespace-nowrap text-marigold">{last.score} out of {TEST_MARKS}</span>
            </h2>
            <p className="mt-3 text-xl text-white/90">{verdict(last.score)}</p>
            {startButton('Take a new test')}
            <ol className="mt-10 grid gap-4 lg:grid-cols-2">
              {last.questions.map((q, i) => {
                const right = last.answers[i] === q.answer;
                const Icon = right ? Check : X;
                return (
                  <li key={i} className="rounded-xl bg-white px-5 py-5 text-ink">
                    <p className={`flex items-center gap-2 font-semibold ${right ? 'text-accent' : 'text-alert'}`}>
                      <Icon className="h-5 w-5" strokeWidth={3} aria-hidden="true" /> {right ? 'Correct' : 'Not correct'}
                    </p>
                    <h3 className="mt-1.5 text-xl">{i + 1}. {q.question}</h3>
                    {!right && <p className="mt-2 text-ink-soft">You chose: {q.options[last.answers[i]]}</p>}
                    <p className="mt-2 font-semibold">Answer: {q.options[q.answer]}</p>
                    <p className="mt-1 text-ink-soft">{q.why}</p>
                  </li>
                );
              })}
            </ol>
          </>
        ) : (
          <>
            <h2 className="text-4xl sm:text-5xl">Test yourself for {TEST_MARKS} marks</h2>
            <p className="mt-3 max-w-[48ch] text-xl text-white/90">Ten quick questions on this topic, one mark each. You see the right answers at the end.</p>
            {startButton('Start the test')}
          </>
        )}
      </div>
    </section>
  );
}
