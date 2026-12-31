import { Equal } from 'lucide-react';
import { useMemo } from 'react';
import { DoubtChat } from '../components/DoubtChat';
import { StagePhoto } from '../components/stage/Stage3D';
import { StoryPlayer } from '../components/StoryPlayer';
import { TopicTest } from '../components/TopicTest';
import { Ring, Visual } from '../components/Visual';
import { LEVEL_COLOUR, numberOf, shotFor } from '../lib/look';
import { LEVELS, type ChatMessage, type Part, type SavedLesson, type Scene, type TestResult } from '../types/samjo';

/** One scene of the story next to what it stands for in the topic. */
function Match({ scene, shot }: { scene: Scene; shot: number }) {
  return (
    <div className="flex flex-col">
      <div className="relative aspect-[2/1] overflow-hidden rounded-t-xl">
        <StagePhoto scene={scene} shot={shot} width={720} height={360} />
      </div>
      <dl className="relative grid grid-cols-2">
        <div className="rounded-bl-xl bg-story-wash px-4 py-4 pr-7 sm:px-5">
          <dt className="text-story">In the story</dt>
          <dd className="mt-0.5 text-xl font-semibold leading-snug">{scene.link.story}</dd>
        </div>
        <div className="rounded-br-xl bg-accent px-4 py-4 pl-7 text-white sm:px-5 sm:pl-8">
          <dt>In the topic</dt>
          <dd className="mt-0.5 text-xl font-semibold leading-snug">{scene.link.concept}</dd>
        </div>
        <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-10 w-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-marigold">
          <Equal className="h-5 w-5" strokeWidth={3} />
        </span>
      </dl>
      <p className="mt-3 max-w-[60ch] text-lg leading-normal text-ink-soft">{scene.link.why}</p>
    </div>
  );
}

const goTo = (part: number) => document.getElementById(`part-${part + 1}`)?.scrollIntoView({ block: 'start' });

/** The definition, the big picture, and how the parts of the topic depend on each other. */
function WholeTopic({ lesson, parts }: { lesson: SavedLesson['lesson']; parts: Part[] }) {
  const { explanation, relations = [] } = lesson;
  return (
    <section className="px-5 py-16 sm:px-8 sm:py-20">
      <div className="mx-auto max-w-7xl">
        <h2 className="text-4xl sm:text-5xl">The whole topic</h2>
        <div className="mt-7 grid gap-x-16 gap-y-6 lg:grid-cols-2">
          <p className="text-[1.6rem] font-medium leading-snug text-accent">{explanation.definition}</p>
          <div className="space-y-4 text-lg">{explanation.body.map((para, i) => <p key={i}>{para}</p>)}</div>
        </div>
        <ol className="mt-12 grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {parts.map((part, i) => (
            <li key={i} className="border-t-3 border-accent pt-3">
              <button type="button" className="group text-left" onClick={() => goTo(i)}>
                <span className="display block text-4xl text-accent">{i + 1}</span>
                <span className="mt-1 block text-xl font-semibold leading-snug underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">{part.title}</span>
              </button>
              <ul className="mt-2 list-disc space-y-1 pl-5 leading-snug text-ink-soft marker:text-accent">
                {part.covers.map((c, k) => <li key={k}>{c}</li>)}
              </ul>
            </li>
          ))}
        </ol>
        {relations.length > 0 && (
          <div className="@container mt-14 rounded-xl border border-line bg-white p-5 sm:p-7">
            <h3 className="mb-6 text-xl text-accent">How the parts connect</h3>
            <div className="mx-auto max-w-4xl"><Ring items={parts.map((p) => ({ label: p.title, detail: '' }))} links={relations} /></div>
          </div>
        )}
      </div>
    </section>
  );
}

