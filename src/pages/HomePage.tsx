import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, GraduationCap, Languages, Mountain, Signpost, Sprout } from 'lucide-react';
import { PickOrType } from '../components/PickOrType';
import { LessonPoster, TopicPoster } from '../components/Poster';
import { Notice } from '../components/Notice';
import { Stage3D } from '../components/stage/Stage3D';
import { FEATURED, topicsFor, type Featured } from '../lib/ideas';
import { LEVEL_COLOUR, PLACE } from '../lib/look';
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

const WIDE = '(min-width: 64rem)';
/** Phones get the form alone, which opens faster and leaves nothing to scroll past. */
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

export function HomePage({ name, recent, busy, error, onCreate }: {
  name: string;
  recent: SavedLesson[];
  busy: LessonRequest | null;
  error: string | null;
  /** Resolves true once the lesson is ready. */
  onCreate: (request: LessonRequest) => Promise<boolean>;
}) {
  const [topic, setTopic] = useState('');
  const [field, setField] = useState('');
  const [year, setYear] = useState('');
  const [language, setLanguage] = useState<Language>('English');
  const [step, setStep] = useState<'topic' | 'level'>('topic');
  const [level, setLevel] = useState<Level | null>(null);
  const levelHeading = useRef<HTMLHeadingElement>(null);
  const wide = useWide();
  const [featured, setFeatured] = useState(() => Math.floor(Math.random() * FEATURED.length));
  const [held, setHeld] = useState(false);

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

  const show = FEATURED[featured];
  const choosing = step === 'level' && !busy;
  const shot = choosing && level ? LEVEL_SHOT[level] : show;
  const scene: StageScene = busy ? { ...shot.scene, moods: { left: 'thinking', right: 'thinking' } } : shot.scene;
  const place = PLACE[scene.backdrop];
  const kept = Math.min(recent.length, 4);
  // The student's own topics are not suggested again.
  const ideas = useMemo(() => {
    const known = new Set(recent.map((l) => l.topic.trim().toLowerCase()));
    return FEATURED.filter((f) => !known.has(f.topic.toLowerCase()));
  }, [recent]);
  const firstName = name.trim().split(/\s+/)[0].replace(/^./, (c) => c.toUpperCase());

  // A new place every few seconds, unless the student is looking at this one or prefers no movement.
  useEffect(() => {
    if (!wide || held || choosing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => {
      if (!document.hidden && window.location.hash.length < 3) setFeatured((i) => (i + 1) % FEATURED.length);
    }, 9000);
    return () => clearInterval(timer);
  }, [wide, held, choosing, featured]);

  function learn(chosen: string) {
    setTopic(chosen);
    setFeatured(FEATURED.findIndex((f) => f.topic === chosen));
    if (field.trim() && year) setStep('level');
  }

  return (
    <>
      <div className="grid lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[minmax(0,37rem)_1fr]">
        {busy ? (
          <div role="status" className={`step-in flex flex-col justify-center px-5 py-20 sm:px-10 ${LEVEL_COLOUR[busy.level]}`}>
            <h1 className="break-words text-5xl sm:text-6xl">Writing your story on {busy.topic}</h1>
            <p className="mt-5 text-xl">Finding the right people and the right place. This usually takes less than half a minute.</p>
            <div className="working mt-10 rounded-full" />
          </div>
        ) : step === 'level' ? (
          <div className="step-in flex flex-col bg-white px-5 pb-10 pt-6 sm:px-10">
            <button type="button" className="btn-quiet -ml-3 self-start" onClick={() => { setStep('topic'); setLevel(null); }}>
              <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Change topic
            </button>
            <h1 ref={levelHeading} tabIndex={-1} className="mt-3 break-words text-4xl !outline-none sm:text-5xl">
              How well do you know {topic.trim()}?
            </h1>
            {error && <div className="mt-6"><Notice>{error}</Notice></div>}
            <ul className="mt-7 flex flex-1 flex-col gap-3">
              {LEVELS.map((l) => {
                const Icon = LEVEL_ICON[l.id];
                return (
                  <li key={l.id} className="flex flex-1">
                    <button
                      type="button"
                      onClick={() => create(l.id)}
                      onPointerEnter={(e) => e.pointerType === 'mouse' && setLevel(l.id)}
                      onFocus={() => setLevel(l.id)}
                      className={`group flex w-full items-center gap-5 rounded-xl px-5 py-5 text-left transition-transform hover:translate-x-1 sm:px-7 ${LEVEL_COLOUR[l.id]}`}
                    >
                      <Icon className="h-9 w-9 shrink-0" strokeWidth={1.6} aria-hidden="true" />
                      <span className="flex-1">
                        <span className="display block text-3xl">{l.label}</span>
                        <span className="mt-1 block text-lg leading-snug">{l.feeling}</span>
                        <span className="block leading-snug">{l.promise}</span>
                      </span>
                      <ArrowRight className="h-7 w-7 shrink-0 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <div className="flex flex-col justify-center bg-white px-5 py-9 sm:px-10">
            <p className="text-xl text-accent">{firstName ? `Hello, ${firstName}` : 'Hello'}</p>
            <h1 className="mt-1 text-[2.6rem] sm:text-6xl">What do you want to understand?</h1>
            <form onSubmit={next} className="mt-7 space-y-5">
              <div>
                <label className="block">
                  <span className="label"><BookOpen className="h-5 w-5 text-accent" aria-hidden="true" /> Topic</span>
                  <input
                    className="field !h-14 !text-xl"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    required
                    minLength={2}
                    maxLength={150}
                    autoFocus={wide}
                    placeholder="Type any topic"
                  />
                </label>
                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Topics to try">
                  {topicsFor(field).map((t) => (
                    <button key={t} type="button" className="chip" onClick={() => setTopic(t)}>{t}</button>
                  ))}
                </div>
              </div>
              <div>
                <label htmlFor="field" className="label w-fit"><GraduationCap className="h-5 w-5 text-accent" aria-hidden="true" /> Field or department</label>
                <PickOrType id="field" value={field} options={FIELDS} onChange={setField} maxLength={80} placeholder="Type or pick" />
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="block">
                  <span className="label"><CalendarDays className="h-5 w-5 text-accent" aria-hidden="true" /> Current year</span>
                  <select className="field" value={year} onChange={(e) => setYear(e.target.value)} required>
                    <option value="" disabled>Choose</option>
                    {YEARS.map((y) => <option key={y}>{y}</option>)}
                  </select>
                </label>
                <label className="block">
                  <span className="label"><Languages className="h-5 w-5 text-accent" aria-hidden="true" /> Answer in</span>
                  <select className="field" value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                    {LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </label>
              </div>
              <button type="submit" className="btn-main !min-h-14 w-full !text-xl">
                Choose my level <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </form>
          </div>
        )}

        {wide && (
          <section
            aria-label="Topics as stories"
            className="on-film sticky top-0 flex h-[calc(100svh-4rem)] min-h-[34rem] flex-col text-white transition-colors duration-500"
            style={{ backgroundColor: place.colour }}
            onPointerEnter={() => setHeld(true)}
            onPointerLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
          >
            <div className="relative min-h-0 flex-1">
              <Stage3D scene={scene} characters={shot.cast} label={place.name} />
            </div>
            {!busy && !choosing && (
              <div className="flex items-end gap-6 px-9 pb-8 pt-6">
                <div key={featured} className="fade-in min-h-[8.6rem] flex-1">
                  <h2 className="text-[2.6rem]">{show.topic}</h2>
                  <p className="mt-2 max-w-[44ch] text-xl leading-snug">{show.story}</p>
                </div>
                <div className="flex flex-col items-end gap-3">
                  <div className="flex">
                    {FEATURED.map((f, i) => (
                      <button key={f.topic} type="button" aria-label={f.topic} aria-current={i === featured} onClick={() => setFeatured(i)} className="group grid h-11 w-7 place-items-center">
                        <span className={`h-2.5 w-2.5 rounded-full transition-colors ${i === featured ? 'bg-marigold' : 'bg-white/40 group-hover:bg-white'}`} />
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn-main whitespace-nowrap" onClick={() => learn(show.topic)}>Learn this topic</button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>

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
