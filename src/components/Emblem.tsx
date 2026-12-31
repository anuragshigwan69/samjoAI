import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { MARK_HEIGHT, markPath, type Pose } from '../lib/mark';

/*
 * The artwork of the opening pages: the two petals of the mark, cut out of moving red silk. Every page
 * gives them a pose and they glide from one to the next. Drawn directly, without the 3D library, to
 * keep the first page light.
 */

const VERTEX = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size, hand;
uniform float t, press;
out vec4 ink;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}

/* A fold: rounded on top, pinched where it meets the next one. */
float fold(float x) { float s = .5 + .5 * sin(x); return 1. - pow(1. - s, 1.7); }

/* How high the cloth lies: wide folds that lean and part, with finer ones running between them. */
float cloth(vec2 p) {
  vec2 q = mat2(.80, -.60, .60, .80) * p;
  float slow = noise(q * vec2(.7, .45) + vec2(t * .03, -t * .018));
  float lean = noise(q * vec2(1.1, .6) + vec2(4.7 - t * .022, t * .026));
  float x = q.x + .75 * slow + .13 * sin(q.y * 1.3 + t * .1);
  float wide = fold(x * 5.2 + lean * 3.4);
  float fine = fold(x * 10.5 - q.y * .9 + slow * 6. + t * .05);
  float d = length(p - hand);
  return .40 * wide + .085 * fine * smoothstep(.25, .8, lean) + .09 * press * exp(-d * d * 6.);
}

