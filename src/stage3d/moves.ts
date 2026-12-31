import * as THREE from 'three';
import type { Action, PropName } from '../types/samjo';
import { box, clamp, group, lerp, paint, ring, smooth, tube } from './kit';
import { makeProp } from './props';

/** What happens to the object on the table. All sizes are in metres, measured from the table top. */
export interface Move {
  object: THREE.Group;
  /** Moves everything to time `t` and says where to look. */
  update(t: number): THREE.Vector3;
}

const COPIES: Record<Action, number> = { show: 1, give: 1, stack: 3, queue: 4, split: 3, combine: 3, loop: 1, block: 1, grow: 1, choose: 3 };
const LENGTH: Record<Action, number> = { show: 12, give: 7, stack: 8, queue: 3.2, split: 7, combine: 7, loop: 7, block: 4.6, grow: 7, choose: 6.5 };
/** The moment, in seconds, that shows each action best in a still picture. */
export const BEST_MOMENT: Record<Action, number> = { show: 0.6, give: 1.9, stack: 5.4, queue: 0.4, split: 4.2, combine: 0.4, loop: 0.9, block: 1.5, grow: 4.6, choose: 3.6 };

const steel = paint('#aeb4b9', { rough: 0.3, metal: 1 });

/** `reach` is how far to each side things may travel. */
export function makeMove(action: Action, prop: PropName, reach: number, turntable = true): Move {
  const object = group();
  const { height } = makeProp(prop);
  const items = Array.from({ length: COPIES[action] }, () => {
    const item = makeProp(prop).model;
    object.add(item);
    return item;
  });
  // Books are piled lying down, not standing.
  const lying = action === 'stack' && prop === 'book';
  if (lying) items.forEach((item) => {
    const book = item.children[0];
    book.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - 0.45);
    book.position.set(0, 0.031, 0);
  });
  const [a] = items;
  const focus = new THREE.Vector3();
  const length = LENGTH[action];
  const small = reach < 0.45 ? 0.78 : 1;

  const turns = action === 'show' && turntable;
  if (turns) object.add(tube(0.19, 0.195, 0.014, paint('#23272b', { rough: 0.5 }), [0, 0.007, 0]));
  const lifted = turns ? 0.014 : 0;
  if (action === 'loop') {
    const track = ring(1, 0.012, steel, [0, 0.002, 0], [Math.PI / 2, 0, 0]);
    track.scale.set(reach * 0.8, 0.17, 0.3);
    object.add(track);
  }
  if (action === 'block') {
    object.add(
      box(0.02, 0.3, 0.32, paint('#3a4046', { rough: 0.45, metal: 0.6 }), [0.13, 0.15, 0], undefined, 0.004),
      box(0.024, 0.045, 0.322, paint('#a32a22', { rough: 0.45 }), [0.13, 0.255, 0], undefined, 0.004),
      box(0.12, 0.014, 0.34, steel, [0.13, 0.007, 0], undefined, 0.004),
    );
  }

  return {
    object,
    update(t) {
      const p = (t % length) / length;
      switch (action) {
        case 'show':
          a.position.y = lifted;
          a.rotation.y = -0.25 + (turns ? Math.sin(t * 0.52) * 0.55 : 0);
          focus.set(0, height * 0.5, 0);
          break;
        case 'give': {
          // Slid across the table from one person to the other, then back
          const k = smooth(p, 0.12, 0.36) - smooth(p, 0.64, 0.88);
          a.position.set(lerp(-reach * 0.82, reach * 0.82, k), 0, 0);
          a.rotation.y = lerp(0.3, -0.3, k);
          a.scale.setScalar(small);
          focus.copy(a.position).setY(height * 0.5);
          break;
        }
        case 'stack': {
          const rise = lying ? 0.064 : height * (prop === 'plate' ? 0.32 : 1);
          let top = 0;
          items.forEach((item, i) => {
            const down = smooth(p, 0.04 + i * 0.2, 0.18 + i * 0.2);
            const gone = smooth(p, 0.94, 1);
            const s = 0.8 * Math.max(0.001, smooth(down, 0, 0.35) * (1 - gone));
            item.position.set(Math.sin(i * 2.4) * 0.008, rise * 0.8 * i + (1 - down) * 0.22, 0);
            item.rotation.y = Math.sin(i * 1.9) * 0.14;
            item.scale.setScalar(s);
            if (down > 0.2) top = item.position.y;
          });
          focus.set(0, top + height * 0.4, 0);
          break;
        }
        case 'queue': {
          const shift = smooth(p, 0.3, 0.85);
          const gap = (reach * 2) / 3.2;
          items.forEach((item, i) => {
            const x = -reach * 1.08 + (i + shift) * gap;
            const edge = smooth(x, -reach * 1.08, -reach * 0.8) * (1 - smooth(x, reach * 0.9, reach * 1.2));
            item.position.set(x, 0, 0);
            item.rotation.y = 0.2;
            item.scale.setScalar(Math.max(0.001, 0.72 * small * edge));
          });
          focus.set(reach * 0.6, height * 0.4, 0);
          break;
        }
        case 'split':
        case 'combine': {
          const out = action === 'split' ? smooth(p, 0.16, 0.42) - smooth(p, 0.86, 0.99) : 1 - smooth(p, 0.18, 0.46) + smooth(p, 0.86, 0.99);
          items.forEach((item, i) => {
            item.position.set((i - 1) * reach * 0.82 * out, 0, i === 1 ? 0.03 : 0);
            item.rotation.y = (1 - i) * 0.25 * out;
            // The outer two disappear inside the middle one, which is larger while it holds all three.
            const s = i === 1 ? lerp(1.12, 0.78, out) : 0.78 * smooth(out, 0.12, 0.45);
            item.scale.setScalar(Math.max(0.001, s * small));
          });
          focus.set(0, height * 0.5, 0);
          break;
        }
        case 'loop': {
          const angle = t * ((Math.PI * 2) / length);
          a.position.set(Math.sin(angle) * reach * 0.8, 0.004, Math.cos(angle) * 0.17);
          a.rotation.y = Math.sin(angle) * 0.35;
          a.scale.setScalar(0.72 * small);
          focus.copy(a.position).setY(height * 0.4);
          break;
        }
        case 'block': {
          const stop = 0.11 - 0.17 * 0.78 * small - 0.03;
          const go = clamp((p - 0.1) / 0.24, 0, 1);
          const back = smooth(p, 0.34, 0.5) * 0.35 + smooth(p, 0.72, 0.95) * 0.65;
          const x = lerp(lerp(-reach, stop, go * go), -reach, p < 0.34 ? 0 : back);
          a.position.set(x, 0, 0);
          a.rotation.y = 0.12;
          a.scale.setScalar(0.78 * small);
          focus.set(x, height * 0.4, 0);
          break;
        }
        case 'grow': {
          const s = lerp(0.42, 1.25, smooth(p, 0.1, 0.55) - smooth(p, 0.88, 1));
          a.scale.setScalar(s);
          a.rotation.y = -0.2 + Math.sin(t * 0.5) * 0.25;
          focus.set(0, height * s * 0.5, 0);
          break;
        }
        case 'choose': {
          const k = smooth(p, 0.16, 0.42) - smooth(p, 0.88, 1);
          items.forEach((item, i) => {
            const picked = i === 1;
            item.position.set((i - 1) * reach * 0.8, 0, picked ? k * 0.13 : -k * 0.04);
            item.rotation.y = picked ? -0.1 : (1 - i) * 0.2;
            item.scale.setScalar(small * (picked ? 0.76 + k * 0.2 : 0.76 - k * 0.1));
          });
          focus.set(0, height * 0.5, 0.05);
          break;
        }
      }
      object.traverse((o) => o.userData.tick?.(t));
      return focus;
    },
  };
}
