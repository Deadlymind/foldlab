// Vectors and rigid motions. A matrix is a list of 16 numbers, column by
// column, the order that WebGL and CSS matrix3d() read.
export type Vec = readonly [number, number, number];
export type Mat = readonly number[];

export const identity: Mat = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const radians = (degrees: number): number => (degrees * Math.PI) / 180;

export const add = (a: Vec, b: Vec, times = 1): Vec => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times];
export const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const size = (a: Vec): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: Vec): Vec => {
  const length = size(a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** First b, then a. */
export function join(a: Mat, b: Mat): Mat {
  const out = new Array<number>(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[column * 4 + row] = a[row] * b[column * 4] + a[4 + row] * b[column * 4 + 1] + a[8 + row] * b[column * 4 + 2] + a[12 + row] * b[column * 4 + 3];
    }
  }
  return out;
}

export const move = (x: number, y: number, z: number): Mat => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];

/** A turn around an axis through the origin. */
export function turn(axis: Vec, angle: number): Mat {
  const [x, y, z] = unit(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, 0, x * y * k - z * s, c + y * y * k, z * y * k + x * s, 0, x * z * k + y * s, y * z * k - x * s, c + z * z * k, 0, 0, 0, 0, 1];
}

/** A turn around an axis through any point. */
export const turnAbout = (point: Vec, axis: Vec, angle: number): Mat => join(move(point[0], point[1], point[2]), join(turn(axis, angle), move(-point[0], -point[1], -point[2])));

export const apply = (m: Mat, [x, y, z]: Vec): Vec => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
export const applyTurn = (m: Mat, [x, y, z]: Vec): Vec => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];

/** The way back, for a rigid motion. */
export function undo(m: Mat): Mat {
  const back = [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, 0, 0, 0, 1];
  const [x, y, z] = applyTurn(back, [m[12], m[13], m[14]]);
  back[12] = -x;
  back[13] = -y;
  back[14] = -z;
  return back;
}

/** Part of the way from one position to another that differs from it by a turn around a point. */
export function between(from: Mat, to: Mat, share: number, pivot: Vec): Mat {
  const r = join(to, undo(from));
  const angle = Math.acos(Math.min(1, Math.max(-1, (r[0] + r[5] + r[10] - 1) / 2)));
  if (angle < 1e-9) return from;
  const axis: Vec = [r[6] - r[9], r[8] - r[2], r[1] - r[4]];
  return size(axis) < 1e-9 ? from : join(turnAbout(pivot, axis, angle * share), from);
}

/** Three points as a coordinate frame: the first is the origin, the second lies on the x axis. */
function frame(a: Vec, b: Vec, c: Vec): Mat {
  const x = unit(minus(b, a));
  const z = unit(cross(x, minus(c, a)));
  const y = cross(z, x);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, a[0], a[1], a[2], 1];
}

/** The rigid motion that takes one triangle to another of the same size. */
export const carry = (from: readonly [Vec, Vec, Vec], to: readonly [Vec, Vec, Vec]): Mat => join(frame(to[0], to[1], to[2]), undo(frame(from[0], from[1], from[2])));
