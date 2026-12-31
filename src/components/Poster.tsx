import type { ReactNode } from 'react';
import type { Featured } from '../lib/ideas';
import { LEVEL_COLOUR, numberOf, PLACE } from '../lib/look';
import type { StageScene } from '../stage3d/engine';
import { LEVELS, TEST_MARKS, type Character, type SavedLesson } from '../types/samjo';
import { StagePhoto } from './stage/Stage3D';

const BOX = 'group flex h-full w-full flex-col overflow-hidden rounded-xl text-left text-white transition-transform duration-200 hover:-translate-y-1';

/** A small film poster: the people of a story in their place, in the colour of that place. */
function Inside({ scene, shot, cast, title, text, badge }: {
  scene: Pick<StageScene, 'backdrop' | 'action' | 'prop' | 'speaker' | 'moods'>;
  shot: number;
  cast: Character[];
  title: string;
  text: string;
  badge?: ReactNode;
}) {
  return (
    <>
      <span className="relative block aspect-[16/10] w-full overflow-hidden">
        <StagePhoto scene={scene} shot={shot} cast={cast} />
        {badge}
      </span>
      <span className="flex flex-1 flex-col px-5 pb-5 pt-4">
        <span className="display line-clamp-2 text-2xl">{title}</span>
        <span className="mt-1.5 leading-snug text-white/90">{text}</span>
      </span>
    </>
  );
}

export function LessonPoster({ saved }: { saved: SavedLesson }) {
  const { lesson } = saved;
  const seed = numberOf(saved.id);
  // Lessons often open at home, so another place tells them apart better.
  const away = lesson.scenes.filter((s) => s.backdrop !== 'home');
  const scenes = away.length ? away : lesson.scenes;
  const scene = scenes[seed % scenes.length];
  const best = Math.max(...saved.tests.map((t) => t.score));
  return (
    <a href={`#/lesson/${saved.id}`} className={BOX} style={{ background: PLACE[scene.backdrop].colour }}>
      <Inside
        scene={scene}
        shot={seed % 4}
        cast={lesson.characters}
        title={lesson.title}
        text={scene.link.story || PLACE[scene.backdrop].name}
        badge={
          <span className="absolute inset-x-3 bottom-3 flex justify-between gap-2 text-[0.94rem] font-semibold leading-none">
            <span className={`rounded-md px-2.5 py-1 ${LEVEL_COLOUR[saved.level]}`}>{LEVELS.find((l) => l.id === saved.level)?.label}</span>
            {saved.tests.length > 0 && <span className="rounded-md bg-white px-2.5 py-1 text-ink">Test {best}/{TEST_MARKS}</span>}
          </span>
        }
      />
    </a>
  );
}

export function TopicPoster({ idea, onChoose }: { idea: Featured; onChoose: () => void }) {
  return (
    <button type="button" className={BOX} style={{ background: PLACE[idea.scene.backdrop].colour }} onClick={onChoose}>
      <Inside scene={idea.scene} shot={idea.scene.shot ?? 0} cast={idea.cast} title={idea.topic} text={idea.story} />
    </button>
  );
}
