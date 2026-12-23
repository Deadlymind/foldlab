// How far print reaches. Along a crease it laps a hair over the next panel: two
// colours that only touch leave a pale line between them. Past a cut it runs on,
// so that a cut that is a little off leaves no pale edge. It never runs over
// another panel, which has a colour of its own or stays bare for the glue.
import type { Blank } from "./blank";
import { shapeData } from "./lines";
import { type Edge, panelRims } from "./rims";
import { areaOf, boundsOf, distance, type Point, type Rect, type Shape, triangles, turnsRight } from "./shapes";

/** In millimetres. The line that is drawn along a crease is wider than twice this and hides it. */
const lap = 0.1;
/** In radians. The two halves of a corner lap as well. */
const cornerLap = 0.03;
/** The widest step of a round corner, in radians. */
const widest = Math.PI / 8;
const tiny = 1e-6;

const forwards = (shape: Shape): Shape => (turnsRight(shape) ? shape : [...shape].reverse());
const backwards = (shape: Shape): Shape => (turnsRight(shape) ? [...shape].reverse() : shape);
const beyond = ([x, y]: Point, [dx, dy]: Point, by: number): Point => [x + dx * by, y + dy * by];
const apart = (a: Rect, b: Rect): boolean => a.x >= b.x + b.w || b.x >= a.x + a.w || a.y >= b.y + b.h || b.y >= a.y + a.h;

/** An edge of a panel that has its panel on the right, and the step of one millimetre that leaves it there. */
type Side = { from: Point; to: Point; kind: Edge; out: Point };
type Triangle = { shape: Shape; box: Rect };
type Known = { sides: Side[][]; before: Map<string, Side[]>; after: Map<string, Side[]>; triangles: Map<number, Triangle[]>; data: Map<string, string> };

const keyOf = ([x, y]: Point): string => `${Math.round(x * 500)},${Math.round(y * 500)}`;
const known = new WeakMap<Blank, Known>();
function knownOf(blank: Blank): Known {
  const found = known.get(blank);
  if (found) return found;
  const before = new Map<string, Side[]>();
  const after = new Map<string, Side[]>();
  const note = (list: Map<string, Side[]>, point: Point, side: Side) => {
    const key = keyOf(point);
    const there = list.get(key);
    if (there) there.push(side);
    else list.set(key, [side]);
  };
  const sides = panelRims(blank).map((rims) =>
    rims.flatMap(({ points, edges }, loop) => {
      const right = turnsRight(points) === (loop === 0);
      return points.flatMap((point, index): Side[] => {
        const next = points[(index + 1) % points.length];
        const [from, to] = right ? [point, next] : [next, point];
        const long = distance(from, to);
        if (long < tiny) return [];
        const side = { from, to, kind: edges[index], out: [(to[1] - from[1]) / long, (from[0] - to[0]) / long] as const };
        if (side.kind === "cut") {
          note(after, from, side);
          note(before, to, side);
        }
        return [side];
      });
    }),
  );
  const fresh = { sides, before, after, triangles: new Map(), data: new Map() };
  known.set(blank, fresh);
  return fresh;
}

const strip = ({ from, to, out }: Side, by: number): Shape => [beyond(from, out, -lap), beyond(from, out, by), beyond(to, out, by), beyond(to, out, -lap)];

/** How far the cut turns from one edge to the next one. Below zero it turns towards the board. */
const turn = ({ out: [ax, ay] }: Side, { out: [bx, by] }: Side): number => Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
/** Where the cut turns away from the board, it leaves a gap between two strips. Each fills its half of it. */
function corner(blank: Blank, side: Side, by: number, end: boolean): Shape[] {
  const { before, after } = knownOf(blank);
  const at = end ? side.to : side.from;
  const turns = ((end ? after : before).get(keyOf(at)) ?? []).map((other) => (end ? turn(side, other) : turn(other, side))).filter((angle) => angle > tiny);
  if (!turns.length) return [];
  const half = (Math.min(...turns) / 2 + cornerLap) * (end ? 1 : -1);
  const steps = Math.ceil(Math.abs(half) / widest);
  const start = Math.atan2(side.out[1], side.out[0]);
  const arc = Array.from({ length: steps + 1 }, (_, step): Point => {
    const angle = start + (half * step) / steps;
    return beyond(at, [Math.cos(angle), Math.sin(angle)], by);
  });
  return [[at, ...arc]];
}

