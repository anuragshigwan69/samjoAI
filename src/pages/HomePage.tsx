import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, GraduationCap, Languages, Mountain, Signpost, Sprout } from 'lucide-react';
import { PickOrType } from '../components/PickOrType';
import { LessonPoster, TopicPoster } from '../components/Poster';
import { Notice } from '../components/Notice';
import { FilmHero, ReelCaption, useReel } from '../components/FilmHero';
import { chosenTopic } from '../lib/chosenTopic';
import { FEATURED, topicsFor, type Featured } from '../lib/ideas';
import { LEVEL_COLOUR } from '../lib/look';
import type { StageScene } from '../stage3d/engine';
import {
  LANGUAGES,
  LEVELS,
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

type Shot = Pick<Featured, 'cast' | 'scene'>;

/** The scene beside the levels follows the level the student is considering. */
const LEVEL_SHOT: Record<Level, Shot> = {
  beginner: {
    cast: [{ name: 'Ishita', look: 'girl' }, { name: 'Mohan', look: 'elder' }],
    scene: { backdrop: 'park', action: 'show', prop: 'plant', speaker: 0, moods: { left: 'confused', right: 'happy' }, shot: 1 },
  },
  intermediate: {
    cast: [{ name: 'Ashwin', look: 'boy' }, { name: 'Revathi', look: 'woman' }],
    scene: { backdrop: 'classroom', action: 'show', prop: 'note', speaker: 0, moods: { left: 'thinking', right: 'happy' }, shot: 0 },
  },
  expert: {
    cast: [{ name: 'Sana', look: 'girl' }, { name: 'Vivek', look: 'man' }],
    scene: { backdrop: 'lab', action: 'choose', prop: 'bulb', speaker: 0, moods: { left: 'proud', right: 'happy' }, shot: 2 },
  },
};
const LEVEL_ICON: Record<Level, typeof Sprout> = { beginner: Sprout, intermediate: Signpost, expert: Mountain };

export function HomePage({ active, name, recent, busy, error, onCreate }: {
  /** False while another page is on screen. */
  active: boolean;
  name: string;
  recent: SavedLesson[];
  busy: LessonRequest | null;
  error: string | null;
  /** Resolves true once the lesson is ready. */
  onCreate: (request: LessonRequest) => Promise<boolean>;
}) {
  const [topic, setTopic] = useState(chosenTopic.read);
  const [field, setField] = useState('');
  const [year, setYear] = useState('');
  const [language, setLanguage] = useState<Language>('English');
  const [step, setStep] = useState<'topic' | 'level'>('topic');
  const [level, setLevel] = useState<Level | null>(null);
  const levelHeading = useRef<HTMLHeadingElement>(null);
  const [typing, setTyping] = useState(false);
  const [details, setDetails] = useState(false);
  const choosing = step === 'level' && !busy;
  const reel = useReel(active && !choosing && !typing, () => Math.floor(Math.random() * FEATURED.length));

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

  useEffect(() => {
    if (step === 'level') levelHeading.current?.focus();
  }, [step]);

  function next(e: FormEvent) {
    e.preventDefault();
    if (topic.trim().length >= 2) setStep('level');
  }

  async function create(chosen: Level) {
    setLevel(chosen);
    const created = await onCreate({ topic: topic.trim(), field: field.trim(), year, language, level: chosen });
    if (created) {
      setTopic('');
      setStep('topic');
      setLevel(null);
    }
  }

  const shot = choosing && level ? LEVEL_SHOT[level] : reel.show;
  const scene: StageScene = busy ? { ...shot.scene, moods: { left: 'thinking', right: 'thinking' } } : shot.scene;
  // Known from the last lesson, so only the topic is asked.
  const known = Boolean(last && field.trim() && year) && !details;
  const kept = Math.min(recent.length, 4);
  // The student's own topics are not suggested again.
  const ideas = useMemo(() => {
    const known = new Set(recent.map((l) => l.topic.trim().toLowerCase()));
    return FEATURED.filter((f) => !known.has(f.topic.toLowerCase()));
  }, [recent]);
  const firstName = name.trim().split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase());

  function learn(chosen: string) {
    setTopic(chosen);
    reel.setIndex(FEATURED.findIndex((f) => f.topic === chosen));
    if (field.trim() && year) setStep('level');
    else document.getElementById('field')?.focus();
  }

  return (
    <>
      <FilmHero
        shot={{ cast: shot.cast, scene }}
        onHold={reel.setHeld}
        className="min-h-[calc(100svh-4rem)]"
        caption={step === 'topic' && !busy && <ReelCaption reel={reel} onChoose={learn} />}
      >
        {busy ? (
          <div role="status" className="step-in">
            <h1 className="break-words text-5xl sm:text-6xl xl:text-7xl">Writing your story on {busy.topic}</h1>
            <p className="mt-5 max-w-[38ch] text-xl">Finding the right people and the right place. This usually takes less than half a minute.</p>
            <div className="working mt-9 max-w-xl rounded-full" />
          </div>
        ) : step === 'level' ? (
          <div className="step-in">
            <button type="button" className="btn-quiet -ml-3" onClick={() => { setStep('topic'); setLevel(null); }}>
              <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Change topic
            </button>
            <h1 ref={levelHeading} tabIndex={-1} className="mt-2 break-words text-4xl !outline-none sm:text-6xl">
              How well do you know {topic.trim()}?
            </h1>
            {error && <div className="mt-6"><Notice>{error}</Notice></div>}
            <ul className="mt-7 max-w-xl space-y-3">
              {LEVELS.map((l) => {
                const Icon = LEVEL_ICON[l.id];
                const inside = (
                  <>
                    <Icon className="h-9 w-9 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                    <span className="flex-1 pl-12">
                      <span className="display block text-3xl">{l.label}</span>
                      <span className="mt-1 block text-lg leading-snug">{l.feeling}</span>
                      <span className="block leading-snug">{l.promise}</span>
                    </span>
                    <ArrowRight className="h-7 w-7 shrink-0" aria-hidden="true" />
                  </>
                );
                return (
                  <li key={l.id}>
                    <button
                      type="button"
                      onClick={() => create(l.id)}
                      onPointerEnter={(e) => e.pointerType === 'mouse' && setLevel(l.id)}
                      onFocus={() => setLevel(l.id)}
                      className="level relative block w-full overflow-hidden rounded-xl bg-white text-left text-ink"
                    >
                      <span className="flex items-center px-6 py-4.5">{inside}</span>
                      <span aria-hidden="true" className={`level-fill absolute inset-0 flex items-center px-6 py-4.5 ${LEVEL_COLOUR[l.id]}`}>{inside}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <>
            <p className="text-xl text-[#ffd27a]">{firstName ? `Hello, ${firstName}` : 'Hello'}</p>
            <h1 className="mt-1 text-[min(2.5rem,9.8vw)] sm:text-[clamp(2.8rem,4.9vw,4.7rem)] !leading-none">
              {['What do you want', 'to understand?'].map((words, i) => (
                <span key={words} className="rise" style={{ '--i': i, '--wait': '250ms' } as CSSProperties}><span>{words}{' '}</span></span>
              ))}
            </h1>
            <form onSubmit={next} className="mt-7 max-w-2xl" onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}>
              <label htmlFor="topic" className="sr-only">Topic</label>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:rounded-xl sm:bg-white sm:p-2">
                <input
                  id="topic"
                  className="h-14 min-w-0 rounded-lg sm:flex-1 bg-white px-4 text-xl text-ink placeholder:text-ink-soft focus:outline-2 focus:outline-marigold sm:text-2xl"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  required
                  minLength={2}
                  maxLength={150}
                  placeholder="Type any topic"
                />
                <button type="submit" className="btn-main order-last !min-h-14 whitespace-nowrap hover:!bg-ink hover:!text-white max-sm:hidden">
                  Choose my level <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Topics to try">
                {topicsFor(field).map((t) => (
                  <button key={t} type="button" className="chip" onClick={() => setTopic(t)}>{t}</button>
                ))}
              </div>
              {known ? (
                <p className="mt-5 text-lg">
                  {[field, year, language].join(', ')}
                  <button type="button" className="btn-quiet ml-1 underline underline-offset-4" onClick={() => setDetails(true)}>Change</button>
                </p>
              ) : (
                <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-[1.4fr_1fr_1.2fr]">
                  <div className="col-span-2 xl:col-span-1">
                    <label htmlFor="field" className="label w-fit"><GraduationCap className="h-5 w-5 text-marigold" aria-hidden="true" /> I study</label>
                    <PickOrType id="field" value={field} options={FIELDS} onChange={setField} maxLength={80} placeholder="Type or pick" />
                  </div>
                  <label className="block">
                    <span className="label"><CalendarDays className="h-5 w-5 text-marigold" aria-hidden="true" /> Year</span>
                    <select className="field" value={year} onChange={(e) => setYear(e.target.value)} required>
                      <option value="" disabled>Choose</option>
                      {YEARS.map((y) => <option key={y}>{y}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="label"><Languages className="h-5 w-5 text-marigold" aria-hidden="true" /> Explain in</span>
                    <select className="field" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                      {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                    </select>
                  </label>
                </div>
              )}
              <button type="submit" className="btn-main mt-6 !min-h-14 w-full !text-xl sm:hidden">
                Choose my level <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          </>
        )}
      </FilmHero>

      {step === 'topic' && !busy && (
        <section className="grid gap-x-5 gap-y-12 bg-story-wash px-5 py-14 sm:px-10 sm:py-16 lg:grid-cols-4">
          {recent.length > 0 && (
            <Row count={kept} title="Continue learning" more={recent.length > 4 && <a href="#/history" className="text-link whitespace-nowrap">See all {recent.length}</a>}>
              {recent.slice(0, 4).map((l) => <li key={l.id}><LessonPoster saved={l} /></li>)}
            </Row>
          )}
          {/* Fills the row beside the lessons, or a row of its own. */}
          <Row count={kept % 4 ? 4 - kept : 4} title={recent.length ? 'Try next' : 'Start with one of these'}>
            {ideas.slice(0, kept % 4 ? 4 - kept : 4).map((f) => (
              <li key={f.topic}><TopicPoster idea={f} onChoose={() => { learn(f.topic); window.scrollTo(0, 0); }} /></li>
            ))}
          </Row>
        </section>
      )}
    </>
  );
}

/** Posters under a title, `count` columns wide on a large screen. */
function Row({ count, title, more, children }: { count: number; title: string; more?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col lg:[grid-column:span_var(--n)]" style={{ '--n': count } as CSSProperties}>
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-4xl">{title}</h2>
        {more}
      </div>
      <ul className="mt-6 grid flex-1 gap-5 sm:grid-cols-2 lg:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]">{children}</ul>
    </div>
  );
}
