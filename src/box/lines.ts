// The lines a blank is cut and creased along, worked out from its panels alone:
// an edge that two joined panels share is a crease, every other edge is a cut.
// Where two panels only touch, the board is cut once, not twice.
import type { Blank } from "./blank";
import { areaOf, boundsOf, distance, type Point, type Shape } from "./shapes";

export type Path = { points: readonly Point[]; closed: boolean };
export type Lines = { cut: readonly Path[]; crease: readonly Path[] };
export type Segment = readonly [Point, Point];

const near = 1e-4;
const dotOf = (a: Point, b: Point, p: Point): number => (b[0] - a[0]) * (p[0] - a[0]) + (b[1] - a[1]) * (p[1] - a[1]);
const offLine = (a: Point, b: Point, p: Point, length: number): number => Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / length;

/** The part that two edges have in common, as positions along the first one. */
export function shared(a: Segment, b: Segment): { from: number; to: number; start: Point; end: Point } | undefined {
  const length = distance(a[0], a[1]);
  if (length < near || offLine(a[0], a[1], b[0], length) > near || offLine(a[0], a[1], b[1], length) > near) return undefined;
  const at = (p: Point): number => dotOf(a[0], a[1], p) / length;
  let [s, e] = [
    { at: at(b[0]), point: b[0] },
    { at: at(b[1]), point: b[1] },
  ];
  if (s.at > e.at) [s, e] = [e, s];
  // Take over the corners as they were written down, so that ends meet exactly.
  if (s.at < near) s = { at: 0, point: a[0] };
  if (e.at > length - near) e = { at: length, point: a[1] };
  return e.at - s.at > near ? { from: s.at, to: e.at, start: s.point, end: e.point } : undefined;
}

const keyOf = ([x, y]: Point): string => `${Math.round(x * 2000)},${Math.round(y * 2000)}`;

