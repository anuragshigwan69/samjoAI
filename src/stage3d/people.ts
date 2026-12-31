import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Character, Look, Mood } from '../types/samjo';

/* Realistic adults from Microsoft Rocketbox (MIT), moved by motion-captured clips. */

const { clamp, lerp, damp, smoothstep } = THREE.MathUtils;

/** Everybody who can play each look. */
const CAST: Record<Look, string[]> = {
  girl: ['ananya', 'riya', 'kavita'],
  boy: ['arjun', 'kabir', 'vikram'],
  woman: ['meera', 'kavita', 'ananya'],
  man: ['vikram', 'arjun', 'kabir'],
  elder: ['mohan'],
};
const WOMEN = ['ananya', 'riya', 'meera', 'kavita'];

/* ---------- Files ---------- */

const once = <T>(load: (name: string) => Promise<T>) => {
  const kept = new Map<string, Promise<T>>();
  return (name: string) => {
    let file = kept.get(name);
    if (!file) {
      file = load(name);
      kept.set(name, file);
      file.catch(() => kept.delete(name)); // so that a lost connection can be retried
    }
    return file;
  };
};

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** Skin has a light sheen, hair must not shine like plastic. The photographs tell them apart: hair is dark. */
function dullHair(paint: THREE.MeshStandardMaterial) {
  paint.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <lights_physical_fragment>',
      `float hair = 1.0 - smoothstep(0.012, 0.09, luminance(diffuseColor.rgb));
      roughnessFactor = mix(roughnessFactor, 0.95, hair);
      #include <lights_physical_fragment>
      material.specularColor *= 1.0 - 0.75 * hair;
      material.specularColorBlended *= 1.0 - 0.75 * hair;`,
    );
  };
}

const loadBody = once(async (name) => {
  const { scene } = await loader.loadAsync(`/stage/people/${name}.glb`);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false; // the clips move people outside their resting bounds
    const paint = o.material as THREE.MeshStandardMaterial;
    if (paint.name !== 'body') dullHair(paint);
    for (const map of [paint.map, paint.normalMap]) if (map) map.anisotropy = 4;
    if (paint.alphaTest) paint.alphaToCoverage = true; // softer strands of hair
  });
  return scene;
});

interface Clip {
  duration: number;
  /** Bone name to [start, frames] in `data`. One frame means the bone holds still. */
  bones: Record<string, [number, number]>;
  data: Int16Array;
}

const loadMotion = once(async (kind) => {
  const res = await fetch(`/stage/people/motion-${kind}.bin`);
  if (!res.ok) throw new Error(`Motion file missing (${res.status})`);
  const file = await res.arrayBuffer();
  const size = new DataView(file).getUint32(0, true);
  const clips: Record<string, Clip> = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size)));
  const data = new Int16Array(file, 4 + size);
  for (const clip of Object.values(clips)) clip.data = data;
  return clips;
});

function read(clip: Clip, bone: string, time: number, out: THREE.Quaternion): boolean {
  const track = clip.bones[bone];
  if (!track) return false;
  const [start, frames] = track;
  const { data } = clip;
  const at = Math.min(time / clip.duration, 0.9999) * frames;
  const a = start + Math.floor(at) * 4;
  const b = start + Math.min(Math.floor(at) + 1, frames - 1) * 4;
  const k = at % 1;
  const sign = data[a] * data[b] + data[a + 1] * data[b + 1] + data[a + 2] * data[b + 2] + data[a + 3] * data[b + 3] < 0 ? -1 : 1;
  out.set(
    lerp(data[a], data[b] * sign, k), lerp(data[a + 1], data[b + 1] * sign, k),
    lerp(data[a + 2], data[b + 2] * sign, k), lerp(data[a + 3], data[b + 3] * sign, k),
  ).normalize();
  return true;
}

/* ---------- Expressions ---------- */

type Face = Partial<Record<'aa' | 'e' | 'o' | 'u' | 'm' | 'f' | 'blink' | 'smile' | 'frown' | 'browUp' | 'browDown' | 'wide' | 'squint', number>>;

const MOOD: Record<Mood, { face: Face; talk: string; listen: string }> = {
  happy: { face: { smile: 1.3, squint: 0.15, browUp: 0.35, browDown: -0.5 }, talk: 'talk_relaxed_01', listen: 'listen_neutral_01' },
  confused: { face: { browDown: 0.7, browUp: 0.35, frown: 0.45 }, talk: 'talk_neutral_01', listen: 'thoughtful_01' },
  surprised: { face: { browUp: 1.1, browDown: -0.5, wide: 0.6, aa: 0.12 }, talk: 'talk_excited_01', listen: 'idle_neutral_01' },
  thinking: { face: { browDown: 0.25, squint: 0.2 }, talk: 'talk_neutral_01', listen: 'thoughtful_01' },
  proud: { face: { smile: 1.6, browUp: 0.45, browDown: -0.4 }, talk: 'talk_excited_01', listen: 'listen_neutral_01' },
};

