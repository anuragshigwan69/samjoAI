import type { Backdrop, Level } from '../types/samjo';

/** What a place is called on screen, and its deep shade of the SAMJO reds. White text is readable on all of them. */
export const PLACE: Record<Backdrop, { name: string; colour: string }> = {
  home: { name: 'At home', colour: '#6a2a1c' },
  classroom: { name: 'In the classroom', colour: '#5c0816' },
  kitchen: { name: 'In the kitchen', colour: '#7a2e14' },
  market: { name: 'At the market', colour: '#8e1022' },
  street: { name: 'On the street', colour: '#4a1c2c' },
  park: { name: 'In the park', colour: '#6b3012' },
  office: { name: 'At the office', colour: '#551a2e' },
  station: { name: 'At the station', colour: '#951f1c' },
  cafe: { name: 'At the cafe', colour: '#6a1738' },
  hospital: { name: 'At the hospital', colour: '#7b1c36' },
  lab: { name: 'In the lab', colour: '#4f1524' },
  workshop: { name: 'In the workshop', colour: '#6a3a0c' },
  shop: { name: 'In the shop', colour: '#8a3414' },
  library: { name: 'In the library', colour: '#5a1c44' },
  museum: { name: 'At the museum', colour: '#8a1f28' },
  airport: { name: 'At the airport', colour: '#62182c' },
  stadium: { name: 'At the stadium', colour: '#7d2a1a' },
  beach: { name: 'On the beach', colour: '#84203a' },
  theatre: { name: 'At the theatre', colour: '#8c1045' },
  farm: { name: 'On the farm', colour: '#5e3a10' },
  rooftop: { name: 'On the rooftop', colour: '#4c1638' },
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
