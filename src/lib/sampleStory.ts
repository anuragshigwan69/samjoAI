import type { Lesson } from '../types/samjo';

/** Shown on the sign-in page so visitors see what a lesson feels like. Topic: Stack. */
export const SAMPLE_STORY: Pick<Lesson, 'characters' | 'scenes'> = {
  characters: [
    { name: 'Meera', look: 'girl' },
    { name: 'Kabir', look: 'boy' },
  ],
  scenes: [
    {
      backdrop: 'street', action: 'stack', prop: 'box', propLabel: 'Boxes to deliver', speaker: 0,
      moods: { left: 'happy', right: 'thinking' },
      narration: 'Meera loads boxes for the farm, each one on top of the last.',
      line: 'Every new box goes on top.',
      link: { story: 'Loading a box', concept: 'Push', why: '' },
    },
    {
      backdrop: 'farm', action: 'give', prop: 'box', propLabel: 'Top box', speaker: 1,
      moods: { left: 'happy', right: 'happy' },
      narration: 'At the farm, Kabir unloads. He has to take the top box, which was loaded last.',
      line: 'So the last one in is the first one out.',
      link: { story: 'Taking the top box', concept: 'Pop', why: '' },
    },
    {
      backdrop: 'classroom', action: 'show', prop: 'bulb', propLabel: 'That is a stack', speaker: 0,
      moods: { left: 'proud', right: 'surprised' },
      narration: 'This is a stack, the data structure behind every Undo button.',
      line: 'Last in, first out. That is the whole idea.',
      link: { story: 'The pile', concept: 'Stack', why: '' },
    },
  ],
};
