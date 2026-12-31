import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { Backdrop } from '../types/samjo';

/* Real locations from Poly Haven (CC0): a photograph behind the people, and the light that was there. */

export interface Place {
  photo: THREE.Texture;
  /** The surrounding light, ready for materials to reflect. */
  light: THREE.Texture;
}

interface Sun {
  /** From the camera's point of view: right, up, towards the camera. */
  from: [number, number, number];
  colour: string;
  power: number;
  /** Strength of the light from all around. */
  around: number;
  /** Light on the edge of hair and shoulders, from the bright side of the photograph. */
  rim: [colour: string, power: number, x: number];
  /** Dims a photograph that would outshine the people. */
  photo?: number;
}

export const SUN: Record<Backdrop, Sun> = {
  home: { from: [-3.4, 3.2, 2], colour: '#fff1df', power: 2.2, around: 0.58, rim: ['#f4f8ff', 2.4, 0.6], photo: 0.78 },
  classroom: { from: [3, 3.6, 1.9], colour: '#fff6ea', power: 2.2, around: 0.63, rim: ['#dcecff', 1.4, -1.5] },
  kitchen: { from: [-3.4, 2.8, 2], colour: '#fff4e6', power: 2.3, around: 0.58, rim: ['#ffe6c4', 1.5, 1.2] },
  market: { from: [2.8, 3.8, 1.9], colour: '#fff7ee', power: 2.1, around: 0.63, rim: ['#eef5ff', 2.2, 0] },
  street: { from: [3.4, 3.2, 1.9], colour: '#fff2dd', power: 2.4, around: 0.58, rim: ['#fff0d2', 2.8, -1.2] },
  park: { from: [3.5, 3.2, 2.1], colour: '#fff3d8', power: 2.8, around: 0.53, rim: ['#d8e8ff', 1.5, -1.5] },
  office: { from: [-3.4, 2.7, 1.9], colour: '#f6faff', power: 2.3, around: 0.58, rim: ['#f0fff2', 1.9, 0.8] },
  station: { from: [3.4, 3, 2], colour: '#fff3df', power: 2.5, around: 0.58, rim: ['#e6efff', 1.8, -1.2] },
  cafe: { from: [-3, 3.4, 2], colour: '#ffeed9', power: 2.1, around: 0.62, rim: ['#cfe0ff', 1.8, 1.2] },
  hospital: { from: [3, 3.6, 2], colour: '#f7fbff', power: 2.2, around: 0.68, rim: ['#ffffff', 1.6, 0.8], photo: 1.35 },
  lab: { from: [3.2, 3.2, 2], colour: '#fff6e8', power: 2.2, around: 0.6, rim: ['#d9ffe9', 1.9, 1] },
  workshop: { from: [-3.2, 3, 2.2], colour: '#ffeccb', power: 2.3, around: 0.58, rim: ['#fff0c9', 1.6, -1] },
  shop: { from: [3.2, 3, 2], colour: '#ffe8c8', power: 2.2, around: 0.6, rim: ['#d5e9ff', 2.2, 1.3] },
  library: { from: [-3.2, 3.2, 2], colour: '#fff0dc', power: 2.2, around: 0.58, rim: ['#d8e6ff', 2, -0.4] },
  museum: { from: [-3, 3.4, 2.1], colour: '#ffe6c2', power: 2.2, around: 0.58, rim: ['#ffdca8', 1.8, -1.2] },
  airport: { from: [3, 3.6, 1.9], colour: '#fbfdff', power: 2, around: 0.66, rim: ['#eaf6ff', 2.8, 0] },
  stadium: { from: [3.4, 3.4, 2.1], colour: '#fff4dc', power: 2.6, around: 0.6, rim: ['#fff3cf', 2.2, -1.2] },
  beach: { from: [-3.4, 2.8, 2.1], colour: '#ffeccb', power: 2.9, around: 0.55, rim: ['#cfe6ff', 1.8, 1.4] },
  theatre: { from: [-2.8, 3.8, 2.2], colour: '#ffe9d0', power: 2.4, around: 0.52, rim: ['#ff9db0', 2.4, 1], photo: 0.82 },
  farm: { from: [3.4, 3.2, 2], colour: '#fff3d9', power: 2.7, around: 0.58, rim: ['#dcebff', 1.8, -1.4] },
  rooftop: { from: [-3.2, 2.8, 2.2], colour: '#ffdfc4', power: 1.9, around: 0.5, rim: ['#ff9a8a', 2.8, 1], photo: 0.95 },
};

/** The photographs cover 100 degrees, taken at eye height. */
export const PHOTO = { halfWidth: Math.tan(THREE.MathUtils.degToRad(50)), aspect: 2200 / 1070 };

/** Places belong to one renderer, because the light is prepared on its graphics card. */
export class Places {
  private kept = new Map<Backdrop, Promise<Place>>();
  private prepare: THREE.PMREMGenerator;

  constructor(renderer: THREE.WebGLRenderer) {
    this.prepare = new THREE.PMREMGenerator(renderer);
  }

  get(name: Backdrop): Promise<Place> {
    let place = this.kept.get(name);
    if (!place) {
      place = Promise.all([
        new THREE.TextureLoader().loadAsync(`/stage/places/${name}.webp`),
        new HDRLoader().loadAsync(`/stage/places/${name}.hdr`),
      ]).then(([photo, around]) => {
        photo.colorSpace = THREE.SRGBColorSpace;
        around.mapping = THREE.EquirectangularReflectionMapping;
        const light = this.prepare.fromEquirectangular(around).texture;
        around.dispose();
        return { photo, light };
      });
      this.kept.set(name, place);
      place.catch(() => this.kept.delete(name));
    }
    return place;
  }

  dispose() {
    this.kept.forEach((p) => void p.then(({ photo, light }) => {
      photo.dispose();
      light.dispose();
    }, () => undefined));
    this.prepare.dispose();
  }
}