/** A part of the topic in full: explained, drawn, matched with the story, and tried on examples. */
function Chapter({ part, index, scene, shot }: { part: Part; index: number; scene: Scene | undefined; shot: number }) {
  return (
    <section id={`part-${index + 1}`} className={`px-5 py-16 sm:px-8 sm:py-20 ${index % 2 ? '' : 'bg-blush'}`}>
      <div className="mx-auto max-w-7xl">
        <h2 className="flex items-baseline gap-4 text-4xl sm:gap-6 sm:text-5xl">
          <span className="text-accent">{index + 1}</span> <span className="min-w-0">{part.title}</span>
        </h2>
        <div className="mt-9 grid gap-x-14 gap-y-10 lg:grid-cols-2">
          <div className="min-w-0">
            <div className="max-w-[66ch] space-y-4 text-lg">{part.explanation.map((para, i) => <p key={i}>{para}</p>)}</div>
            {part.formula && <pre className="mt-7 whitespace-pre-wrap rounded-xl bg-accent-deep p-6 font-mono leading-relaxed text-white">{part.formula}</pre>}
            {part.terms.length > 0 && (
              <dl className="mt-7 space-y-3 border-l-3 border-marigold pl-5">
                {part.terms.map((t, i) => <div key={i}><dt className="inline font-semibold">{t.term}: </dt><dd className="inline text-ink-soft">{t.meaning}</dd></div>)}
              </dl>
            )}
          </div>
          <div className="min-w-0 space-y-6">{part.visuals.map((v, i) => <Visual key={i} visual={v} />)}</div>
        </div>
        <div className="mt-10 grid gap-x-14 gap-y-10 lg:grid-cols-2">
          {scene && <Match scene={scene} shot={shot} />}
          <div className="min-w-0 space-y-7 text-lg">
            <div>
              <h3 className="text-[1.4rem]">In the real world</h3>
              <p className="mt-2 max-w-[66ch]">{part.example}</p>
            </div>
            {part.connection && (
              <div>
                <h3 className="text-[1.4rem]">How it connects</h3>
                <p className="mt-2 max-w-[66ch]">{part.connection}</p>
              </div>
            )}
            {part.mistake && (
              <div className="rounded-xl bg-alert-wash px-6 py-5">
                <h3 className="text-[1.4rem] text-alert">Where students go wrong</h3>
                <p className="mt-2 max-w-[66ch]">{part.mistake}</p>
              </div>
            )}
          </div>
        </div>
        {part.worked.problem && (
          <div className="mt-10 rounded-xl bg-plum px-6 py-8 text-white sm:px-9">
            <h3 className="text-[1.6rem]">Worked example</h3>
            <p className="mt-3 max-w-[80ch] whitespace-pre-line text-lg">{part.worked.problem}</p>
            <ol className="mt-5 max-w-[80ch] space-y-3.5 text-lg">
              {part.worked.steps.map((step, i) => (
                <li key={i} className="flex gap-4">
                  <span aria-hidden="true" className="w-5 shrink-0 text-right font-semibold tabular-nums text-marigold">{i + 1}</span>
                  <span className="min-w-0 whitespace-pre-line">{step.replace(/^(step\s*\d+\s*[:.)-]?|\d+[.)])\s+/i, '')}</span>
                </li>
              ))}
            </ol>
            {part.worked.result && <p className="mt-6 max-w-[80ch] rounded-lg bg-marigold px-5 py-3.5 text-lg font-semibold leading-snug text-ink">{part.worked.result}</p>}
          </div>
        )}
      </div>
    </section>
  );
}