/** Rough mouth shapes for the letters of a line. Other scripts and consonants get a soft in-between shape. */
function mouthFor(letter: string): Face {
  if (/[aअआாা]/i.test(letter)) return { aa: 0.6 };
  if (/[eiyइईए]/i.test(letter)) return { e: 0.55 };
  if (/[oओ]/i.test(letter)) return { o: 0.6 };
  if (/[uwउऊ]/i.test(letter)) return { u: 0.55 };
  if (/[mbpमबप]/i.test(letter)) return { m: 0.7 };
  if (/[fvफव]/i.test(letter)) return { f: 0.5 };
  if (/[\s.,!?।]/.test(letter)) return {};
  return { aa: 0.18, e: 0.15 };
}
const LETTERS_A_SECOND = 14;

const UP = new THREE.Vector3(0, 1, 0);
const q = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const v = new THREE.Vector3();
const v2 = new THREE.Vector3();

export class Person {
  readonly root = new THREE.Group();
  private bones = new Map<string, THREE.Object3D>();
  private rest = new Map<string, THREE.Quaternion>();
  private meshes: THREE.Mesh[] = [];
  private now: { clip: Clip; at: number };
  private before: { clip: Clip; at: number } | null = null;
  private fade = 1;
  private mood: Mood = 'happy';
  private line = '';
  private saying = { from: 0, to: 0 };
  private face: Required<Face>;
  private nextBlink = 1 + Math.random() * 3;
  private gaze = new THREE.Vector3(0, 1.4, 2);
  private seen = false;

  private constructor(body: THREE.Object3D, private clips: Record<string, Clip>, private seed: number) {
    this.root.add(body);
    body.traverse((o) => {
      if (o instanceof THREE.Bone || o.name.startsWith('Bip01')) {
        this.bones.set(o.name, o);
        this.rest.set(o.name, o.quaternion.clone());
      }
      if (o instanceof THREE.Mesh) this.meshes.push(o);
    });
    this.now = { clip: clips.idle_neutral_01, at: seed * 3.1 };
    this.face = { aa: 0, e: 0, o: 0, u: 0, m: 0, f: 0, blink: 0, smile: 0, frown: 0, browUp: 0, browDown: 0, wide: 0, squint: 0 };
  }

  /** Brings the people of a story on stage, never the same person twice. */
  static async cast(characters: Character[]): Promise<Person[]> {
    const used = new Set<string>();
    const names = characters.slice(0, 2).map(({ look, name: called }) => {
      // The name decides, so a new story brings new faces while a character keeps theirs.
      const start = [...called].reduce((sum, c) => sum + c.charCodeAt(0), 0);
      const able = CAST[look];
      const name = able.map((_, i) => able[(start + i) % able.length]).find((n) => !used.has(n)) ?? 'vikram';
      used.add(name);
      return name;
    });
    return Promise.all(names.map(async (name, i) => {
      const [body, clips] = await Promise.all([loadBody(name), loadMotion(WOMEN.includes(name) ? 'f' : 'm')]);
      return new Person(clone(body), clips, i + 0.4);
    }));
  }

  /** `line` is what this person says now; everyone else listens. */
  play(mood: Mood, line: string | undefined, time: number) {
    this.mood = mood;
    this.line = line ?? '';
    const from = time + 0.7;
    this.saying = { from, to: line ? from + line.length / LETTERS_A_SECOND : 0 };
    this.move(line ? MOOD[mood].talk : MOOD[mood].listen);
  }

  private move(name: string) {
    const clip = this.clips[name] ?? this.clips.idle_neutral_01;
    if (this.now.clip === clip) return;
    this.before = this.now;
    this.now = { clip, at: 0.2 + this.seed * 0.5 };
    this.fade = 0;
  }

