/*
 * The SAMJO mark: an S made of two equal petals around a jewel. The second petal is the first one
 * turned by half a circle. The logo and the large petals of the opening pages are both drawn from this.
 */
type Point = [number, number];

const START: Point = [45, -52];
const CURVES: [Point, Point, Point][] = [
  [[-12, -53], [-46, -38], [-46, -11]],
  [[-46, 8], [-26, 14], [4, 25]],
  [[-26, 0], [-6, -24], [45, -52]],
];
/** Height of the mark in its own units. */
export const MARK_HEIGHT = 104;

export interface Pose {
  /** Middle of the mark and its height, in pixels. */
  x: number;
  y: number;
  size: number;
  /** In radians. */
  turn: number;
  /** How far the petals are apart, in units of the mark. */
  apart: number;
}

/** Both petals as an SVG path. `left` and `top` move the origin. */
export function markPath({ x, y, size, turn, apart }: Pose, left = 0, top = 0): string {
  const k = size / MARK_HEIGHT;
  const petal = (side: 1 | -1) => {
    const cos = Math.cos(turn) * k * side;
    const sin = Math.sin(turn) * k * side;
    const at = ([px, py]: Point) => {
      const a = px + apart * 0.24;
      const b = py - apart;
      return `${(x - left + a * cos - b * sin).toFixed(1)} ${(y - top + a * sin + b * cos).toFixed(1)}`;
    };
    return `M${at(START)}${CURVES.map((c) => `C${c.map(at).join(' ')}`).join('')}Z`;
  };
  return petal(1) + petal(-1);
}

export const LOGO_PATH = markPath({ x: 0, y: 0, size: MARK_HEIGHT, turn: 0, apart: 0.8 });
