import * as THREE from 'three';
import type { Backdrop, Character, PropName, Scene } from '../types/samjo';
import { clamp, discard, lerp, smooth } from './kit';
import { BEST_MOMENT, makeMove, type Move } from './moves';
import { Person } from './people';
import { PHOTO, Places, SUN } from './places';
import { makeTable, TABLE, TABLE_Z } from './table';

export type StageScene = Pick<Scene, 'backdrop' | 'action' | 'prop' | 'speaker' | 'moods'> & {
  line?: string;
  /** Which camera shot to use, any whole number. 0 shows the whole place. */
  shot?: number;
};

/* Everything is in metres, filmed like an interview: eye height, a longer lens, a softly blurred background. */
const EYE = 1.5;
const PEOPLE_Z = -0.42;
const WALL = 9;
/** The point the camera turns around. */
const PIVOT_Z = -0.2;
const LENS = Math.tan(THREE.MathUtils.degToRad(12));

/**
 * Camera shots, as in a film. `yaw` turns towards the speaker's face, `size` is how much is in the
 * picture, `side` moves towards the speaker, `pan` shows another part of the place.
 */
const SHOTS = [
  { yaw: 0, size: 1.12, side: 0, pan: 0 },
  { yaw: 0.3, size: 0.98, side: 0.06, pan: 0.16 },
  { yaw: -0.2, size: 1, side: 0.1, pan: -0.3 },
  { yaw: 0.14, size: 0.95, side: 0.16, pan: 0.34 },
];