void main() {
  vec2 p = (gl_FragCoord.xy - .5 * size) / min(size.y, size.x * 1.25) * 1.7;
  const float e = .004;
  float h = cloth(p);
  vec3 n = normalize(vec3((h - cloth(p + vec2(e, 0))) / e, (h - cloth(p + vec2(0, e))) / e, 1.05));

  vec3 light = normalize(vec3(-.55, .55, .62));
  vec3 middle = normalize(light + vec3(0, 0, 1));
  float lit = max(0., dot(n, light));
  /* Silk has a wide soft shine and a narrow bright one, both strongest on the crest of a fold. */
  float face = max(0., dot(n, middle));
  float soft = pow(face, 9.), sharp = pow(face, 70.);

  vec3 royal = vec3(.350, .004, .020), wine = vec3(.150, .000, .014), deep = vec3(.050, .000, .007);
  float turned = smoothstep(.10, .70, n.x * .85 - n.y * .5);
  vec3 c = mix(royal, wine, turned);
  c = mix(deep, c, smoothstep(-.05, .85, dot(n, normalize(vec3(-.34, .46, .82)))));
  c += vec3(.24, .010, .022) * soft * .62;
  c += vec3(.62, .22, .17) * sharp * .26;
  c *= .55 + .45 * smoothstep(.0, .34, h);

  c = pow(c, vec3(1. / 2.2));
  c += (hash(gl_FragCoord.xy + fract(t)) - .5) / 160.;
  ink = vec4(c, 1.);
}`;

function weave(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error('The silk could not be drawn:', gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [size, hand, t, press] = ['size', 'hand', 't', 'press'].map(at);
  return (time: number, x: number, y: number, pressed: number) => {
    const { width, height } = canvas;
    const unit = Math.min(height, width * 1.25) / 1.7;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(size, width, height);
    gl.uniform2f(hand, ((x - 0.5) * width) / unit, ((0.5 - y) * height) / unit);
    gl.uniform1f(t, time);
    gl.uniform1f(press, pressed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

/* ---------- Where the petals go ---------- */

type PoseName = 'whole' | 'beside' | 'aside' | 'far' | 'near' | 'joined' | 'turning' | 'flood';
type Place = [x: number, y: number, size: number, degrees: number, apart: number];

/** Middle and size as parts of the window. Beside the words on wide screens, above them on others. */
const WIDE: Record<Exclude<PoseName, 'flood'>, Place> = {
  whole: [0.792, 0.5, 1.1, 0, 1.2],
  beside: [0.3, 0.4, 1.75, -24, 7],
  aside: [0.83, 0.47, 1.2, 4, 2.5],
  far: [0.72, 0.5, 0.8, 8, 34],
  near: [0.79, 0.5, 0.86, 4, 13],
  joined: [0.79, 0.5, 0.94, 0, 1],
  turning: [0.76, 0.5, 0.82, 0, 7],
};
const NARROW: typeof WIDE = {
  whole: [0.89, 0.215, 0.52, 0, 1.2],
  beside: [0.86, 0.1, 0.5, -24, 4],
  aside: [0.97, 0.18, 0.58, 0, 1.5],
  far: [0.96, 0.145, 0.56, 0, 3],
  near: [0.96, 0.145, 0.56, 0, 1.5],
  joined: [0.96, 0.145, 0.56, 0, 0.5],
  turning: [0.5, 0.33, 0.42, 0, 7],
};

function target(name: PoseName, w: number, h: number): Pose {
  if (name === 'flood') {
    // So close that one petal is all there is to see.
    const size = Math.max(w, h) * 6;
    const unit = size / MARK_HEIGHT;
    return { x: w / 2 + 32 * unit, y: h / 2 + 16 * unit, size, turn: 0, apart: 0 };
  }
  const wide = w >= 1024;
  const [x, y, size, degrees, apart] = (wide ? WIDE : NARROW)[name];
  return { x: x * w, y: y * h, size: size * (wide ? Math.min(h, w * 0.625) : Math.min(h, w * 1.65)), turn: (degrees * Math.PI) / 180, apart };
}

let wanted: PoseName = 'whole';
const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function usePose(name: PoseName) {
  useLayoutEffect(() => { wanted = name; window.dispatchEvent(new Event('samjo:pose')); }, [name]);
}

/** Lets the silk fill the window. Resolves when it has. */
export async function flood() {
  if (isCalm() || document.hidden) return;
  wanted = 'flood';
  await new Promise((done) => setTimeout(done, 850));
}

/** Words that lie partly on the petals: a second, cream copy shows exactly where the silk is. */
const copies = new Set<HTMLElement>();

export function OnSilk({ children, className = '' }: { children: ReactNode; className?: string }) {
  const copy = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = copy.current!;
    copies.add(el);
    return () => { copies.delete(el); };
  }, []);
  return (
    <span className={`relative block ${className}`}>
      {children}
      <span ref={copy} aria-hidden="true" className="pointer-events-none absolute inset-0 block text-page" style={{ clipPath: 'inset(100%)' }}>{children}</span>
    </span>
  );
}

export function Emblem() {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const box = holder.current!;
    const el = canvas.current!;
    const draw = weave(el);
    const calm = isCalm();
    let pose = target(wanted, innerWidth, innerHeight);
    // The petals come in from two sides and close into the mark.
    if (!calm) pose = { ...pose, turn: pose.turn - 0.9, apart: 95 };
    const hand = { x: 0.7, y: 0.4, press: 0 };
    const now = { ...hand };
    let spin = 0;
    let speed = 0;
    let time = 40;
    let last = 0;
    let frame = 0;
    // Folds are soft, so fewer pixels than the screen has look the same and cost far less.
    let detail = 1;
    let slow = 0;
    let counted = 0;

    const cut = () => {
      const sway = calm ? 0 : Math.sin(time * 0.32) * 0.018 + (now.x - 0.5) * 0.03;
      const drift = calm || wanted === 'flood' ? 0 : (now.y - 0.5) * 10;
      const shown = { ...pose, turn: pose.turn + spin + sway, y: pose.y + drift };
      box.style.clipPath = `path('${markPath(shown)}')`;
      // Read every place first, then write, so the browser lays the page out once.
      const places = [...copies].map((c) => [c, c.getBoundingClientRect()] as const);
      for (const [c, r] of places) c.style.clipPath = `path('${markPath(shown, r.left, r.top)}')`;
    };
    const paint = () => {
      draw?.(time, now.x, now.y, now.press);
      cut();
    };
    const resize = () => {
      const scale = Math.min(1, Math.sqrt(1.1e6 / (innerWidth * innerHeight))) * detail;
      el.width = Math.max(1, Math.round(innerWidth * scale));
      el.height = Math.max(1, Math.round(innerHeight * scale));
      if (calm) pose = target(wanted, innerWidth, innerHeight);
      paint();
    };
    const loop = (ms: number) => {
      frame = requestAnimationFrame(loop);
      const gap = ms - last;
      last = ms;
      const dt = Math.min(gap / 1000, 0.05);
      if (gap < 200) {
        counted++;
        if (gap > 27) slow++;
        if (counted >= 60) {
          if (slow > 30 && detail > 0.4) {
            detail *= 0.75;
            resize();
          }
          counted = slow = 0;
        }
      }
      const turning = wanted === 'turning';
      time += dt * (turning ? 3 : 1);
      const to = target(wanted, innerWidth, innerHeight);
      // On a slow computer the petals take bigger steps, so that they still arrive on time.
      const ease = 1 - Math.exp(-Math.min(gap / 1000, 0.4) * (wanted === 'flood' ? 5.5 : 3.4));
      for (const key of ['x', 'y', 'size', 'turn', 'apart'] as const) pose[key] += (to[key] - pose[key]) * ease;
      speed += ((turning ? 0.9 : 0) - speed) * (1 - Math.exp(-dt * 2));
      spin += speed * dt;
      // Half a circle further the mark looks the same, so it settles at the nearest one.
      if (!turning) spin += (Math.round(spin / Math.PI) * Math.PI - spin) * ease;
      const follow = 1 - Math.exp(-dt * 2.2);
      now.x += (hand.x - now.x) * follow;
      now.y += (hand.y - now.y) * follow;
      now.press += (hand.press - now.press) * follow;
      paint();
    };
    const play = () => {
      cancelAnimationFrame(frame);
      if (calm || document.hidden) return;
      last = performance.now();
      frame = requestAnimationFrame(loop);
    };
    const touch = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') Object.assign(hand, { x: e.clientX / innerWidth, y: e.clientY / innerHeight, press: 1 });
    };
    const leave = () => { hand.press = 0; };
    // Without WebGL, or once it is lost, the petals keep their plain red.
    const lost = (e: Event) => {
      e.preventDefault();
      el.style.visibility = 'hidden';
    };
    const still = () => {
      if (!calm) return;
      pose = target(wanted, innerWidth, innerHeight);
      cut();
    };
    resize();
    play();
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', still, { passive: true });
    window.addEventListener('samjo:pose', still);
    window.addEventListener('pointermove', touch, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', play);
    el.addEventListener('webglcontextlost', lost);
    void document.fonts.ready.then(still);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', still);
      window.removeEventListener('samjo:pose', still);
      window.removeEventListener('pointermove', touch);
      document.documentElement.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', play);
      el.removeEventListener('webglcontextlost', lost);
    };
  }, []);

  return (
    <div ref={holder} aria-hidden="true" className="fixed inset-0 -z-10 bg-accent" style={{ clipPath: 'inset(100%)' }}>
      <canvas ref={canvas} className="h-full w-full" />
    </div>
  );
}