function Points({ title, points }: { title: string; points: string[] }) {
  return (
    <div>
      <h2 className="text-4xl">{title}</h2>
      <ul className="mt-6 space-y-3.5 text-lg leading-snug">
        {points.map((p, i) => (
          <li key={i} className="flex gap-3">
            <span aria-hidden="true" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-marigold" /> <span>{p}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LessonPage({ saved, onMessages, onTest }: {
  saved: SavedLesson;
  onMessages: (id: string, messages: ChatMessage[]) => void;
  onTest: (saved: SavedLesson, test: TestResult) => void;
}) {
  const { lesson } = saved;
  const { explanation, parts } = lesson;
  const level = LEVELS.find((l) => l.id === saved.level)?.label ?? '';
  const links = lesson.scenes.filter((s) => s.link.story && s.link.concept);

  const seed = useMemo(() => numberOf(lesson.scenes[0].narration), [lesson]);

  return (
    <article className="break-words">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-page px-5 py-3 sm:px-8">
        <h1 className="text-4xl">{lesson.title}</h1>
        <p className="flex items-center gap-3">
          <span className={`rounded-md px-2.5 py-1 font-semibold leading-none ${LEVEL_COLOUR[saved.level]}`}>{level}</span>
          <span className="text-ink-soft">{saved.language}</span>
        </p>
      </div>
      <StoryPlayer lesson={lesson} film={parts ? 'film-parts' : 'film-lesson'} />

      {parts ? (
        <>
          <WholeTopic lesson={lesson} parts={parts} />
          {parts.map((part, i) => <Chapter key={i} part={part} index={i} scene={lesson.scenes[i]} shot={shotFor(i, seed)} />)}
          <section className="bg-accent-deep px-5 py-16 text-white sm:px-8 sm:py-20">
            <div className="mx-auto grid max-w-7xl gap-14 lg:grid-cols-2">
              <Points title="Key points" points={explanation.keyPoints} />
              {!!lesson.uses?.length && <Points title="Where it is used" points={lesson.uses} />}
            </div>
          </section>
        </>
      ) : (
        <>

      <section className="bg-accent-deep px-5 py-16 text-white sm:px-8 sm:py-20">
        <div className="mx-auto max-w-7xl">
          <h2 className="text-4xl sm:text-5xl">How it really works</h2>
          <ol className="mt-9 grid gap-x-8 gap-y-9 sm:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
            {lesson.howItWorks.map((step, i) => (
              <li key={i} className="border-t-3 border-marigold pt-4">
                <span className="display block text-6xl text-marigold">{i + 1}</span>
                <h3 className="mt-3 text-[1.4rem]">{step.title}</h3>
                <p className="mt-2 text-lg leading-normal text-white/90">{step.detail}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {links.length > 0 && (
        <section className="bg-blush px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-7xl">
            <h2 className="text-4xl sm:text-5xl">How the story matches the topic</h2>
            <ul className="mt-9 grid gap-x-8 gap-y-12 lg:grid-cols-2">
              {links.map((scene, i) => (
                <li key={i}><Match scene={scene} shot={shotFor(lesson.scenes.indexOf(scene), seed)} /></li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[1fr_24rem] lg:gap-16">
          <div>
            <h2 className="text-4xl sm:text-5xl">The actual concept</h2>
            <p className="mt-7 max-w-[40ch] text-[1.7rem] font-medium leading-snug text-accent">{explanation.definition}</p>
            {explanation.body.map((para, i) => (
              <p key={i} className="mt-5 max-w-[66ch] text-lg">{para}</p>
            ))}
            {explanation.example && (
              <pre className="mt-7 whitespace-pre-wrap rounded-xl bg-accent-deep p-6 font-mono leading-relaxed text-white">{explanation.example}</pre>
            )}
          </div>
          {explanation.keyPoints.length > 0 && (
            <aside className="self-start rounded-xl bg-plum px-6 py-7 text-white">
              <h3 className="display text-[1.75rem]">Key points</h3>
              <ul className="mt-4 space-y-3.5 text-lg leading-snug">
                {explanation.keyPoints.map((p, i) => (
                  <li key={i} className="flex gap-3">
                    <span aria-hidden="true" className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-marigold" /> <span>{p}</span>
                  </li>
                ))}
              </ul>
            </aside>
          )}
        </div>
      </section>

        </>
      )}

      {lesson.conciseTakeaway && (
        <section className="bg-marigold px-5 py-14 sm:px-8">
          <div className="mx-auto max-w-7xl">
            <h2 className="text-2xl">Remember</h2>
            <p className="display mt-2 max-w-[34ch] text-3xl sm:text-[2.6rem]">{lesson.conciseTakeaway}</p>
          </div>
        </section>
      )}

      <TopicTest saved={saved} onTest={onTest} />

      <div className="bg-blush px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-4xl"><DoubtChat saved={saved} onMessages={onMessages} /></div>
      </div>
    </article>
  );
}
