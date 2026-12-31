import * as THREE from 'three';
import type { Backdrop, PropName } from '../types/samjo';
import { box, group, paint, printed, tube } from './kit';
import { makeProp } from './props';

/* The furniture of each place, so a cafe, a lab and a farm do not share one table. Sizes in metres. */

export const TABLE = 0.92;
export const TABLE_Z = 0.16;

/** Fixed pseudo-random numbers, so everything looks the same on every visit. */
function dice(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}

const surfaces = new Map<string, THREE.MeshStandardMaterial>();
function surface(key: string, draw: (g: CanvasRenderingContext2D, random: () => number) => void, rough: number, across = 1) {
  let made = surfaces.get(key);
  if (!made) {
    const map = printed(1024, 256, (g) => draw(g, dice(7)));
    map.wrapS = THREE.RepeatWrapping;
    map.repeat.x = across;
    made = paint('#ffffff', { map, rough });
    made.envMapIntensity = 0.45; // seen this flat, a polished top would only mirror the windows
    surfaces.set(key, made);
  }
  return made;
}

const wood = (base: string, dark: string, light: string, across = 1, planks = 0) =>
  surface([base, across, planks].join(), (g, random) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 420; i++) {
      const y = random() * 256;
      g.strokeStyle = (random() > 0.45 ? dark : light) + Math.round(14 + random() * 32).toString(16).padStart(2, '0');
      g.lineWidth = 0.6 + random() * 2.2;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(340, y + random() * 9 - 4, 680, y + random() * 9 - 4, 1024, y + random() * 5 - 2);
      g.stroke();
    }
    g.fillStyle = '#1a100a';
    for (let i = 1; i < planks; i++) g.fillRect(0, (i * 256) / planks - 2, 1024, 4);
  }, 0.8, across);

const stone = (base: string, specks: string[], across = 1) =>
  surface([base, 'stone', across].join(), (g, random) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 5200; i++) {
      g.fillStyle = specks[Math.floor(random() * specks.length)] + Math.round(40 + random() * 120).toString(16).padStart(2, '0');
      const r = 0.6 + random() * 2;
      g.fillRect(random() * 1024, random() * 256, r * 1.6, r);
    }
  }, 0.6, across);

const plain = (colour: string, rough = 0.55) => {
  const made = paint(colour, { rough });
  made.envMapIntensity = 0.5;
  return made;
};

const walnut = (across = 1) => wood('#7d5636', '#301c0e', '#b08258', across);
const oak = (across = 1) => wood('#b38a5c', '#6b4622', '#dcb98a', across);
const steel = paint('#aab1b7', { rough: 0.35, metal: 1 });

type Material = THREE.Material;
/** A long counter with a closed front, as in a shop. */
const counter = (top: Material, front: Material) => group(
  box(6, 0.036, 0.66, top, [0, -0.018, 0], undefined, 0.006),
  box(5.9, 0.8, 0.03, front, [0, -0.44, 0.27], undefined, 0.004),
);
/** A table on four legs. The place shows underneath. */
const table = (top: Material, legs: Material, thick = 0.036) => group(
  box(2.1, thick, 0.68, top, [0, -thick / 2, 0], undefined, 0.006),
  box(1.9, 0.07, 0.03, legs, [0, -thick - 0.035, 0.26], undefined, 0.004),
  ...[-0.94, 0.94].flatMap((x) => [-0.26, 0.26].map((z) => box(0.05, 0.9, 0.05, legs, [x, -0.47, z], undefined, 0.006))),
);
/** An oval pedestal table. */
const round = (top: Material, leg: Material) => {
  const plate = group(tube(0.8, 0.8, 0.03, top, [0, -0.015, 0]), tube(0.79, 0.76, 0.02, leg, [0, -0.04, 0]));
  plate.scale.z = 0.46;
  return group(plate, tube(0.045, 0.05, 0.9, leg, [0, -0.48, 0]));
};
/** A solid block: a low wall, a plinth or a big crate. */
const block = (top: Material, side: Material, slats = 0) => group(
  box(1.9, 0.05, 0.7, top, [0, -0.025, 0], undefined, 0.01),
  box(1.82, 0.9, 0.6, slats ? plain('#2a1c12') : side, [0, -0.49, 0], undefined, 0.01),
  ...Array.from({ length: slats }, (_, i) => box(1.86, 0.13, 0.03, side, [0, -0.13 - i * 0.16, 0.305], undefined, 0.006)),
);

