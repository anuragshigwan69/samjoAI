import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Notice } from '../components/Notice';
import { PickOrType } from '../components/PickOrType';
import { Rise } from '../components/Rise';
import { OnSilk, usePose } from '../components/Emblem';
import { TopicLine } from '../components/TopicLine';
import { chosenTopic } from '../lib/chosenTopic';
import type { Progress } from '../services/api';
import {
  LANGUAGES,
  LEVELS,
  TEST_MARKS,
  YEARS,
  type Language,
  type LessonRequest,
  type Level,
  type SavedLesson,
} from '../types/samjo';

const FIELDS = [
  'Computer Engineering', 'Information Technology', 'Mechanical Engineering', 'Civil Engineering',
  'Electrical Engineering', 'Electronics', 'Science', 'Commerce', 'Arts', 'Medical', 'Law',
  'Management', 'School',
];

const DOING: Record<Progress['step'], string> = {
  plan: 'Planning everything this topic includes.',
  write: 'Writing each part in full, with its diagrams.',
  check: 'Checking every part for gaps.',
  facts: 'Checking every fact, number and table.',
};

const TITLE = 'text-[min(2.9rem,10.6vw)] sm:text-[clamp(3.2rem,7vw,6.9rem)] !leading-[1.03] tracking-[-0.03em]';
const PAGE = 'opening flex flex-col justify-end px-6 pb-9 text-accent sm:px-12 sm:pb-14 xl:px-20';
/** The better a student knows the topic, the closer the two petals are. */
const NEARNESS = { beginner: 'far', intermediate: 'near', expert: 'joined' } as const;