/** Joins loose segments into long paths, so a cutter lifts its knife as seldom as possible. */
export function chain(segments: readonly Segment[]): Path[] {
  const ends = new Map<string, { index: number; end: 0 | 1 }[]>();
  segments.forEach((segment, index) => {
    for (const end of [0, 1] as const) {
      const key = keyOf(segment[end]);
      const list = ends.get(key);
      if (list) list.push({ index, end });
      else ends.set(key, [{ index, end }]);
    }
  });
  const used = new Set<number>();
  const heading = (from: Point, to: Point): number => Math.atan2(to[1] - from[1], to[0] - from[0]);
  const walk = (index: number, end: 0 | 1): Point[] => {
    const first = segments[index];
    const points: Point[] = [first[end], first[end ? 0 : 1]];
    used.add(index);
    for (;;) {
      const last = points[points.length - 1];
      const way = heading(points[points.length - 2], last);
      let next: { index: number; end: 0 | 1 } | undefined;
      let straightest = Number.POSITIVE_INFINITY;
      for (const option of ends.get(keyOf(last)) ?? []) {
        if (used.has(option.index)) continue;
        const [a, b] = option.end ? [segments[option.index][1], segments[option.index][0]] : segments[option.index];
        const bend = Math.abs(((heading(a, b) - way + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
        if (bend < straightest) {
          straightest = bend;
          next = option;
        }
      }
      if (!next) return points;
      used.add(next.index);
      points.push(segments[next.index][next.end ? 0 : 1]);
    }
  };
  const paths: Path[] = [];
  const add = (points: Point[]) => {
    const closed = points.length > 3 && keyOf(points[0]) === keyOf(points[points.length - 1]);
    paths.push({ points: straightened(closed ? points.slice(0, -1) : points, closed), closed });
  };
  // Start where lines end; what is left over are loops.
  for (const list of ends.values()) {
    if (list.length % 2 === 0) continue;
    const free = list.find(({ index }) => !used.has(index));
    if (free) add(walk(free.index, free.end));
  }
  segments.forEach((_, index) => {
    if (!used.has(index)) add(walk(index, 0));
  });
  return paths;
}

/** Leaves out points in the middle of a straight stretch. */
function straightened(points: readonly Point[], closed: boolean): Point[] {
  return points.filter((point, index) => {
    if (!closed && (index === 0 || index === points.length - 1)) return true;
    const before = points[(index + points.length - 1) % points.length];
    const after = points[(index + 1) % points.length];
    const length = distance(before, after);
    return length < near || offLine(before, after, point, length) > 1e-5 || dotOf(point, before, after) > 0;
  });
}

const edgesOf = (shape: Shape): Segment[] => shape.map((point, index): Segment => [point, shape[(index + 1) % shape.length]]).filter(([a, b]) => distance(a, b) > near);

export function linesOf(blank: Blank): Lines {
  const joined = new Set(blank.joined.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  const panels = blank.panels.map((panel) => ({ edges: edgesOf(panel.outline), box: boundsOf(panel.outline) }));
  /** For every edge of every panel, the stretches another panel shares. */
  const taken = panels.map((panel) => panel.edges.map((): { from: number; to: number; start: Point; end: Point }[] => []));
  const cut: Segment[] = [];
  const crease: Segment[] = [];
  for (let one = 0; one < panels.length; one += 1) {
    for (let two = one + 1; two < panels.length; two += 1) {
      const a = panels[one].box;
      const b = panels[two].box;
      if (a.x > b.x + b.w + near || b.x > a.x + a.w + near || a.y > b.y + b.h + near || b.y > a.y + a.h + near) continue;
      const holds = joined.has(`${one}-${two}`);
      panels[one].edges.forEach((edge, index) => {
        panels[two].edges.forEach((other, place) => {
          const common = shared(edge, other);
          if (!common) return;
          taken[one][index].push(common);
          const back = shared(other, edge);
          if (back) taken[two][place].push(back);
          (holds ? crease : cut).push([common.start, common.end]);
        });
      });
    }
  }
  panels.forEach((panel, one) => {
    panel.edges.forEach(([start, end], index) => {
      let at = 0;
      let from = start;
      for (const stretch of taken[one][index].sort((a, b) => a.from - b.from)) {
        if (stretch.from - at > near) cut.push([from, stretch.start]);
        if (stretch.to > at) {
          at = stretch.to;
          from = stretch.end;
        }
      }
      if (distance(start, end) - at > near) cut.push([from, end]);
    });
  });
  for (const panel of blank.panels) for (const hole of panel.holes) cut.push(...edgesOf(hole));
  return { cut: chain(cut), crease: chain(crease) };
}

/** The same path a little to one side, or to the other one below zero. */
export function beside({ points, closed }: Path, by: number): Path {
  const last = points.length - 1;
  const across = (a: Point, b: Point): Point => [(b[1] - a[1]) / distance(a, b), (a[0] - b[0]) / distance(a, b)];
  const moved = points.map((point, index): Point => {
    const here = index || closed ? across(points[index ? index - 1 : last], point) : across(point, points[1]);
    const next = index < last || closed ? across(point, points[index < last ? index + 1 : 0]) : here;
    const [x, y] = [here[0] + next[0], here[1] + next[1]];
    const reach = (2 * by) / (x * x + y * y);
    return [point[0] + x * reach, point[1] + y * reach];
  });
  return { points: moved, closed };
}

/** Millimetres along a set of paths. */
export const lengthOf = (paths: readonly Path[]): number =>
  paths.reduce((sum, { points, closed }) => sum + points.reduce((part, point, index) => (index || closed ? part + distance(points[(index + points.length - 1) % points.length], point) : part), 0), 0);

/** Square millimetres of board in the blank. */
export const boardOf = (blank: Blank): number => blank.panels.reduce((sum, panel) => sum + areaOf(panel.outline, panel.holes), 0);

const short = (value: number): string => String(Math.round(value * 1000) / 1000);
/** A path for an SVG `d` attribute or a canvas Path2D. */
export const pathData = (paths: readonly Path[]): string => paths.map(({ points, closed }) => `M${points.map(([x, y]) => `${short(x)} ${short(y)}`).join("L")}${closed ? "Z" : ""}`).join("");
export const shapeData = (shape: Shape, holes: readonly Shape[] = []): string => pathData([shape, ...holes].map((points) => ({ points, closed: true })));