const PLANKS = () => wood('#a98258', '#4d2f16', '#d6b286', 1, 4);
const CONCRETE = () => stone('#a7a59f', ['#6f6d68', '#d8d5cd', '#8b8983']);

const SETS: Record<Backdrop, { make: () => THREE.Group; beside?: [PropName, PropName] }> = {
  home: { make: () => table(walnut(), walnut()), beside: ['plant', 'cup'] },
  classroom: { make: () => table(oak(), steel), beside: ['book', 'clock'] },
  kitchen: { make: () => counter(stone('#d9d4cb', ['#8a857c', '#f7f4ee', '#b7aa98'], 2.4), plain('#3d5a55')), beside: ['bottle', 'fruit'] },
  market: { make: () => block(PLANKS(), PLANKS(), 5), beside: ['fruit', 'bag'] },
  street: { make: () => block(stone('#c4a983', ['#8d7453', '#e6d2b0', '#a88d68']), plain('#7a3f2c')) },
  park: { make: () => table(PLANKS(), PLANKS(), 0.05), beside: ['bottle', 'ball'] },
  office: { make: () => table(plain('#2f5357'), steel, 0.03), beside: ['plant', 'cup'] },
  station: { make: () => counter(stone('#3a3d42', ['#14161a', '#7a7f86', '#565b62'], 2.4), plain('#23282e')), beside: ['bag', 'clock'] },
  cafe: { make: () => round(stone('#efece6', ['#b9b2a6', '#ffffff', '#d2ccc0']), plain('#1f2225', 0.4)) },
  hospital: { make: () => counter(plain('#f1f4f4', 0.4), plain('#5f9ea3')), beside: ['bottle', 'note'] },
  lab: { make: () => counter(plain('#24282a', 0.45), oak(2.4)), beside: ['battery', 'bulb'] },
  workshop: { make: () => table(PLANKS(), PLANKS(), 0.06), beside: ['gear', 'brick'] },
  shop: { make: () => counter(walnut(2.4), plain('#7d3a22')), beside: ['bag', 'plant'] },
  library: { make: () => table(wood('#5e2f1e', '#200c06', '#96583c'), wood('#5e2f1e', '#200c06', '#96583c')), beside: ['book', 'book'] },
  museum: { make: () => block(plain('#e9e4da'), plain('#7c1f1f')) },
  airport: { make: () => counter(plain('#cfd6da', 0.4), plain('#0f4c63')), beside: ['bag', 'phone'] },
  stadium: { make: () => table(plain('#f3f3ef'), steel, 0.04), beside: ['bottle', 'ball'] },
  beach: { make: () => round(wood('#c9a26c', '#7d5528', '#ecd1a2'), wood('#a97f4a', '#5e3c18', '#d9b780')) },
  theatre: { make: () => block(walnut(), plain('#1c1417')), beside: ['ticket', 'bulb'] },
  farm: { make: () => block(PLANKS(), PLANKS(), 5), beside: ['plant', 'fruit'] },
  rooftop: { make: () => block(CONCRETE(), plain('#4d4a52')) },
};

/** The table of a place. `beside` adds a few everyday things at its ends, never a second `except`. */
export function makeTable(place: Backdrop, beside: boolean, except: PropName): THREE.Group {
  const { make, beside: things } = SETS[place];
  const set = make();
  if (beside && things) {
    things.forEach((name, i) => {
      if (name === except) return;
      const thing = makeProp(name).model;
      thing.scale.setScalar(0.72);
      thing.position.set(i ? 0.86 : -0.86, 0, -0.1);
      thing.rotation.y = i ? -0.5 : 0.35;
      set.add(thing);
    });
  }
  set.position.set(0, TABLE, TABLE_Z);
  return set;
}
