import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Small modelling kit that every object on the table is made of. Sizes are in units of about 30 cm. */

export type V3 = [number, number, number];
type Finish = { rough?: number; glow?: number; metal?: number; opacity?: number; map?: THREE.Texture };
type Paint = string | THREE.Material;

const paints = new Map<string, THREE.MeshStandardMaterial>();

export function paint(color: string, { rough = 0.6, glow = 0, metal = 0, opacity = 1, map }: Finish = {}) {
  const key = [color, rough, glow, metal, opacity, map?.uuid].join();
  let made = paints.get(key);
  if (!made) {
    made = new THREE.MeshStandardMaterial({
      color,
      map: map ?? null,
      roughness: rough,
      metalness: metal,
      emissive: glow ? color : '#000000',
      emissiveMap: glow && map ? map : null,
      emissiveIntensity: glow,
      transparent: opacity < 1,
      opacity,
    });
    paints.set(key, made);
  }
  return made;
}

/** A printed surface: a label, a page or a lit screen. */
export function printed(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  draw(c.getContext('2d')!);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function shape(geo: THREE.BufferGeometry, finish: Paint, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, typeof finish === 'string' ? paint(finish) : finish);
  m.position.set(...pos);
  m.rotation.set(...rot);
  m.scale.set(...scale);
  m.castShadow = !m.material.transparent;
  m.receiveShadow = true;
  return m;
}

export const box = (w: number, h: number, d: number, finish: Paint, pos?: V3, rot?: V3, r = 0.06) =>
  shape(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) * 0.49)), finish, pos, rot);
export const ball = (r: number, finish: Paint, pos?: V3, scale?: V3) => {
  const detail = r < 0.08 ? 10 : r < 0.22 ? 18 : 30;
  return shape(new THREE.SphereGeometry(r, detail, Math.round(detail * 0.7)), finish, pos, undefined, scale);
};
export const tube = (top: number, bottom: number, h: number, finish: Paint, pos?: V3, rot?: V3) =>
  shape(new THREE.CylinderGeometry(top, bottom, h, 28), finish, pos, rot);
export const pill = (r: number, len: number, finish: Paint, pos?: V3, rot?: V3) =>
  shape(new THREE.CapsuleGeometry(r, len, 6, 18), finish, pos, rot);
export const ring = (r: number, thick: number, finish: Paint, pos?: V3, rot?: V3, arc = Math.PI * 2) =>
  shape(new THREE.TorusGeometry(r, thick, 12, 36, arc), finish, pos, rot);
/** Spins a side profile (radius, height) into a solid. */
export const turned = (profile: [number, number][], finish: Paint, pos?: V3) =>
  shape(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 32), finish, pos);
/** Cuts a flat outline out of a sheet. */
export function slab(draw: (s: THREE.Shape) => void, depth: number, finish: Paint, pos?: V3, rot?: V3) {
  const outline = new THREE.Shape();
  draw(outline);
  const geo = new THREE.ExtrudeGeometry(outline, {
    depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 18,
  });
  geo.translate(0, 0, -depth / 2);
  return shape(geo, finish, pos, rot);
}

export function group(...parts: THREE.Object3D[]) {
  const g = new THREE.Group();
  if (parts.length) g.add(...parts);
  return g;
}
export const clamp = THREE.MathUtils.clamp;
export const lerp = THREE.MathUtils.lerp;
export const smooth = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);
/** Joins all the unmoving parts of a group that share a paint, so phones have far less to draw. */
export function bake<T extends THREE.Object3D>(root: T): T {
  if (root instanceof THREE.Mesh) return root;
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const batches = new Map<string, THREE.Mesh[]>();
  const collect = (o: THREE.Object3D) => {
    if (o !== root && o.userData.tick) return;
    if (o instanceof THREE.Mesh && !(o.material as THREE.MeshStandardMaterial).map) {
      const key = `${(o.material as THREE.Material).uuid}${o.castShadow}`;
      batches.set(key, [...(batches.get(key) ?? []), o]);
    }
    o.children.forEach(collect);
  };
  collect(root);
  for (const meshes of batches.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((m) => {
      const g: THREE.BufferGeometry = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
      g.clearGroups();
      return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toRoot, m.matrixWorld));
    });
    const joined = new THREE.Mesh(mergeGeometries(parts), meshes[0].material);
    joined.castShadow = meshes[0].castShadow;
    joined.receiveShadow = true;
    parts.forEach((g) => g.dispose());
    meshes.forEach((m) => {
      m.geometry.dispose();
      m.removeFromParent();
    });
    root.add(joined);
  }
  return root;
}

/** Releases the GPU memory of an object that has left the stage. */
export function discard(o: THREE.Object3D) {
  o.removeFromParent();
  o.traverse((n) => {
    if (n instanceof THREE.Mesh) n.geometry.dispose();
  });
}
