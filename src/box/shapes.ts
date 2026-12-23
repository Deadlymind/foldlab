// Flat shapes, in millimetres, with y pointing down as on paper.
export type Point = readonly [number, number];
export type Shape = readonly Point[];
export type Rect = { x: number; y: number; w: number; h: number };

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
export const distance = (a: Point, b: Point): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function boundsOf(points: Iterable<Point>): Rect {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const [x, y] of points) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return right < left ? { x: 0, y: 0, w: 0, h: 0 } : { x: left, y: top, w: right - left, h: bottom - top };
}

/** Twice the area; the sign tells which way round the points go. */
function winding(shape: Shape): number {
  let sum = 0;
  for (let index = 0; index < shape.length; index += 1) {
    const [x1, y1] = shape[index];
    const [x2, y2] = shape[(index + 1) % shape.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum;
}
/** Whether the points go round clockwise, as one sees it on paper. */
export const turnsRight = (shape: Shape): boolean => winding(shape) > 0;
export const areaOf = (shape: Shape, holes: readonly Shape[] = []): number => Math.abs(winding(shape)) / 2 - holes.reduce((sum, hole) => sum + Math.abs(winding(hole)) / 2, 0);

export const rectangle = (x: number, y: number, w: number, h: number): Point[] => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];

export function contains(shape: Shape, [x, y]: Point): boolean {
  let inside = false;
  for (let index = 0, last = shape.length - 1; index < shape.length; last = index, index += 1) {
    const [x1, y1] = shape[index];
    const [x2, y2] = shape[last];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

/** How far a drawn arc may stray from the true one, in millimetres. */
const fine = 0.04;
const stepsFor = (radius: number, angle: number): number => Math.max(2, Math.ceil(Math.abs(angle) / (2 * Math.acos(1 - Math.min(1, fine / Math.max(radius, fine))))));

/** A shape with some corners rounded. `radii` has one entry per corner; 0 keeps it sharp. */
export function rounded(shape: Shape, radii: readonly number[]): Point[] {
  const out: Point[] = [];
  /** Two roundings share the edge between them, so neither may take more than its part. Next to a sharp corner there is nobody to share with. */
  const part = (neighbour: number): number => ((radii[neighbour] ?? 0) > 0 ? 0.49 : 0.98);
  shape.forEach((corner, index) => {
    const [last, next] = [(index + shape.length - 1) % shape.length, (index + 1) % shape.length];
    const before = shape[last];
    const after = shape[next];
    const wanted = radii[index] ?? 0;
    const toBefore = distance(corner, before);
    const toAfter = distance(corner, after);
    const a: Point = [(before[0] - corner[0]) / toBefore, (before[1] - corner[1]) / toBefore];
    const b: Point = [(after[0] - corner[0]) / toAfter, (after[1] - corner[1]) / toAfter];
    const angle = Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1));
    if (wanted <= 0 || angle > Math.PI - 0.01) {
      out.push(corner);
      return;
    }
    const reach = Math.min(wanted / Math.tan(angle / 2), toBefore * part(last), toAfter * part(next));
    const radius = reach * Math.tan(angle / 2);
    const middle = unitOf([a[0] + b[0], a[1] + b[1]]);
    const far = radius / Math.sin(angle / 2);
    const centre: Point = [corner[0] + middle[0] * far, corner[1] + middle[1] * far];
    const start = Math.atan2(corner[1] + a[1] * reach - centre[1], corner[0] + a[0] * reach - centre[0]);
    let sweep = Math.atan2(corner[1] + b[1] * reach - centre[1], corner[0] + b[0] * reach - centre[0]) - start;
    if (sweep > Math.PI) sweep -= 2 * Math.PI;
    if (sweep < -Math.PI) sweep += 2 * Math.PI;
    const steps = stepsFor(radius, sweep);
    for (let step = 0; step <= steps; step += 1) {
      const at = start + (sweep * step) / steps;
      out.push([centre[0] + radius * Math.cos(at), centre[1] + radius * Math.sin(at)]);
    }
  });
  return out;
}
const unitOf = ([x, y]: Point): Point => {
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
};

/** How far a point is from the edge of a shape. */
export const toEdge = (shape: Shape, [x, y]: Point): number =>
  shape.reduce((least, a, index) => {
    const b = shape[(index + 1) % shape.length];
    const long = distance(a, b) || 1;
    const share = clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / long ** 2, 0, 1);
    return Math.min(least, distance([x, y], [a[0] + share * (b[0] - a[0]), a[1] + share * (b[1] - a[1])]));
  }, Number.POSITIVE_INFINITY);