/** One filmed scene on one canvas. */
export class Engine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1.6, 0.1, 40);
  private places: Places;
  private wall: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private sun = new THREE.DirectionalLight('#fff', 2);
  private rim = new THREE.DirectionalLight('#fff', 1);
  private people: Person[] = [];
  private move: Move | null = null;
  private table: THREE.Group | null = null;
  private shot = SHOTS[0];
  private side = 1;
  private current: StageScene | null = null;
  private place: Backdrop | null = null;
  private cast = '';
  private request = 0;
  private width = 0;
  private height = 0;
  private distance = 3;
  private reach = 0.5;
  private spread = 0.62;
  private time = 0;
  private sceneAt = 0;
  private aim = new THREE.Vector2();
  private view = new THREE.Vector2();
  private frame = 0;
  private last = 0;
  private slow = 0;
  private counted = 0;
  private gone = false;

  /**
   * `still` draws single pictures instead of moving ones.
   */
  constructor(private canvas: HTMLCanvasElement, private still = false) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.toneMapping = THREE.AgXToneMapping;
    r.toneMappingExposure = 1.18;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    this.places = new Places(r);

    this.wall = new THREE.Mesh(
      new THREE.PlaneGeometry(WALL * PHOTO.halfWidth * 2, (WALL * PHOTO.halfWidth * 2) / PHOTO.aspect),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
    );

    this.sun.castShadow = true;
    const s = this.sun.shadow;
    s.mapSize.set(2048, 2048);
    Object.assign(s.camera, { left: -1.5, right: 1.5, top: 1.3, bottom: -1, near: 0.5, far: 9 });
    s.radius = 4;
    s.bias = -0.0003;
    s.normalBias = 0.012;
    this.sun.target.position.set(0, 1.15, 0);
    this.rim.target.position.set(0, 1.4, PEOPLE_Z);
    this.scene.add(this.wall, this.sun, this.sun.target, this.rim, this.rim.target);
  }

  /** Fetches what a scene needs, so that showing it later does not make anyone wait. */
  async prepare(next: StageScene, characters: Character[]): Promise<void> {
    const [people] = await Promise.all([Person.cast(characters), this.places.get(next.backdrop)]);
    people.forEach((p) => p.dispose());
  }

  /** Resolves once the scene is on screen. Loading a new place or new people can take a moment. */
  async setScene(next: StageScene, characters: Character[]): Promise<void> {
    const request = ++this.request;
    const cast = characters.map((c) => c.look + c.name).join();
    const [place, people] = await Promise.all([
      this.places.get(next.backdrop),
      cast === this.cast ? this.people : Person.cast(characters),
    ]);
    if (this.gone || request !== this.request) {
      if (people !== this.people) people.forEach((p) => p.dispose());
      return;
    }

    if (next.backdrop !== this.place) {
      this.place = next.backdrop;
      const light = SUN[next.backdrop];
      this.wall.material.map = place.photo;
      this.wall.material.color.setScalar(light.photo ?? 1);
      this.wall.material.needsUpdate = true;
      this.scene.environment = place.light;
      this.scene.environmentIntensity = light.around;
      this.sun.color.set(light.colour);
      this.sun.intensity = light.power;
      this.sun.position.set(...light.from).add(this.sun.target.position);
      this.rim.color.set(light.rim[0]);
      this.rim.intensity = light.rim[1];
      this.rim.position.set(light.rim[2], 2.9, -3.4);
    }
    if (people !== this.people) {
      this.people.forEach((p) => p.dispose());
      this.people = people;
      this.cast = cast;
      if (people.length) this.scene.add(...people.map((p) => p.root));
    }
    this.current = next;
    this.sceneAt = this.time;
    this.people.forEach((p, i) => p.play(i ? next.moods.right : next.moods.left, i === next.speaker ? next.line : undefined, this.time));
    const { shot = 0, speaker } = next;
    this.shot = SHOTS[shot % SHOTS.length];
    this.side = speaker ? -1 : 1;
    this.frameShot();
    this.setTable();
    if (this.still) this.settle();
    else if (!this.frame) this.draw(0.016);
  }

  private setTable() {
    if (!this.current) return;
    const { action, prop, backdrop, shot = 0 } = this.current;
    for (const old of [this.move?.object, this.table]) if (old) discard(old);
    this.table = makeTable(backdrop, this.people.length > 0 && this.width / this.height > 1.7, prop);
    this.move = makeMove(action, prop, this.reach, shot % 2 === 0);
    this.move.object.position.set(0, TABLE, TABLE_Z);
    this.scene.add(this.table, this.move.object);
  }

  resize(width: number, height: number) {
    if (!width || !height || (width === this.width && height === this.height)) return;
    this.width = width;
    this.height = height;
    // Sharp on small stages, and never more pixels than an ordinary laptop can light.
    const affordable = Math.sqrt(1.9e6 / (width * height));
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.max(1, affordable)));
    this.renderer.setSize(width, height, false);
    const before = this.reach;
    this.frameShot();
    if (before !== this.reach) this.setTable();
    if (this.still) this.settle();
    else if (!this.frame) this.draw(0);
  }

  /** Works out where people stand and how far back the camera is for this screen. */
  private frameShot() {
    if (!this.width) return;
    const { width, height, people } = this;
    const aspect = width / height;
    const narrow = aspect < 1.2;
    this.spread = narrow ? 0.37 : 0.6;
    this.reach = !people.length ? 0.3 : narrow ? 0.34 : 0.5;
    // With people: from just above their heads to the table's dark front, where the page puts a label. Without: the object fills the picture.
    // Small screens have the name of the place above the heads.
    const top = !people.length ? 1.34 : narrow ? 2.06 : 1.92;
    const bottom = people.length ? 0.59 : 0.8;
    const { size, side, yaw } = this.shot;
    const shown = Math.max((top - bottom) * size, ((people.length ? this.spread + 0.33 + (aspect < 1.2 ? 0 : side) + Math.abs(yaw) * 0.25 : 0.42) * 2) / aspect);
    this.distance = shown / (2 * LENS) + (people.length ? PEOPLE_Z : TABLE_Z) - PIVOT_Z;
    // The camera stays level at eye height, as it was for the photograph; the picture is shifted, not tilted.
    const middle = top + (shown - (top - bottom)) * 0.35 - shown / 2;
    this.camera.aspect = aspect;
    this.camera.setViewOffset(width, height, 0, ((EYE - middle) / shown) * height, width, height);
    this.camera.updateProjectionMatrix();
    people.forEach((p, i) => {
      // In the closer shots whoever speaks stands a little nearer.
      const near = side && i === (this.current?.speaker ?? 0) ? 0.06 : 0;
      p.root.position.set(i ? this.spread : -this.spread, 0, PEOPLE_Z + near);
      p.root.rotation.y = i ? -0.5 : 0.5;
    });
  }

  look(x: number, y: number) {
    this.aim.set(x, y);
  }

  start() {
    if (this.frame || this.still) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const ms = now - this.last;
      this.last = now;
      this.keepSmooth(ms);
      this.draw(Math.min(ms / 1000, 0.05));
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Runs the scene forward unseen, then draws the finished pose. For stills and reduced motion. */
  settle() {
    if (!this.current || !this.width) return;
    this.sceneAt = this.time;
    const steps = Math.round((BEST_MOMENT[this.current.action] + 0.3) * 30);
    for (let i = 0; i < steps; i++) this.step(1 / 30);
    this.renderer.render(this.scene, this.camera);
  }

  get info() {
    const { render, memory } = this.renderer.info;
    return { calls: render.calls, triangles: render.triangles, ...memory };
  }

  dispose() {
    this.gone = true;
    this.stop();
    this.people.forEach((p) => p.dispose());
    if (this.move) discard(this.move.object);
    this.scene.traverse((o) => o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh) && o.geometry.dispose());
    this.places.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** On slower devices, trades sharpness and then shadows for smooth movement. */
  private keepSmooth(ms: number) {
    if (ms > 200) return; // the tab was in the background
    this.counted++;
    if (ms > 27) this.slow++;
    if (this.counted < 90) return;
    if (this.slow > 45) {
      const ratio = this.renderer.getPixelRatio();
      if (ratio > 1) this.renderer.setPixelRatio(Math.max(1, ratio - 0.25));
      else this.sun.castShadow = false;
    }
    this.counted = this.slow = 0;
  }

  private draw(dt: number) {
    if (!this.current || !this.width) return;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private step(dt: number) {
    this.time += dt;
    const t = this.time;
    const scene = t - this.sceneAt;

    if (this.move) {
      const enter = smooth(scene, 0, 0.45);
      this.move.object.scale.setScalar(lerp(0.86, 1, enter));
      const thing = this.move.update(Math.max(0, scene - 0.3)).clone().add(this.move.object.position);
      const { speaker } = this.current!;
      this.people.forEach((p, i) => {
        const other = this.people[1 - i];
        // Speakers look at their partner and glance at the object; listeners do the same in their own rhythm.
        const glance = Math.sin(t * 0.55 + (i === speaker ? 0 : 2.2)) > (i === speaker ? 0.35 : -0.1);
        const focus = other && !glance ? other.head(new THREE.Vector3()) : thing;
        p.update(t, dt, focus);
      });
    }

    // A steady camera with a slow push in, and a little parallax from the pointer
    this.view.lerp(this.aim, 1 - Math.exp(-dt * 2.5));
    const push = 1 + 0.035 * Math.exp(-scene * 0.45);
    const narrow = this.width / this.height < 1.2;
    const { yaw, side, pan } = this.shot;
    const turn = (yaw * this.side + Math.sin(t * 0.13) * 0.03) * (narrow ? 0.6 : 1);
    const across = Math.sin(t * 0.19) * 0.012 + this.view.x * 0.07 - (narrow ? 0 : side * this.side);
    const back = clamp(this.distance * push, 0.8, 14);
    const { position, rotation } = this.camera;
    rotation.y = turn;
    position.set(
      Math.sin(turn) * back + Math.cos(turn) * across,
      EYE - this.view.y * 0.03 + Math.sin(t * 0.27) * 0.005,
      PIVOT_Z + Math.cos(turn) * back - Math.sin(turn) * across,
    );
    // The photograph stays around the camera and never shows its edge.
    const room = Math.max(0, THREE.MathUtils.degToRad(48) - Math.atan(LENS * this.camera.aspect));
    const facing = turn - clamp(turn + pan * this.side, -room, room);
    this.wall.rotation.y = facing;
    this.wall.position.set(position.x - Math.sin(facing) * WALL, EYE, position.z - Math.cos(facing) * WALL);
  }
}

/* ---------- Still pictures of a scene, all taken by one shared hidden stage ---------- */

let photographer: Engine | null = null;
let photoCanvas: HTMLCanvasElement | null = null;
const photos = new Map<string, Promise<string>>();
let line: Promise<unknown> = Promise.resolve();

export function photograph(scene: StageScene, cast: Character[], width: number, height: number): Promise<string> {
  const key = JSON.stringify([scene, cast, width, height]);
  let photo = photos.get(key);
  if (!photo) {
    photo = line.then(async () => {
      // Give the page a breath between pictures.
      await new Promise((r) => setTimeout(r, 30));
      if (!photographer) {
        photoCanvas = document.createElement('canvas');
        photographer = new Engine(photoCanvas, true);
      }
      photographer.resize(width, height);
      await photographer.setScene(scene, cast);
      const blob = await new Promise<Blob | null>((done) => photoCanvas!.toBlob(done, 'image/webp', 0.88));
      if (!blob) throw new Error('Could not take the picture');
      return URL.createObjectURL(blob);
    });
    line = photo.catch(() => undefined);
    photos.set(key, photo);
    photo.catch(() => photos.delete(key));
  }
  return photo;
}
