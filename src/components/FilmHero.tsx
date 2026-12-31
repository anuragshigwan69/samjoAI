import { useEffect, useState, type ReactNode } from 'react';
import { FEATURED, type Featured } from '../lib/ideas';
import { PLACE } from '../lib/look';
import { Stage3D } from './stage/Stage3D';

const REEL_MS = 9000;
const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Goes through the featured topics, unless someone is looking at one or prefers no movement. */
export function useReel(running: boolean, first = () => 0) {
  const [index, setIndex] = useState(first);
  const [held, setHeld] = useState(false);
  const still = prefersStill();

  useEffect(() => {
    if (!running || held || still) return;
    const timer = setInterval(() => {
      if (!document.hidden && window.scrollY < window.innerHeight / 2) setIndex((i) => (i + 1) % FEATURED.length);
    }, REEL_MS);
    return () => clearInterval(timer);
  }, [running, held, still, index]);

  return { index, setIndex, held, setHeld, show: FEATURED[index], moves: running && !still };
}

/** The first screen: a film on one side, words on the other, all in the colour of the place on show. */
export function FilmHero({ shot, children, caption, onHold, className = '' }: {
  shot: Pick<Featured, 'cast' | 'scene'>;
  children: ReactNode;
  caption?: ReactNode;
  onHold?: (held: boolean) => void;
  className?: string;
}) {
  const place = PLACE[shot.scene.backdrop];
  return (
    <section
      className={`on-film relative isolate flex flex-col text-white transition-colors duration-1000 lg:justify-center ${className}`}
      style={{ backgroundColor: place.colour }}
    >
      <div
        className="film-side relative h-[36svh] min-h-60 shrink-0 lg:absolute lg:top-0 lg:bottom-36 lg:left-[46%] lg:right-0 lg:h-auto"
        onPointerEnter={() => onHold?.(true)}
        onPointerLeave={() => onHold?.(false)}
      >
        <Stage3D scene={shot.scene} characters={shot.cast} label={place.name} />
      </div>
      <div className="relative w-full px-5 pb-9 pt-2 sm:px-10 lg:w-1/2 lg:max-w-[46rem] lg:py-10 lg:pr-0 xl:pl-16">{children}</div>
      {caption}
    </section>
  );
}

/** What is on show, and the way to the other topics. */
export function ReelCaption({ reel, onChoose }: { reel: ReturnType<typeof useReel>; onChoose: (topic: string) => void }) {
  const { show, index, setIndex, setHeld, held, moves } = reel;
  return (
    <div
      className={`relative px-5 pb-8 sm:px-10 lg:absolute lg:bottom-0 lg:left-[53%] lg:right-0 lg:pb-6 ${held ? 'held' : ''}`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <div>
        <button type="button" onClick={() => onChoose(show.topic)} className="group flex w-full items-end justify-between gap-6 rounded text-left max-lg:flex-col max-lg:items-start max-lg:gap-2">
          <span key={show.topic} className="block lg:min-h-[6.4rem]">
            <span className="display rise text-3xl"><span>{show.topic}</span></span>
            <span className="fade-in mt-1.5 block text-lg leading-snug text-white/90">{show.story}</span>
          </span>
          <span className="mb-1 shrink-0 font-semibold text-[#ffd27a] underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">Learn this topic</span>
        </button>
        <div className="mt-1 flex gap-1.5" role="group" aria-label="Topics on show">
          {FEATURED.map((f, i) => (
            <button key={f.topic} type="button" aria-label={f.topic} aria-current={i === index} onClick={() => setIndex(i)} className="group flex h-11 flex-1 items-center">
              <span className="block h-1 w-full overflow-hidden rounded-full bg-white/35 transition-colors group-hover:bg-white/70">
                {i === index && <span className={`block h-full bg-marigold ${moves ? 'reel-fill' : ''}`} />}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
