import * as THREE from 'three';
import type { PropName } from '../types/samjo';
import { bake, ball, box, group, paint, pill, printed, ring, slab, tube, turned } from './kit';

/* Every object is modelled like a real thing, or like a good scale model of one, and stands on the table. */

const HALF = Math.PI / 2;
const brass = paint('#c79a48', { rough: 0.28, metal: 1 });
const steel = paint('#c3c7cb', { rough: 0.26, metal: 1 });
const iron = paint('#6d747b', { rough: 0.42, metal: 1 });
const black = paint('#1d2126', { rough: 0.42 });
const rubber = paint('#1b1c1e', { rough: 0.85 });
const walnut = paint('#5a3b27', { rough: 0.5 });
const paper = paint('#f3f0e8', { rough: 0.92 });
const ceramic = paint('#f1efea', { rough: 0.16 });
const leather = paint('#70452b', { rough: 0.5 });
const glass = paint('#dfeef2', { rough: 0.04, opacity: 0.26 });
const window_ = paint('#1c2830', { rough: 0.08 });

/** A walnut block that holds flat or round things upright, as in a museum. */
const onStand = (model: THREE.Object3D, bottom: number, width = 0.42) =>
  group(model, box(width, 0.09, 0.26, walnut, [0, bottom, 0], undefined, 0.015));

/** The same with a thin steel rod. */
const onRod = (model: THREE.Object3D, bottom: number) =>
  group(model, tube(0.014, 0.014, 0.24, steel, [0, bottom - 0.1, 0]), tube(0.17, 0.18, 0.05, walnut, [0, bottom - 0.22, 0]));

const sheet = (w: number, h: number, map: THREE.Texture, z: number, y = 0, glow = 0) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), paint('#ffffff', { map, rough: glow ? 0.2 : 0.9, glow }));
  m.position.set(0, y, z);
  m.receiveShadow = !glow;
  return m;
};

const type = (g: CanvasRenderingContext2D, colour: string, rows: [x: number, y: number, w: number, h: number][]) => {
  g.fillStyle = colour;
  rows.forEach((r) => g.fillRect(...r));
};

const wheels = (x: number, z: number, y: number, r: number) =>
  [-1, 1].flatMap((sx) => [-1, 1].flatMap((sz) => [
    tube(r, r, 0.09, rubber, [sx * x, y, sz * z], [HALF, 0, 0]),
    tube(r * 0.62, r * 0.62, 0.1, steel, [sx * x, y, sz * z], [HALF, 0, 0]),
    tube(r * 0.2, r * 0.2, 0.108, iron, [sx * x, y, sz * z], [HALF, 0, 0]),
  ]));