  update(time: number, dt: number, focus: THREE.Vector3) {
    // Body: blend from the previous clip into the current one
    this.now.at += dt;
    if (this.before) this.before.at += dt;
    this.fade = Math.min(1, this.fade + dt / 0.9);
    if (this.fade === 1) this.before = null;
    if (!this.before && this.now.at > this.now.clip.duration - 1) {
      this.before = { ...this.now };
      this.now = { clip: this.now.clip, at: 0 };
      this.fade = 0;
    }
    const k = smoothstep(this.fade, 0, 1);
    for (const [name, bone] of this.bones) {
      const rest = this.rest.get(name)!;
      if (!read(this.now.clip, name, this.now.at, q)) q.copy(rest);
      if (this.before) {
        if (!read(this.before.clip, name, this.before.at, q2)) q2.copy(rest);
        q.copy(q2.slerp(q, k));
      }
      bone.quaternion.copy(q);
    }
    const talking = time > this.saying.from && time < this.saying.to;
    if (this.saying.to && time > this.saying.to + 0.4) {
      this.saying.to = 0;
      this.move('idle_neutral_01');
    }

    // Eyes lead, the head follows
    if (!this.seen) this.gaze.copy(focus);
    this.seen = true;
    this.gaze.lerp(focus, 1 - Math.exp(-dt * 5));
    this.root.updateMatrixWorld(true);
    this.turn('Bip01_Neck', 0.25, 0.35);
    this.turn('Bip01_Head', 0.55, 0.5);
    this.turn('Bip01_LEye', 0.9, 0.4);
    this.turn('Bip01_REye', 0.9, 0.4);

    // Face
    const target: Face = { ...MOOD[this.mood].face };
    if (talking) {
      const letter = this.line[Math.floor((time - this.saying.from) * LETTERS_A_SECOND)] ?? ' ';
      for (const [shape, amount] of Object.entries(mouthFor(letter)) as [keyof Face, number][]) target[shape] = Math.max(target[shape] ?? 0, amount);
      target.smile = (target.smile ?? 0) * 0.6;
      target.browUp = (target.browUp ?? 0) + Math.max(0, Math.sin(time * 1.9 + this.seed)) * 0.18;
    }
    this.nextBlink -= dt;
    if (this.nextBlink < -0.16) this.nextBlink = 1.8 + Math.random() * 3.6;
    for (const shape of Object.keys(this.face) as (keyof Face)[]) {
      const speed = shape.length < 3 ? 22 : 6;
      this.face[shape] = damp(this.face[shape], target[shape] ?? 0, speed, dt);
    }
    this.face.blink = this.nextBlink < 0 ? Math.sin((clamp(-this.nextBlink, 0, 0.16) / 0.16) * Math.PI) : 0;
    for (const mesh of this.meshes) {
      const { morphTargetDictionary: names, morphTargetInfluences: amounts } = mesh;
      if (names && amounts) for (const shape of Object.keys(this.face) as (keyof Face)[]) amounts[names[shape]] = this.face[shape];
    }
  }

  /** Turns a bone part of the way towards what this person is looking at. */
  private turn(name: string, share: number, limit: number) {
    const bone = this.bones.get(name);
    if (!bone?.parent) return;
    const from = this.forward(bone, v);
    const to = v2.copy(this.gaze).sub(bone.getWorldPosition(new THREE.Vector3())).normalize();
    const yaw = clamp(wrap(Math.atan2(to.x, to.z) - Math.atan2(from.x, from.z)) * share, -limit, limit);
    const pitch = clamp((Math.asin(clamp(from.y, -1, 1)) - Math.asin(clamp(to.y, -1, 1))) * share, -limit * 0.7, limit * 0.7);
    const side = new THREE.Vector3().crossVectors(UP, from).normalize();
    const world = bone.getWorldQuaternion(q);
    world.premultiply(q2.setFromAxisAngle(side, pitch)).premultiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
    bone.quaternion.copy(bone.parent.getWorldQuaternion(q2).invert().multiply(world));
    bone.updateMatrixWorld(true);
  }

  private facing = new Map<string, THREE.Vector3>();
  /** Which way a bone points, worked out once from the resting pose, where everybody faces +z. */
  private forward(bone: THREE.Object3D, out: THREE.Vector3) {
    let local = this.facing.get(bone.name);
    if (!local) {
      const rest = new THREE.Quaternion();
      for (let o: THREE.Object3D | null = bone; o && o !== this.root; o = o.parent) rest.premultiply(this.rest.get(o.name) ?? o.quaternion);
      local = new THREE.Vector3(0, 0, 1).applyQuaternion(rest.invert());
      this.facing.set(bone.name, local);
    }
    return out.copy(local).applyQuaternion(bone.getWorldQuaternion(q)).normalize();
  }

  /** Where the face is, in the world. */
  head(out: THREE.Vector3) {
    return this.bones.get('Bip01_Head')?.getWorldPosition(out).add(v.set(0, 0.08, 0)) ?? out.set(0, 1.6, 0);
  }

  dispose() {
    // Bodies are shared and stay ready for the next scene; only this person's skeleton goes.
    this.root.removeFromParent();
    this.root.traverse((o) => o instanceof THREE.SkinnedMesh && o.skeleton.dispose());
  }
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