export function HomePage({ name, recent, busy, progress, error, onCreate }: {
  name: string;
  recent: SavedLesson[];
  busy: LessonRequest | null;
  progress: Progress;
  error: string | null;
  /** Resolves true once the lesson is ready. */
  onCreate: (request: LessonRequest) => Promise<boolean>;
}) {
  const [topic, setTopic] = useState(chosenTopic.read);
  const [field, setField] = useState('');
  const [year, setYear] = useState('');
  const [language, setLanguage] = useState<Language>('English');
  const [step, setStep] = useState<'topic' | 'level'>('topic');
  const [details, setDetails] = useState(false);
  const [considered, setConsidered] = useState<Level>('beginner');
  const levelHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => chosenTopic.keep(''), []);

  // Students only fill in their details once: the last lesson remembers them.
  const last = recent[0];
  const remembered = useRef(false);
  useEffect(() => {
    if (!last || remembered.current) return;
    remembered.current = true;
    setField((v) => v || last.field);
    setYear((v) => v || last.year);
    setLanguage((v) => (v === 'English' ? last.language : v));
  }, [last]);
  const known = Boolean(last && field.trim() && year) && !details;

  useEffect(() => {
    if (step === 'level') levelHeading.current?.focus({ preventScroll: true });
  }, [step]);

  usePose(busy ? 'turning' : step === 'level' ? NEARNESS[considered] : 'aside');

  function next(e: FormEvent) {
    e.preventDefault();
    if (topic.trim().length < 2) return;
    setStep('level');
    window.scrollTo(0, 0);
  }

  async function create(level: Level) {
    const created = await onCreate({ topic: topic.trim(), field: field.trim(), year, language, level });
    if (created) {
      setTopic('');
      setStep('topic');
    }
  }

  const firstName = name.trim().split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase());

  if (busy) {
    return (
      <section role="status" className={`flex-1 ${PAGE}`}>
        <h1 className={`break-words ${TITLE}`}><OnSilk><Rise lines={['Preparing', busy.topic]} /></OnSilk></h1>
        <p key={progress.step} className="settle mt-6 text-xl"><OnSilk>{DOING[progress.step]} A complete lesson takes one to two minutes.</OnSilk></p>
        {progress.parts.length > 0 && (
          <ol className="settle mt-6 max-w-2xl columns-1 gap-x-10 text-lg text-ink sm:columns-2 lg:w-[44vw]">
            {progress.parts.map((part, i) => <li key={part} className="break-inside-avoid py-1 leading-snug"><OnSilk>{i + 1}. {part}</OnSilk></li>)}
          </ol>
        )}
      </section>
    );
  }

  if (step === 'level') {
    return (
      <section className={`flex-1 ${PAGE}`}>
        <button type="button" className="quiet-link settle gap-2.5 self-start" onClick={() => setStep('topic')}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Change topic
        </button>
        <h1 ref={levelHeading} tabIndex={-1} className={`mt-5 break-words !outline-none ${TITLE}`}>
          <OnSilk><Rise lines={['How well do you', `know ${topic.trim()}?`]} /></OnSilk>
        </h1>
        {error && <div className="mt-7 max-w-xl"><Notice>{error}</Notice></div>}
        <ul className="levels mt-8 max-w-2xl border-t border-ink/42 sm:mt-10 lg:w-[40vw]">
          {LEVELS.map((l, i) => (
            <li key={l.id} className="settle" style={{ animationDelay: `${0.35 + i * 0.09}s` }}>
              <button
                type="button"
                onClick={() => create(l.id)}
                onPointerEnter={() => setConsidered(l.id)}
                onFocus={() => setConsidered(l.id)}
                className="row-line flex w-full items-center justify-between gap-6 py-4 text-left"
              >
                <span className="shift">
                  <span className="display block text-3xl sm:text-[2.5rem]">{l.label}</span>
                  <span className="mt-1 block text-lg leading-snug text-ink">{l.feeling}</span>
                </span>
                <ArrowRight className="h-6 w-6 shrink-0" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <>
      <section className={`min-h-[calc(100svh-6rem)] ${PAGE}`}>
        {firstName && <p className="settle mb-3 text-xl sm:text-2xl"><OnSilk>Welcome, {firstName}</OnSilk></p>}
        <h1 className={TITLE}><OnSilk><Rise lines={['What do you want', 'to understand?']} /></OnSilk></h1>
        <form onSubmit={next} className="settle mt-7 max-w-3xl text-ink sm:mt-10 lg:w-[37vw]" style={{ animationDelay: '0.55s' }}>
          <TopicLine value={topic} onChange={setTopic} action="Continue" />
          {known ? (
            <p className="mt-6 flex flex-wrap items-center gap-x-6 text-lg">
              {[field, year, language].join(', ')}
              <button type="button" className="quiet-link text-accent" onClick={() => setDetails(true)}>Change</button>
            </p>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-x-8 gap-y-5">
              <div className="col-span-2">
                <label htmlFor="field" className="text-ink-soft">Field of study</label>
                <PickOrType id="field" value={field} options={FIELDS} onChange={setField} maxLength={80} placeholder="Type or choose" />
              </div>
              <label className="block">
                <span className="text-ink-soft">Year</span>
                <select className="field" value={year} onChange={(e) => setYear(e.target.value)} required>
                  <option value="" disabled>Choose</option>
                  {YEARS.map((y) => <option key={y}>{y}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-ink-soft">Language</span>
                <select className="field" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                  {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              </label>
            </div>
          )}
        </form>
      </section>

      {recent.length > 0 && (
        <section className="opening bg-blush px-6 py-16 text-accent sm:px-12 sm:py-24 xl:px-20">
          <div className="flex items-baseline justify-between gap-6">
            <h2 className="text-4xl sm:text-5xl">Your lessons</h2>
            {recent.length > 4 && <a href="#/history" className="quiet-link">See all {recent.length}</a>}
          </div>
          <ul className="levels mt-8 border-t border-ink/42">
            {recent.slice(0, 4).map((l) => {
              const best = Math.max(...l.tests.map((t) => t.score));
              return (
                <li key={l.id}>
                  <a href={`#/lesson/${l.id}`} className="row-line grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-5 sm:grid-cols-[2fr_1fr_1fr_auto]">
                    <span className="display shift break-words text-2xl sm:text-3xl">{l.lesson.title}</span>
                    <span className="text-lg text-ink max-sm:order-1">{LEVELS.find((x) => x.id === l.level)?.label}</span>
                    <span className="text-lg tabular-nums text-ink max-sm:order-2 max-sm:text-right">{l.tests.length ? `Test ${best}/${TEST_MARKS}` : 'Test not taken'}</span>
                    <ArrowRight className="h-5 w-5 max-sm:hidden" strokeWidth={1.5} aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
