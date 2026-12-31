import { useEffect, useRef, useState } from 'react';
import { PLACE } from '../../lib/look';
import type { Engine, StageScene } from '../../stage3d/engine';
import type { Character, Scene } from '../../types/samjo';

const loadEngine = () => import('../../stage3d/engine');
let canDraw3D: boolean | null = null;

function supports3D(): boolean {
  if (canDraw3D === null) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      canDraw3D = Boolean(gl);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      canDraw3D = false;
    }
  }
  return canDraw3D;
}

/** Matches the closing time of .iris in index.css. */
const IRIS_CLOSE_MS = 420;

const photoOf = (place: Scene['backdrop']) => `/stage/places/${place}.webp`;

/**
 * The filmed scene. The photograph of the place shows at once; people and objects join when they
 * have loaded. Devices without 3D keep the photograph. Fills its parent.
 */
export function Stage3D({ scene, characters, label }: {
  scene: StageScene;
  characters: Character[];
  label?: string;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const engine = useRef<Engine | null>(null);
  const latest = useRef({ scene, characters });
  latest.current = { scene, characters };
  const [flat, setFlat] = useState(() => !supports3D());
  const [ready, setReady] = useState(false);
  const [cut, setCut] = useState(false);
  // The photograph behind the film changes while the circles are closed.
  const [behind, setBehind] = useState(scene.backdrop);

  const fail = (err: unknown) => {
    console.error('3D scene could not be shown, keeping the photograph:', err);
    setFlat(true);
  };

  useEffect(() => {
    if (flat) return;
    const box = holder.current!;
    // A released canvas cannot be used again, so every stage gets a new one.
    const target = document.createElement('canvas');
    target.className = 'block h-full w-full';
    let gone = false;
    let undo = () => {};

    loadEngine()
      .then(({ Engine }) => {
        if (gone) return;
        const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const stage = new Engine(target, still);
        engine.current = stage;
        box.append(target);
        if (import.meta.env.DEV) (window as unknown as { stage: Engine }).stage = stage;

        const sizes = new ResizeObserver(() => stage.resize(box.clientWidth, box.clientHeight));
        sizes.observe(box);
        // Only animate while it can be seen.
        let visible = false;
        const update = () => (visible && !document.hidden ? stage.start() : stage.stop());
        const seen = new IntersectionObserver(([entry]) => {
          visible = entry.isIntersecting;
          update();
        });
        seen.observe(box);
        const point = (e: PointerEvent) => {
          const r = box.getBoundingClientRect();
          const within = (v: number) => Math.max(-1, Math.min(1, v));
          stage.look(within(((e.clientX - r.left) / r.width) * 2 - 1), within(((e.clientY - r.top) / r.height) * 2 - 1));
        };
        const lost = (e: Event) => {
          e.preventDefault();
          if (!gone) setFlat(true);
        };
        window.addEventListener('pointermove', point, { passive: true });
        document.addEventListener('visibilitychange', update);
        target.addEventListener('webglcontextlost', lost);
        undo = () => {
          sizes.disconnect();
          seen.disconnect();
          window.removeEventListener('pointermove', point);
          document.removeEventListener('visibilitychange', update);
          target.removeEventListener('webglcontextlost', lost);
          stage.dispose();
          target.remove();
          engine.current = null;
        };
        return stage.setScene(latest.current.scene, latest.current.characters).then(() => !gone && setReady(true));
      })
      .catch((err) => !gone && fail(err));
    return () => {
      gone = true;
      undo();
    };
    // The stage is built once; scene changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flat]);

  const key = JSON.stringify([scene, characters]);
  const shown = useRef({ key, place: scene.backdrop });
  useEffect(() => {
    if (shown.current.key === key) return;
    const moved = shown.current.place !== scene.backdrop;
    shown.current = { key, place: scene.backdrop };
    const stage = engine.current;
    if (!stage) return;
    let old = false;
    const { scene: next, characters: cast } = latest.current;
    // A new place arrives through the two circles of the logo: they close, the film is changed, they open.
    // Everything is fetched first, so they never stay closed on a slow connection.
    const change = async () => {
      if (moved) {
        await stage.prepare(next, cast);
        if (old) return;
        setCut(true);
        await new Promise((done) => setTimeout(done, IRIS_CLOSE_MS));
      }
      if (old) return;
      await stage.setScene(next, cast);
      if (old) return;
      setBehind(next.backdrop);
      setReady(true);
      setCut(false);
    };
    change().catch((err) => !old && fail(err));
    return () => {
      old = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div
      role="img"
      aria-label={[...characters.map((c) => c.name), label].filter(Boolean).join(', ')}
      className="absolute inset-0 overflow-hidden bg-film bg-cover bg-center"
      style={{ backgroundImage: `url(${photoOf(flat || !ready ? scene.backdrop : behind)})` }}
    >
      <div ref={holder} className={`absolute inset-0 transition-opacity duration-500 ${ready && !flat ? 'opacity-100' : 'opacity-0'}`} />
      <div className="iris absolute inset-0" data-closed={cut && !flat} style={{ backgroundColor: PLACE[scene.backdrop].colour }} />
    </div>
  );
}

const NOBODY: Character[] = [];

/** A still picture of a scene's object in its place, for cards. Fills its parent. */
export function StagePhoto({ scene, shot = 0, cast = NOBODY, width = 640, height = 400 }: {
  scene: Pick<StageScene, 'backdrop' | 'action' | 'prop' | 'speaker' | 'moods'>;
  shot?: number;
  /** Who is in the picture. Without them it shows the object from close by. */
  cast?: Character[];
  width?: number;
  height?: number;
}) {
  const { backdrop, action, prop, speaker, moods } = scene;
  const [src, setSrc] = useState<string | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  // Long lists only take the pictures that are about to be seen.
  useEffect(() => {
    const seen = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: '300px' });
    seen.observe(holder.current!);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!near || !supports3D()) return;
    let gone = false;
    loadEngine()
      .then(({ photograph }) => photograph({ backdrop, action, prop, speaker, moods, shot }, cast, width, height))
      .then((url) => !gone && setSrc(url))
      .catch(() => {}); // the photograph of the place stays
    return () => {
      gone = true;
    };
  }, [backdrop, action, prop, speaker, moods, shot, cast, near, width, height]);

  return (
    <div ref={holder} className="absolute inset-0 overflow-hidden bg-line bg-cover bg-center" style={near ? { backgroundImage: `url(${photoOf(backdrop)})` } : undefined}>
      {src && <img src={src} alt="" className="fade-in h-full w-full object-cover" />}
    </div>
  );
}
