import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, MapPin, RotateCcw } from 'lucide-react';
import { numberOf, PLACE, shotFor } from '../lib/look';
import type { Lesson } from '../types/samjo';
import { Stage3D } from './stage/Stage3D';

/** The story, one filmed scene at a time, at the student's own pace. `film` sizes the picture. */
export function StoryPlayer({ lesson, film, className = '' }: {
  lesson: Pick<Lesson, 'characters' | 'scenes' | 'parts'>;
  film: string;
  className?: string;
}) {
  const [index, setIndex] = useState(0);
  const { scenes, characters } = lesson;
  const scene = scenes[index];
  const last = index === scenes.length - 1;
  const seed = useMemo(() => numberOf(scenes[0].narration), [scenes]);
  const place = PLACE[scene.backdrop];
  const part = lesson.parts?.[index];

  return (
    <section aria-label="Story" className={`on-film flex flex-col text-white transition-colors duration-500 ${className}`} style={{ backgroundColor: place.colour }}>
      <div className={`relative w-full overflow-hidden ${film}`}>
        <Stage3D scene={{ ...scene, shot: shotFor(index, seed) }} characters={characters} label={scene.propLabel} />
        <p key={scene.backdrop} className="fade-in absolute left-4 top-4 flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium leading-tight sm:left-6 sm:top-6" style={{ backgroundColor: place.colour }}>
          <MapPin className="h-4 w-4" aria-hidden="true" /> {place.name}
        </p>
        {scene.propLabel && (
          <p key={index} className="fade-in absolute bottom-2 left-1/2 max-w-[90%] -translate-x-1/2 truncate rounded-md bg-marigold px-2.5 py-0.5 text-[0.95rem] font-medium text-ink">{scene.propLabel}</p>
        )}
      </div>

      <div className="mx-auto w-full max-w-5xl px-5 py-5 sm:px-8">
        <div key={index} aria-live="polite" className="fade-in mx-auto min-h-[8.5rem] max-w-[62ch] sm:min-h-[7.25rem] sm:text-center">
          <p className="text-lg text-white/90">{scene.narration}</p>
          {scene.line && (
            <p className="mt-2 text-balance text-xl font-medium leading-snug sm:text-[1.75rem]">
              <span className="text-marigold">{characters[scene.speaker].name}: </span>
              {scene.line}
            </p>
          )}
        </div>
        {part && (
          <button
            type="button"
            key={`part ${index}`}
            onClick={() => document.getElementById(`part-${index + 1}`)?.scrollIntoView({ block: 'start' })}
            className="fade-in mx-auto mt-3 block w-full max-w-[62ch] rounded-lg bg-marigold px-4 py-2.5 text-left leading-snug text-ink transition-colors hover:bg-white sm:text-center"
          >
            In the topic, this is <strong>{scene.link.concept}</strong>. <span className="underline underline-offset-4">Read part {index + 1}: {part.title}</span>
          </button>
        )}
        <div className="mt-3 grid grid-cols-2 items-center gap-x-2 sm:grid-cols-[1fr_auto_1fr]">
          <button type="button" className="btn-quiet justify-self-start" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            <ArrowLeft className="h-5 w-5" aria-hidden="true" /> Back
          </button>
          <div className="order-first col-span-2 flex sm:order-none sm:col-span-1">
            {scenes.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Scene ${i + 1} of ${scenes.length}`}
                aria-current={i === index}
                onClick={() => setIndex(i)}
                className="group flex h-11 flex-1 items-center px-1 sm:w-12 sm:flex-none"
              >
                <span className={`h-1 w-full rounded-full transition-colors ${i <= index ? 'bg-marigold' : 'bg-white/35 group-hover:bg-white/60'}`} />
              </button>
            ))}
          </div>
          {last ? (
            <button type="button" className="btn-quiet justify-self-end" onClick={() => setIndex(0)}>
              <RotateCcw className="h-5 w-5" aria-hidden="true" /> Replay
            </button>
          ) : (
            <button type="button" className="btn-main justify-self-end !px-5" onClick={() => setIndex(index + 1)}>
              Next <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