const MODELS: Record<PropName, () => THREE.Object3D> = {
  box: () => {
    const card = paint('#b58a5c', { rough: 0.95 });
    const tape = paint('#cbb083', { rough: 0.35 });
    const label = printed(256, 180, (g) => {
      g.fillStyle = '#f6f4ee'; g.fillRect(0, 0, 256, 180);
      type(g, '#2a2e33', [[18, 18, 120, 14], [18, 44, 180, 8], [18, 60, 150, 8], [18, 76, 164, 8]]);
      for (let x = 18; x < 238; x += 7) g.fillRect(x, 108, x % 3 ? 2 : 4, 52);
    });
    return group(
      box(0.96, 0.64, 0.74, card, [0, 0, 0], undefined, 0.012), box(0.47, 0.012, 0.74, card, [-0.24, 0.325, 0], undefined, 0.004), box(0.47, 0.012, 0.74, card, [0.24, 0.325, 0], undefined, 0.004),
      box(0.1, 0.006, 0.745, tape, [0, 0.334, 0], undefined, 0.002), box(0.1, 0.16, 0.006, tape, [0, 0.255, 0.371], undefined, 0.002), (() => { const l = sheet(0.32, 0.22, label, 0.3735, -0.06); l.position.x = 0.26; return l; })());
  },
  letter: () => {
    const front = printed(512, 340, (g) => {
      g.fillStyle = '#efe9db'; g.fillRect(0, 0, 512, 340);
      g.fillStyle = '#7f2a2a'; g.fillRect(424, 24, 64, 78); g.fillStyle = '#e8d9b8'; g.fillRect(432, 32, 48, 62);
      g.strokeStyle = '#4a4f57'; g.lineWidth = 3; g.beginPath(); g.arc(400, 74, 34, 0, 7); g.stroke();
      g.fillStyle = '#2c3a55'; g.font = 'italic 30px Georgia, serif'; ['To,', '14 Station Road', 'Pune 411001'].forEach((t, i) => g.fillText(t, 190, 170 + i * 44));
    });
    return onStand(group(box(1.0, 0.66, 0.035, paper, undefined, undefined, 0.006), sheet(0.99, 0.65, front, 0.0185)), -0.33, 0.6);
  },
  key: () => {
    const k = group(ring(0.17, 0.045, brass, [-0.36, 0, 0]), pill(0.042, 0.56, brass, [0.12, 0, 0], [0, 0, HALF]), ring(0.055, 0.02, brass, [-0.16, 0, 0], [0, HALF, 0]), box(0.05, 0.17, 0.045, brass, [0.4, -0.1, 0], undefined, 0.008), box(0.05, 0.12, 0.045, brass, [0.31, -0.08, 0], undefined, 0.008), box(0.05, 0.15, 0.045, brass, [0.22, -0.09, 0], undefined, 0.008));
    k.rotation.z = 0.35;
    return onRod(k, -0.1);
  },
  lock: () => group(box(0.62, 0.52, 0.26, brass, [0, -0.16, 0], undefined, 0.05), ring(0.19, 0.052, steel, [0, 0.17, 0], undefined, Math.PI), tube(0.052, 0.052, 0.1, steel, [-0.19, 0.13, 0]), tube(0.052, 0.052, 0.1, steel, [0.19, 0.13, 0]), tube(0.075, 0.075, 0.012, steel, [0, -0.14, 0.132], [HALF, 0, 0]), box(0.02, 0.09, 0.02, black, [0, -0.14, 0.135], undefined, 0.004)),
  book: () => {
    const cloth = paint('#1f4a4a', { rough: 0.8 });
    const b = group(box(0.68, 0.96, 0.025, cloth, [0, 0, 0.09], undefined, 0.008), box(0.68, 0.96, 0.025, cloth, [0, 0, -0.09], undefined, 0.008), box(0.03, 0.96, 0.2, cloth, [-0.34, 0, 0], undefined, 0.01), box(0.64, 0.91, 0.155, paper, [0.0, 0, 0], undefined, 0.004), box(0.36, 0.012, 0.004, brass, [0, 0.22, 0.104]), box(0.26, 0.012, 0.004, brass, [0, 0.16, 0.104]), box(0.5, 0.008, 0.004, brass, [0, 0.38, 0.104]), box(0.5, 0.008, 0.004, brass, [0, -0.38, 0.104]));
    b.rotation.y = 0.45;
    return group(b);
  },
  phone: () => {
    const screen = printed(256, 512, (g) => {
      const sky = g.createLinearGradient(0, 0, 0, 512); sky.addColorStop(0, '#16333d'); sky.addColorStop(1, '#2d6a70'); g.fillStyle = sky; g.fillRect(0, 0, 256, 512);
      g.fillStyle = '#ffffff'; g.font = '600 58px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('10:24', 128, 112);
      g.globalAlpha = 0.9; [180, 262].forEach((y) => { g.beginPath(); g.roundRect(20, y, 216, 68, 14); g.fill(); }); g.globalAlpha = 1;
      type(g, '#3a4a52', [[38, 198, 90, 9], [38, 218, 168, 8], [38, 280, 70, 9], [38, 300, 150, 8]]);
    });
    const p = group(box(0.5, 1.02, 0.055, black, undefined, undefined, 0.026), sheet(0.46, 0.97, screen, 0.0285, 0, 0.5));
    p.rotation.x = -0.16;
    return onStand(p, -0.5, 0.36);
  },
  computer: () => {
    const screen = printed(640, 400, (g) => {
      g.fillStyle = '#f5f7f8'; g.fillRect(0, 0, 640, 400); g.fillStyle = '#15303a'; g.fillRect(0, 0, 640, 34); g.fillStyle = '#e4eaec'; g.fillRect(0, 34, 140, 366);
      type(g, '#8b9aa1', [[20, 60, 90, 9], [20, 86, 74, 9], [20, 112, 96, 9], [20, 138, 66, 9]]); type(g, '#23363e', [[172, 66, 230, 18]]); type(g, '#a3b0b6', [[172, 104, 420, 8], [172, 122, 390, 8], [172, 140, 404, 8]]);
      [70, 120, 96, 160, 138].forEach((h, i) => { g.fillStyle = i === 3 ? '#0b5563' : '#9cc0c4'; g.fillRect(186 + i * 78, 360 - h, 46, h); });
    });
    const lid = group(box(1.16, 0.76, 0.028, steel, [0, 0.38, 0], undefined, 0.012), box(1.13, 0.73, 0.006, black, [0, 0.38, 0.015], undefined, 0.003), sheet(1.06, 0.66, screen, 0.0195, 0.385, 0.55));
    lid.position.set(0, 0.04, -0.36); lid.rotation.x = -0.3;
    return group(box(1.16, 0.045, 0.78, steel, [0, 0, 0.02], undefined, 0.016), box(1.0, 0.006, 0.36, black, [0, 0.024, -0.1], undefined, 0.003), box(0.36, 0.004, 0.2, iron, [0, 0.0235, 0.25], undefined, 0.002), lid);
  },
  coin: () => {
    const c = group(tube(0.42, 0.42, 0.055, brass, undefined, [HALF, 0, 0]), ring(0.4, 0.022, brass, [0, 0, 0.024]), ring(0.4, 0.022, brass, [0, 0, -0.024]), ring(0.33, 0.007, brass, [0, 0, 0.028]));
    const mark = paint('#8f6a26', { rough: 0.35, metal: 1 });
    c.add(box(0.27, 0.036, 0.022, mark, [0, 0.17, 0.032], undefined, 0.006), box(0.27, 0.036, 0.022, mark, [0, 0.075, 0.032], undefined, 0.006), ring(0.082, 0.017, mark, [0, 0.088, 0.032], [0, 0, -HALF], Math.PI), box(0.036, 0.29, 0.022, mark, [0.02, -0.1, 0.032], [0, 0, 0.7], 0.006));
    return onStand(c, -0.42, 0.36);
  },
  ball: () => group(ball(0.4, paint('#7e1f1f', { rough: 0.34 })), ...[-0.045, 0, 0.045].map((y) => { const r = ring(0.399 - Math.abs(y) * 0.1, 0.0075, paint('#e6dccb', { rough: 0.8 }), [0, 0, 0], [HALF, 0, 0]); r.position.y = y; const g = group(r); g.rotation.set(0.35, 0, 0.5); return g; })),
  plate: () => group(turned([[0, -0.05], [0.27, -0.05], [0.29, -0.035], [0.55, 0.055], [0.555, 0.07], [0.28, -0.012], [0, -0.016]], ceramic), ring(0.525, 0.006, paint('#2c4f66', { rough: 0.3 }), [0, 0.063, 0], [HALF, 0, 0])),
  cup: () => group(turned([[0, -0.38], [0.27, -0.38], [0.3, -0.35], [0.32, 0.34], [0.305, 0.355], [0.285, 0.33], [0.27, -0.3], [0, -0.31]], ceramic), tube(0.283, 0.283, 0.01, paint('#3a2114', { rough: 0.15 }), [0, 0.24, 0]), ring(0.17, 0.036, ceramic, [0.37, 0, 0])),
  fruit: () => {
    const skin = paint('#a3231f', { rough: 0.24 });
    return group(turned([[0, -0.33], [0.07, -0.37], [0.17, -0.37], [0.3, -0.25], [0.385, -0.03], [0.37, 0.17], [0.25, 0.32], [0.12, 0.34], [0.04, 0.27], [0, 0.24]], skin), pill(0.014, 0.2, walnut, [0.02, 0.36, 0], [0, 0, -0.22]), (() => { const l = ball(0.11, paint('#47682f', { rough: 0.5 }), [0.13, 0.42, 0], [1.3, 0.1, 0.6]); l.rotation.z = 0.35; return l; })());
  },
  plant: () => {
    const green = paint('#3d6238', { rough: 0.5 }), light = paint('#5a7f48', { rough: 0.5 });
    const leaves = Array.from({ length: 15 }, (_, i) => {
      const long = 0.3 + ((i * 7) % 5) * 0.045;
      const l = group(ball(1, i % 3 ? green : light, [0, long + 0.1, 0.05], [0.082, long * 0.62, 0.012]), tube(0.007, 0.009, long * 0.8, green, [0, long * 0.35, 0]));
      l.rotation.set(0.12 + (i / 15) * 0.95, i * 2.4, 0, 'YXZ');
      return l;
    });
    return group(turned([[0, -0.46], [0.2, -0.46], [0.27, -0.06], [0.295, -0.06], [0.295, 0], [0.25, 0], [0, -0.03]], paint('#a86548', { rough: 0.9 })), tube(0.245, 0.24, 0.02, paint('#2f241c', { rough: 1 }), [0, -0.03, 0]), ...leaves);
  },
  car: () => {
    const body = paint('#33566e', { rough: 0.2, metal: 0.55 });
    return group(
      slab((s) => { s.moveTo(-0.62, -0.12); s.lineTo(-0.63, 0.04); s.quadraticCurveTo(-0.6, 0.1, -0.45, 0.11); s.lineTo(0.3, 0.1); s.quadraticCurveTo(0.58, 0.07, 0.63, -0.01); s.lineTo(0.63, -0.12); s.closePath(); }, 0.44, body),
      slab((s) => { s.moveTo(-0.46, 0.08); s.quadraticCurveTo(-0.34, 0.31, -0.2, 0.32); s.lineTo(0.05, 0.31); s.quadraticCurveTo(0.17, 0.27, 0.33, 0.09); s.closePath(); }, 0.35, window_),
      slab((s) => { s.moveTo(-0.3, 0.3); s.quadraticCurveTo(-0.22, 0.345, -0.16, 0.345); s.lineTo(0.02, 0.335); s.quadraticCurveTo(0.08, 0.325, 0.11, 0.295); s.closePath(); }, 0.32, body),
      box(0.03, 0.05, 0.1, paint('#f4f6f2', { rough: 0.1, glow: 0.3 }), [0.635, 0.0, 0.15], undefined, 0.012), box(0.03, 0.05, 0.1, paint('#f4f6f2', { rough: 0.1, glow: 0.3 }), [0.635, 0.0, -0.15], undefined, 0.012), box(0.02, 0.05, 0.1, paint('#8e1c1c', { rough: 0.2, glow: 0.2 }), [-0.652, 0.03, 0.16], undefined, 0.01),
      ...wheels(0.38, 0.215, -0.14, 0.115));
  },
  bus: () => group(
    box(1.24, 0.46, 0.42, paint('#9e2b25', { rough: 0.28 }), [0, 0.03, 0], undefined, 0.045), box(1.2, 0.16, 0.426, window_, [0.005, 0.12, 0], undefined, 0.02), box(0.02, 0.24, 0.36, window_, [0.616, 0.09, 0], undefined, 0.008), ...[-0.36, -0.12, 0.12, 0.36].map((x) => box(0.018, 0.17, 0.43, paint('#9e2b25', { rough: 0.28 }), [x, 0.12, 0], undefined, 0.004)),
    box(1.242, 0.035, 0.424, ceramic, [0, -0.04, 0], undefined, 0.01), ...wheels(0.38, 0.19, -0.2, 0.105)),
  house: () => {
    const wall = paint('#ece8df', { rough: 0.9 }), roof = paint('#4c5257', { rough: 0.7 });
    return group(
      box(1.1, 0.04, 0.86, walnut, [0, -0.46, 0], undefined, 0.01), box(0.76, 0.46, 0.54, wall, [0, -0.21, 0], undefined, 0.004), slab((s) => { s.moveTo(-0.38, 0); s.lineTo(0.38, 0); s.lineTo(0, 0.3); s.closePath(); }, 0.48, wall, [0, 0.02, 0]),
      box(0.56, 0.03, 0.7, roof, [-0.215, 0.175, 0], [0, 0, 0.67], 0.004), box(0.56, 0.03, 0.7, roof, [0.215, 0.175, 0], [0, 0, -0.67], 0.004),
      box(0.15, 0.29, 0.02, walnut, [-0.18, -0.295, 0.272], undefined, 0.003), ...[[0.06, -0.2], [0.25, -0.2]].map(([x, y]) => box(0.13, 0.16, 0.015, window_, [x, y, 0.271], undefined, 0.003)), box(0.1, 0.26, 0.1, paint('#8d5a45', { rough: 0.95 }), [0.2, 0.3, -0.12], undefined, 0.004));
  },
  door: () => group(
    box(0.76, 1.12, 0.09, ceramic, [0, 0, 0], undefined, 0.008), box(0.62, 1.05, 0.1, walnut, [0, -0.03, 0.006], undefined, 0.006), ...[0.24, -0.25].flatMap((y) => [box(0.42, 0.38, 0.012, paint('#4b301f', { rough: 0.5 }), [0, y, 0.057], undefined, 0.004), box(0.35, 0.31, 0.016, walnut, [0, y, 0.062], undefined, 0.006)]),
    tube(0.03, 0.03, 0.02, brass, [0.25, -0.01, 0.068], [HALF, 0, 0]), pill(0.014, 0.1, brass, [0.21, -0.01, 0.1], [0, 0, HALF]), box(0.95, 0.05, 0.3, walnut, [0, -0.57, 0], undefined, 0.01)),
  clock: () => {
    const face = printed(512, 512, (g) => {
      g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, 512, 512); g.translate(256, 256); g.fillStyle = '#1d2126'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '500 54px Georgia, serif';
      for (let i = 0; i < 60; i++) { g.save(); g.rotate((i * Math.PI) / 30); g.fillRect(i % 5 ? -1.5 : -3.5, -236, i % 5 ? 3 : 7, i % 5 ? 12 : 22); g.restore(); }
      for (let i = 1; i <= 12; i++) g.fillText(String(i), Math.sin((i * Math.PI) / 6) * 180, -Math.cos((i * Math.PI) / 6) * 180);
    });
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.4, 48), paint('#ffffff', { map: face, rough: 0.7 })); dial.position.z = 0.05;
    const hand = (len: number, w: number, a: number) => { const h = group(box(w, len, 0.008, black, [0, len / 2 - 0.03, 0.062], undefined, 0.003)); h.rotation.z = -a; return h; };
    return onStand(group(tube(0.44, 0.44, 0.09, black, undefined, [HALF, 0, 0]), ring(0.42, 0.025, steel, [0, 0, 0.045]), dial, hand(0.24, 0.024, 5.3), hand(0.34, 0.016, 0.9), tube(0.022, 0.022, 0.02, black, [0, 0, 0.064], [HALF, 0, 0])), -0.44, 0.4);
  },
  bag: () => group(
    box(0.94, 0.62, 0.3, leather, [0, -0.1, 0], undefined, 0.06), box(0.96, 0.4, 0.05, paint('#623a23', { rough: 0.48 }), [0, 0.04, 0.155], undefined, 0.022), box(0.96, 0.05, 0.34, paint('#623a23', { rough: 0.48 }), [0, 0.215, 0], undefined, 0.022), ...[-0.24, 0.24].flatMap((x) => [box(0.07, 0.42, 0.02, leather, [x, 0.0, 0.186], undefined, 0.008), box(0.1, 0.075, 0.02, brass, [x, -0.14, 0.198], undefined, 0.012)]), ring(0.15, 0.024, leather, [0, 0.235, 0], undefined, Math.PI)),
  ticket: () => {
    const front = printed(640, 300, (g) => {
      g.fillStyle = '#f2ead6'; g.fillRect(0, 0, 640, 300); g.fillStyle = '#0b5563'; g.fillRect(0, 0, 640, 62); g.fillStyle = '#f2ead6'; g.font = '600 32px system-ui, sans-serif'; g.fillText('ADMIT ONE', 24, 42);
      type(g, '#2b3036', [[24, 92, 240, 14], [24, 126, 330, 9], [24, 148, 290, 9]]); g.font = '600 44px ui-monospace, monospace'; g.fillText('A 0427', 24, 250);
      g.setLineDash([9, 8]); g.strokeStyle = '#8a8472'; g.lineWidth = 3; g.beginPath(); g.moveTo(476, 0); g.lineTo(476, 300); g.stroke(); for (let y = 88; y < 270; y += 7) g.fillRect(512, y, 92, y % 3 ? 2 : 4);
    });
    return onStand(group(box(1.0, 0.47, 0.016, paper, undefined, undefined, 0.004), sheet(1.0, 0.47, front, 0.0088)), -0.235, 0.6);
  },
  drop: () => onRod(group(turned([[0, -0.36], [0.14, -0.335], [0.25, -0.24], [0.29, -0.1], [0.25, 0.06], [0.14, 0.24], [0.05, 0.38], [0, 0.45]], paint('#8fc4d8', { rough: 0.02, opacity: 0.62, metal: 0.1 })), ball(0.16, paint('#dff1f7', { rough: 0.02, opacity: 0.4 }), [-0.05, -0.12, 0.04])), -0.34),
  bulb: () => {
    const wire = paint('#ffb35c', { glow: 3.2 });
    return onStand(group(turned([[0.13, -0.24], [0.15, -0.16], [0.25, 0.0], [0.32, 0.15], [0.32, 0.28], [0.25, 0.41], [0.13, 0.48], [0, 0.5]], glass), ...[-1, 1].map((s) => tube(0.006, 0.006, 0.34, steel, [s * 0.05, -0.05, 0], [0, 0, -s * 0.12])), ring(0.05, 0.009, wire, [0, 0.13, 0]), ring(0.05, 0.009, wire, [0.07, 0.13, 0], [0, 0.8, 0]), ring(0.05, 0.009, wire, [-0.07, 0.13, 0], [0, -0.8, 0]), tube(0.135, 0.13, 0.05, brass, [0, -0.25, 0]), ...[0, 1, 2].map((i) => ring(0.122, 0.017, brass, [0, -0.29 - i * 0.04, 0], [HALF, 0, 0]))), -0.42, 0.42);
  },
  magnet: () => {
    const red = paint('#9c211d', { rough: 0.3 });
    const g = group(ring(0.29, 0.1, red, [0, 0.08, 0], undefined, Math.PI));
    for (const s of [-1, 1]) g.add(tube(0.1, 0.1, 0.28, red, [s * 0.29, -0.06, 0]), tube(0.1, 0.1, 0.16, steel, [s * 0.29, -0.28, 0]));
    return g;
  },
  gear: () => {
    const teeth = 16;
    return onStand(group(slab((s) => {
      for (let i = 0; i < teeth * 4; i++) { const a = (i / (teeth * 4)) * Math.PI * 2; const r = i % 4 < 2 ? 0.43 : 0.35; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); }
      s.closePath();
      const hole = new THREE.Path(); hole.absarc(0, 0, 0.09, 0, Math.PI * 2, true); s.holes.push(hole);
      for (let i = 0; i < 5; i++) { const h = new THREE.Path(); const a = (i / 5) * Math.PI * 2; h.absarc(Math.cos(a) * 0.21, Math.sin(a) * 0.21, 0.06, 0, Math.PI * 2, true); s.holes.push(h); }
    }, 0.08, steel), ring(0.115, 0.02, iron, [0, 0, 0.06])), -0.43, 0.36);
  },
  battery: () => group(tube(0.2, 0.2, 0.6, paint('#20262b', { rough: 0.3 }), [0, -0.13, 0]), tube(0.201, 0.201, 0.22, paint('#b87333', { rough: 0.28, metal: 0.9 }), [0, 0.28, 0]), tube(0.195, 0.195, 0.02, steel, [0, 0.4, 0]), tube(0.065, 0.07, 0.06, steel, [0, 0.43, 0]), tube(0.195, 0.195, 0.02, steel, [0, -0.44, 0]), box(0.1, 0.024, 0.01, ceramic, [0, 0.27, 0.202], undefined, 0.002), box(0.024, 0.1, 0.01, ceramic, [0, 0.27, 0.202], undefined, 0.002), box(0.1, 0.024, 0.01, ceramic, [0, -0.32, 0.202], undefined, 0.002)),
  person: () => { const oak = paint('#b98a5a', { rough: 0.5 }); return group(turned([[0, -0.46], [0.24, -0.46], [0.245, -0.42], [0.2, -0.2], [0.13, 0.06], [0.07, 0.12], [0, 0.12]], oak), ball(0.17, oak, [0, 0.26, 0])); },
  note: () => {
    const page = printed(400, 520, (g) => {
      g.fillStyle = '#f8f6ef'; g.fillRect(0, 0, 400, 520); g.strokeStyle = '#c4d3da'; g.lineWidth = 2; for (let y = 96; y < 510; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(400, y); g.stroke(); }
      g.strokeStyle = '#c98a84'; g.beginPath(); g.moveTo(58, 0); g.lineTo(58, 520); g.stroke(); g.strokeStyle = '#25406b'; g.lineWidth = 3;
      for (let row = 0; row < 8; row++) { g.beginPath(); const end = 350 - ((row * 67) % 120); for (let x = 74; x < end; x += 4) { const y = 88 + row * 40 - Math.abs(Math.sin(x * 0.19 + row)) * 13 * (Math.sin(x * 0.045 + row * 2) > -0.75 ? 1 : 0); if (x === 74) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
    });
    const n = group(box(0.76, 1.0, 0.03, walnut, undefined, undefined, 0.012), box(0.68, 0.9, 0.012, paper, [0, -0.02, 0.02], undefined, 0.003), sheet(0.68, 0.9, page, 0.0268, -0.02), box(0.26, 0.07, 0.04, steel, [0, 0.45, 0.03], undefined, 0.012));
    n.rotation.x = -0.14;
    return onStand(n, -0.5, 0.5);
  },
  bottle: () => group(turned([[0, -0.5], [0.19, -0.5], [0.205, -0.47], [0.205, 0.13], [0.17, 0.24], [0.085, 0.33], [0.08, 0.42]], glass), turned([[0, -0.485], [0.185, -0.485], [0.19, -0.46], [0.19, 0.02], [0, 0.02]], paint('#a9cdd8', { rough: 0.03, opacity: 0.5 })), tube(0.092, 0.092, 0.1, paint('#234a63', { rough: 0.4 }), [0, 0.45, 0]), tube(0.208, 0.208, 0.22, paper, [0, -0.2, 0])),
  brick: () => { const clay = paint('#96493a', { rough: 0.97 }); return group(box(0.98, 0.32, 0.46, clay, undefined, undefined, 0.018), box(0.62, 0.012, 0.2, paint('#7e3a2e', { rough: 1 }), [0, 0.157, 0], undefined, 0.004)); },
  fire: () => {
    const flame = (r: number, h: number, c: string, glow: number) => turned([[0, 0], [r * 0.7, h * 0.08], [r, h * 0.24], [r * 0.72, h * 0.52], [r * 0.25, h * 0.84], [0, h]], paint(c, { glow, opacity: 0.88 }));
    const fire = group(flame(0.06, 0.34, '#ff9a3d', 2.2), flame(0.03, 0.2, '#fff0c2', 3));
    fire.position.y = 0.06;
    fire.userData.tick = (t: number) => { fire.scale.set(1, 1 + Math.sin(t * 9) * 0.05 + Math.sin(t * 5.3) * 0.05, 1); fire.rotation.z = Math.sin(t * 2.7) * 0.05; };
    return group(tube(0.21, 0.21, 0.44, paint('#ece3cf', { rough: 0.45 }), [0, -0.2, 0]), tube(0.007, 0.007, 0.08, black, [0, 0.05, 0]), fire, tube(0.33, 0.35, 0.03, brass, [0, -0.43, 0]));
  },
};

/** The object with its base at zero, and its height, in metres. */
export function makeProp(name: PropName): { model: THREE.Group; height: number } {
  const model = bake(group(MODELS[name]()));
  const space = new THREE.Box3().setFromObject(model);
  model.position.y = -space.min.y * SCALE;
  model.scale.setScalar(SCALE);
  return { model: group(model), height: (space.max.y - space.min.y) * SCALE };
}
const SCALE = 0.3;