/** What is left of a shape without corners that point inwards when a triangle is taken away. */
export function without(shape: Shape, triangle: Shape): Shape[] {
  const kept: Shape[] = [];
  const around = forwards(triangle);
  let rest = shape;
  for (let index = 0; index < around.length; index += 1) {
    const [a, b] = [around[index], around[(index + 1) % around.length]];
    const depth = ([x, y]: Point): number => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    const inner: Point[] = [];
    const outer: Point[] = [];
    rest.forEach((point, at) => {
      const next = rest[(at + 1) % rest.length];
      const [here, there] = [depth(point), depth(next)];
      if (here >= 0) inner.push(point);
      if (here <= 0) outer.push(point);
      if (here * there >= 0) return;
      const crossing = beyond(point, [next[0] - point[0], next[1] - point[1]], here / (here - there));
      inner.push(crossing);
      outer.push(crossing);
    });
    // The two do not meet, so nothing has to be taken apart.
    if (areaOf(inner) < tiny) return [shape];
    if (areaOf(outer) > tiny) kept.push(outer);
    rest = inner;
  }
  return kept;
}

function trianglesOf(blank: Blank, index: number): Triangle[] {
  const { triangles: parts } = knownOf(blank);
  const found = parts.get(index);
  if (found) return found;
  const corners = triangles(blank.panels[index].outline, blank.panels[index].holes);
  const list = Array.from({ length: corners.length / 3 }, (_, at) => {
    const shape = corners.slice(3 * at, 3 * at + 3);
    return { shape, box: boundsOf(shape) };
  });
  parts.set(index, list);
  return list;
}

/** Everything that the print of some panels covers. The shapes lie over each other and run the same way round, holes the other way. */
export function inkShapes(blank: Blank, panels: readonly number[], bleed: number): Shape[] {
  const { sides } = knownOf(blank);
  const shapes: Shape[] = [];
  for (const index of panels) {
    const { outline, holes } = blank.panels[index];
    shapes.push(forwards(outline), ...holes.map(backwards));
    for (const side of sides[index]) if (side.kind === "crease") shapes.push(forwards(strip(side, lap)));
  }
  if (bleed <= 0) return shapes;
  const past = panels.flatMap((index) => sides[index].flatMap((side) => (side.kind === "cut" ? [strip(side, bleed), ...corner(blank, side, bleed, false), ...corner(blank, side, bleed, true)] : [])));
  const others = blank.panels.flatMap((_, index) => (panels.includes(index) ? [] : trianglesOf(blank, index)));
  for (const one of past) {
    const box = boundsOf(one);
    const near = others.filter((other) => !apart(box, other.box));
    shapes.push(...near.reduce((left, { shape }) => left.flatMap((piece) => without(piece, shape)), [one]).map(forwards));
  }
  return shapes;
}

/** The same as path data, for the non-zero rule. */
export function inkData(blank: Blank, panels: readonly number[], bleed: number): string {
  const { data } = knownOf(blank);
  const key = `${bleed} ${panels.join()}`;
  const path = data.get(key) ?? inkShapes(blank, panels, bleed).map((shape) => shapeData(shape)).join("");
  data.set(key, path);
  return path;
}
/** The panels that take ink. */
export const inked = (blank: Blank): number[] => blank.panels.flatMap(({ kind }, index) => (kind === "glue" ? [] : [index]));
