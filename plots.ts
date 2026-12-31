import type { Backdrop, Look } from './src/types/samjo.ts';

/*
 * Starting points for stories. Every lesson is offered a few that this student has not had lately,
 * so that two lessons do not turn into the same story.
 */

interface Plot {
  place: Backdrop;
  /** Who meets, left and right. */
  cast: [Look, Look];
  idea: string;
}

export const PLOTS: Plot[] = [
  { place: 'cafe', cast: ['woman', 'boy'], idea: 'a cafe owner and a new helper handle a sudden rush of orders' },
  { place: 'cafe', cast: ['girl', 'girl'], idea: 'two friends plan a surprise party and must not let the secret out' },
  { place: 'hospital', cast: ['woman', 'elder'], idea: 'a nurse helps an elderly patient sort out a mix-up with medicines' },
  { place: 'hospital', cast: ['man', 'girl'], idea: 'visitors wait for news while the staff decide who is seen first' },
  { place: 'lab', cast: ['girl', 'man'], idea: 'something in the lab stops working an hour before the demonstration' },
  { place: 'lab', cast: ['boy', 'woman'], idea: 'an experiment gives a different result each time and they find out why' },
  { place: 'workshop', cast: ['elder', 'boy'], idea: 'an old carpenter teaches an apprentice to repair a family heirloom' },
  { place: 'workshop', cast: ['woman', 'man'], idea: 'a mechanic has to finish a delivery with one part missing' },
  { place: 'shop', cast: ['woman', 'elder'], idea: 'a shopkeeper and a loyal customer settle a disagreement over a bill' },
  { place: 'shop', cast: ['girl', 'man'], idea: 'an owner prepares the shop for the biggest sale of the year' },
  { place: 'library', cast: ['girl', 'woman'], idea: 'a student hunts for one lost book on the last day before an exam' },
  { place: 'library', cast: ['elder', 'boy'], idea: 'a librarian replaces a confusing old arrangement with a better one' },
  { place: 'museum', cast: ['man', 'girl'], idea: 'a guard and a guide notice that an exhibit has been swapped' },
  { place: 'museum', cast: ['woman', 'boy'], idea: 'a team sets up an exhibition where every piece must be in the right spot' },
  { place: 'airport', cast: ['woman', 'man'], idea: 'two travellers discover at the counter that their bags were exchanged' },
  { place: 'airport', cast: ['elder', 'girl'], idea: 'a first-time flyer gets through each stage before the gate closes' },
  { place: 'stadium', cast: ['man', 'girl'], idea: 'a coach changes the plan at half-time to save a match' },
  { place: 'stadium', cast: ['boy', 'boy'], idea: 'two rival players train for the same place in the team' },
  { place: 'beach', cast: ['boy', 'girl'], idea: 'volunteers clean a beach and race the rising tide' },
  { place: 'beach', cast: ['elder', 'woman'], idea: 'a fishing family decides what to do as the weather turns' },
  { place: 'theatre', cast: ['woman', 'boy'], idea: 'a director loses the lead actor minutes before the curtain rises' },
  { place: 'theatre', cast: ['man', 'girl'], idea: 'the backstage crew must move everything in the dark, in the right order' },
  { place: 'farm', cast: ['elder', 'girl'], idea: 'a farmer and a grandchild try to save a crop through a dry week' },
  { place: 'farm', cast: ['woman', 'man'], idea: 'neighbours share one water pump and need a fair way to do it' },
  { place: 'rooftop', cast: ['girl', 'boy'], idea: 'neighbours arrange a rooftop film night when the power fails' },
  { place: 'market', cast: ['elder', 'woman'], idea: 'two stall owners compete for the same customers on a festival morning' },
  { place: 'station', cast: ['man', 'elder'], idea: 'a passenger leaves something valuable on the train and it must be traced' },
  { place: 'street', cast: ['woman', 'boy'], idea: 'a delivery rider has to reach three addresses with one road closed' },
  { place: 'park', cast: ['girl', 'elder'], idea: 'morning walkers solve why the old fountain keeps stopping' },
  { place: 'kitchen', cast: ['man', 'woman'], idea: 'two cooks prepare a wedding meal with half the time they expected' },
  { place: 'office', cast: ['woman', 'man'], idea: 'a small team finds a costly mistake before the client arrives' },
  { place: 'classroom', cast: ['boy', 'girl'], idea: 'students run a school election and the count does not add up' },
];

const WOMEN = ['Ishita', 'Farah', 'Lakshmi', 'Gurleen', 'Ananya', 'Zoya', 'Kaveri', 'Tenzin', 'Mitali', 'Revathi', 'Nandini', 'Sana', 'Jhanvi', 'Pooja', 'Maria', 'Devika', 'Trisha', 'Swara'];
const MEN = ['Kabir', 'Imran', 'Harpreet', 'Surya', 'Joel', 'Nikhil', 'Ashwin', 'Tashi', 'Dev', 'Farhan', 'Manoj', 'Vivek', 'Arnab', 'Yash', 'Karthik', 'Omkar', 'Rehan', 'Samar'];

export function shuffled<T>(items: readonly T[]): T[] {
  const deck = [...items];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export interface Told {
  places: string[];
  names: string[];
  story: string;
}

/** The part of the request that keeps stories different. `told` is what this student saw lately, newest first. */
export function varietyBrief(told: Told[]): string {
  const usedPlaces = new Set(told.slice(0, 4).flatMap((t) => t.places));
  const usedNames = new Set(told.flatMap((t) => t.names));
  const deck = shuffled(PLOTS);
  // Three different places, preferring ones that were not used lately.
  const offered: Plot[] = [];
  for (const plot of [...deck.filter((p) => !usedPlaces.has(p.place)), ...deck]) {
    if (offered.length < 3 && !offered.some((o) => o.place === plot.place)) offered.push(plot);
  }
  const women = shuffled(WOMEN.filter((n) => !usedNames.has(n)));
  const men = shuffled(MEN.filter((n) => !usedNames.has(n)));
  return [
    'STORY FOR THIS LESSON. Use the ONE of these situations that can mirror the topic most exactly, and shape its details to fit:',
    ...offered.map((p, i) => `${i + 1}. Opens at the ${p.place}. Left: ${p.cast[0]}, right: ${p.cast[1]}. ${p.idea}.`),
    `Names to pick from. Women: ${women.slice(0, 4).join(', ')}. Men: ${men.slice(0, 4).join(', ')}.`,
    ...(told.length
      ? [
          'This student has already had the stories below. Yours must have a different situation, different main object, different names and a different opening place:',
          ...told.map((t) => `- ${JSON.stringify(t.story)}`),
        ]
      : []),
  ].join('\n');
}
