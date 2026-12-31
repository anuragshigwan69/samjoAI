import type { Backdrop, Level } from '../types/samjo';

/** What a place is called on screen, and the deep colour that goes with its photograph. White text is readable on all of them. */
export const PLACE: Record<Backdrop, { name: string; colour: string }> = {
  home: { name: 'At home', colour: '#6a3520' },
  classroom: { name: 'In the classroom', colour: '#143f7a' },
  kitchen: { name: 'In the kitchen', colour: '#7a3512' },
  market: { name: 'At the market', colour: '#86222f' },
  street: { name: 'On the street', colour: '#33476a' },
  park: { name: 'In the park', colour: '#2a5a2d' },
  office: { name: 'At the office', colour: '#1c5148' },
  station: { name: 'At the station', colour: '#951f1c' },
  cafe: { name: 'At the cafe', colour: '#43407c' },
  hospital: { name: 'At the hospital', colour: '#0f5f69' },
  lab: { name: 'In the lab', colour: '#14583f' },
  workshop: { name: 'In the workshop', colour: '#6a4a0c' },
  shop: { name: 'In the shop', colour: '#8a3f14' },
  library: { name: 'In the library', colour: '#5a2f63' },
  museum: { name: 'At the museum', colour: '#8a1f28' },
  airport: { name: 'At the airport', colour: '#0f5273' },
  stadium: { name: 'At the stadium', colour: '#1d6128' },
  beach: { name: 'On the beach', colour: '#0c558f' },
  theatre: { name: 'At the theatre', colour: '#8c1045' },
  farm: { name: 'On the farm', colour: '#555a10' },
  rooftop: { name: 'On the rooftop', colour: '#57297a' },
};

/** Every level keeps its colour through the whole app. */
export const LEVEL_COLOUR: Record<Level, string> = {
  beginner: 'bg-marigold text-ink',
  intermediate: 'bg-accent text-white',
  expert: 'bg-plum text-white',
};

/** A steady number for a piece of text, to vary pictures without them changing between visits. */
export const numberOf = (text: string) => [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Camera shots: the first scene shows the whole place, the rest take turns. */
export const shotFor = (index: number, seed: number) => (index === 0 ? 0 : 1 + ((seed + index) % 3));
