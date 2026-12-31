import { Equal } from 'lucide-react';
import { useMemo } from 'react';
import { DoubtChat } from '../components/DoubtChat';
import { StagePhoto } from '../components/stage/Stage3D';
import { StoryPlayer } from '../components/StoryPlayer';
import { TopicTest } from '../components/TopicTest';
import { LEVEL_COLOUR, numberOf, shotFor } from '../lib/look';
import { LEVELS, type ChatMessage, type SavedLesson, type TestResult } from '../types/samjo';

export function LessonPage({ saved, onMessages, onTest }: {
  saved: SavedLesson;
  onMessages: (id: string, messages: ChatMessage[]) => void;
  onTest: (saved: SavedLesson, test: TestResult) => void;
}) {
  const { lesson } = saved;
  const { explanation } = lesson;
  const level = LEVELS.find((l) => l.id === saved.level)?.label ?? '';
  const links = lesson.scenes.filter((s) => s.link.story && s.link.concept);

  const seed = useMemo(() => numberOf(lesson.scenes[0].narration), [lesson]);

  return (
    <article className="break-words">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-white px-5 py-3 sm:px-8">
        <h1 className="text-4xl">{lesson.title}</h1>
        <p className="flex items-center gap-3">
          <span className={`rounded-md px-2.5 py-1 font-semibold leading-none ${LEVEL_COLOUR[saved.level]}`}>{level}</span>
          <span className="text-ink-soft">{saved.language}</span>
        </p>
      </div>
      <StoryPlayer lesson={lesson} film="film-lesson" />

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
        <section className="bg-white px-5 py-16 sm:px-8 sm:py-20">
          <div className="mx-auto max-w-7xl">
            <h2 className="text-4xl sm:text-5xl">How the story matches the topic</h2>
            <ul className="mt-9 grid gap-x-8 gap-y-12 lg:grid-cols-2">
              {links.map((scene, i) => (
                <li key={i} className="flex flex-col">
                  <div className="relative aspect-[2/1] overflow-hidden rounded-t-xl">
                    <StagePhoto scene={scene} shot={shotFor(lesson.scenes.indexOf(scene), seed)} width={720} height={360} />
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
                </li>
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

      {lesson.conciseTakeaway && (
        <section className="bg-marigold px-5 py-14 sm:px-8">
          <div className="mx-auto max-w-7xl">
            <h2 className="text-2xl">Remember</h2>
            <p className="display mt-2 max-w-[34ch] text-3xl sm:text-[2.6rem]">{lesson.conciseTakeaway}</p>
          </div>
        </section>
      )}

      <TopicTest saved={saved} onTest={onTest} />

      <div className="bg-white px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-4xl"><DoubtChat saved={saved} onMessages={onMessages} /></div>
      </div>
    </article>
  );
}
