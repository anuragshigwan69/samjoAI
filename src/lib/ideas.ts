import type { StageScene } from '../stage3d/engine';
import type { Character } from '../types/samjo';

/** Topics to try, by the words a student may use for their field. */
const TOPICS: [match: RegExp, topics: string[]][] = [
  [/comput|software|information|data|\bit\b|\bai\b/i, ['Deadlock', 'Recursion', 'Hashing', 'Virtual memory']],
  [/mechan|auto|product/i, ['Entropy', 'Torque', 'Heat transfer', 'Fatigue failure']],
  [/civil|architect/i, ['Bending moment', 'Soil bearing capacity', 'Prestressed concrete', 'Water hammer']],
  [/electr|instrument/i, ['Transistor', 'Resonance', 'Phase difference', 'Op-amp']],
  [/commerce|account|econom|financ|business|manage/i, ['Opportunity cost', 'Inflation', 'Depreciation', 'Break-even point']],
  [/medic|nurs|pharma|bio|health/i, ['Immunity', 'Osmosis', 'Nerve impulse', 'Blood pressure']],
  [/law|legal/i, ['Consideration', 'Natural justice', 'Tort', 'Burden of proof']],
  [/art|histor|politic|psycho|social|human/i, ['Federalism', 'Cognitive bias', 'Renaissance', 'Social contract']],
];
const GENERAL = ['Gravity', 'Photosynthesis', 'Probability', 'Democracy'];

export const topicsFor = (field: string) => TOPICS.find(([match]) => match.test(field))?.[1] ?? GENERAL;

export interface Featured {
  topic: string;
  story: string;
  cast: Character[];
  scene: StageScene;
}

/** Shown on the home page: what a topic becomes once it is a story. */
export const FEATURED: Featured[] = [
  {
    topic: 'Stack', story: 'Clean cups pile up in a cafe. The last one placed is the first one used.',
    cast: [{ name: 'Lakshmi', look: 'woman' }, { name: 'Dev', look: 'boy' }],
    scene: { backdrop: 'cafe', action: 'stack', prop: 'cup', speaker: 0, moods: { left: 'happy', right: 'thinking' }, shot: 0 },
  },
  {
    topic: 'Photosynthesis', story: 'A seedling on a farm makes its own food out of light, air and water.',
    cast: [{ name: 'Mohan', look: 'elder' }, { name: 'Kaveri', look: 'girl' }],
    scene: { backdrop: 'farm', action: 'grow', prop: 'plant', speaker: 1, moods: { left: 'proud', right: 'surprised' }, shot: 1 },
  },
  {
    topic: 'Public key cryptography', story: 'Anyone in the library can snap the lock shut. Only one person can open it.',
    cast: [{ name: 'Zoya', look: 'girl' }, { name: 'Surya', look: 'boy' }],
    scene: { backdrop: 'library', action: 'give', prop: 'lock', speaker: 0, moods: { left: 'happy', right: 'thinking' }, shot: 2 },
  },
  {
    topic: 'Projectile motion', story: 'One throw at the stadium. Going up and coming down take the same time.',
    cast: [{ name: 'Joel', look: 'man' }, { name: 'Farah', look: 'girl' }],
    scene: { backdrop: 'stadium', action: 'give', prop: 'ball', speaker: 0, moods: { left: 'happy', right: 'happy' }, shot: 3 },
  },
  {
    topic: 'Offer and acceptance', story: 'A theatre ticket is held out and taken. A contract now exists.',
    cast: [{ name: 'Mitali', look: 'woman' }, { name: 'Imran', look: 'man' }],
    scene: { backdrop: 'theatre', action: 'give', prop: 'ticket', speaker: 0, moods: { left: 'happy', right: 'happy' }, shot: 0 },
  },
  {
    topic: 'Supply and demand', story: 'The market has a few apples and a long queue. Watch the price.',
    cast: [{ name: 'Tashi', look: 'elder' }, { name: 'Pooja', look: 'woman' }],
    scene: { backdrop: 'market', action: 'choose', prop: 'fruit', speaker: 0, moods: { left: 'happy', right: 'thinking' }, shot: 1 },
  },
  {
    topic: 'Tides', story: 'Twice a day the sea takes the beach and gives it back. The Moon decides.',
    cast: [{ name: 'Rehan', look: 'boy' }, { name: 'Nandini', look: 'girl' }],
    scene: { backdrop: 'beach', action: 'loop', prop: 'ball', speaker: 1, moods: { left: 'surprised', right: 'happy' }, shot: 2 },
  },
];