/** Slanted lines across a shape, from edge to edge. Seen along x + y they lie `step` apart. */
export function hatches(outline: Shape, step: number): (readonly [Point, Point])[] {
  const sums = outline.map(([x, y]) => x + y);
  const low = Math.min(...sums);
  const count = Math.max(0, Math.ceil((Math.max(...sums) - low) / step - 0.5));
  return Array.from({ length: count }, (_, index) => low + (index + 0.5) * step).flatMap((sum) => {
    const hits = outline
      .flatMap(([x1, y1], index): Point[] => {
        const [x2, y2] = outline[(index + 1) % outline.length];
        const [a, b] = [x1 + y1 - sum, x2 + y2 - sum];
        return a > 0 === b > 0 ? [] : [[x1 + ((x2 - x1) * a) / (a - b), y1 + ((y2 - y1) * a) / (a - b)]];
      })
      .sort((a, b) => a[0] - b[0]);
    return Array.from({ length: Math.floor(hits.length / 2) }, (_, index) => [hits[2 * index], hits[2 * index + 1]] as const);
  });
}

export const mirrored = (shape: Shape, axisX: number): Point[] => shape.map(([x, y]): Point => [2 * axisX - x, y]).reverse();
export const flipped = (shape: Shape, axisY: number): Point[] => shape.map(([x, y]): Point => [x, 2 * axisY - y]).reverse();
export const shifted = (shape: Shape, dx: number, dy: number): Point[] => shape.map(([x, y]): Point => [x + dx, y + dy]);

const side = (a: Point, b: Point, c: Point): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** Up to this, in square millimetres, three points lie on one line. Rounding leaves about a thousandth of it. */
const level = 1e-9;

/**
 * Cuts a shape into triangles, three points each. Holes are joined to the
 * outline by a double edge first, then corners are clipped off one by one.
 */
export function triangles(outline: Shape, holes: readonly Shape[] = []): Point[] {
  const ring = winding(outline) > 0 ? [...outline] : [...outline].reverse();
  const inner = holes.map((hole) => (winding(hole) > 0 ? [...hole].reverse() : [...hole]));
  // The hole that reaches furthest right is joined first, so no bridge crosses another hole.
  inner.sort((a, b) => Math.max(...b.map(([x]) => x)) - Math.max(...a.map(([x]) => x)));
  for (const hole of inner) {
    let start = 0;
    hole.forEach(([x], index) => {
      if (x > hole[start][0]) start = index;
    });
    const from = hole[start];
    let best = -1;
    let shortest = Number.POSITIVE_INFINITY;
    ring.forEach((to, index) => {
      const far = distance(from, to);
      if (far >= shortest) return;
      // The way must be free of the outline and of every hole, this one included.
      if ([ring, ...inner].some((loop) => loop.some((a, one) => crossing(from, to, a, loop[(one + 1) % loop.length])))) return;
      best = index;
      shortest = far;
    });
    if (best < 0) continue;
    const loop = [...hole.slice(start), ...hole.slice(0, start + 1)];
    ring.splice(best + 1, 0, ...loop, ring[best]);
  }

  const out: Point[] = [];
  const left = ring.map((_, index) => index);
  let guard = left.length * left.length + 10;
  while (left.length > 3 && guard > 0) {
    let ear = -1;
    // Three points on one line add no triangle. The one in the middle goes only when nothing else is left to clip, so that it becomes a corner of the triangles around it.
    let idle = -1;
    for (let at = 0; at < left.length; at += 1) {
      guard -= 1;
      const a = ring[left[(at + left.length - 1) % left.length]];
      const b = ring[left[at]];
      const c = ring[left[(at + 1) % left.length]];
      const turnOf = side(a, b, c);
      if (turnOf <= level) {
        if (idle < 0 && turnOf >= -level && (distance(a, b) < 1e-9 || distance(b, c) < 1e-9 || contained(a, b, c))) idle = at;
        continue;
      }
      const busy = left.some((one) => {
        const p = ring[one];
        if (p === a || p === b || p === c || same(p, a) || same(p, b) || same(p, c)) return false;
        return side(a, b, p) >= -level && side(b, c, p) >= -level && side(c, a, p) >= -level;
      });
      if (busy) continue;
      out.push(a, b, c);
      ear = at;
      break;
    }
    if (ear < 0 && idle < 0) break;
    left.splice(ear < 0 ? idle : ear, 1);
  }
  if (left.length === 3) out.push(ring[left[0]], ring[left[1]], ring[left[2]]);
  return out;
}
/** Whether two lines cross at a point that is an end of neither. */
const crossing = (a: Point, b: Point, c: Point, d: Point): boolean => side(a, b, c) * side(a, b, d) < -1e-12 && side(c, d, a) * side(c, d, b) < -1e-12;
const same = (a: Point, b: Point): boolean => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9;
/** Whether b lies between a and c, for three points on one line. */
const contained = (a: Point, b: Point, c: Point): boolean => (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) >= 0;
