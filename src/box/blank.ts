// A blank is the flat piece of board that a box is folded from. It is made of
// panels that hang on each other by creases. `pose(t)` says where every rigid
// piece is when the box is folded so far: 0 is flat, 1 is closed.
//
// Board folds about its middle: the outer paper stretches, the inner one gives
// way. So every piece stands for the middle layer of its board, which lies at
// z = 0 before anything is folded. The print is half a thickness above it, the
// bare side half a thickness below. Two walls whose creases are 60 mm apart
// therefore measure 60 mm and one thickness from outside.
import { add, apply, join, type Mat, move, radians, turnAbout, unit, type Vec } from "./matrix";
import { boundsOf, clamp, type Point, type Rect, type Shape } from "./shapes";

/** The size of the closed box in millimetres, measured from outside, and how thick the board is. */
export type Measures = { w: number; d: number; h: number; board: number };
export type Measure = "w" | "d" | "h";

/** What people call a part of the box: the front, the lid, the glue flap. */
export type Panel = {
  id: string;
  /** English name, looked up in the dictionary where it is shown. */
  name: string;
  outline: Shape;
  holes: readonly Shape[];
  /** Walls carry the main print, flaps may, the glue flap must stay bare. */
  kind: "wall" | "flap" | "glue";
  /** The part of the panel that print is laid out on. */
  face: Rect;
};

/** A piece that stays flat while the box folds. A curved panel has many of them. */
export type Facet = { panel: number; outline: Shape; holes: readonly Shape[] };

/** A moment in the folding, and what to do with one's hands then. */
export type Step = { until: number; text: string };

/** A measure as it is written on a drawing: a line beside the part it measures, on the side that has room. */
export type Ruler = {
  measure: Measure;
  from: Point;
  to: Point;
  side: "top" | "bottom" | "left" | "right";
  /** How far flaps reach out on that side. The line is drawn beyond them. */
  clear?: number;
};

export type Blank = {
  /** How thick the board is. */
  board: number;
  panels: readonly Panel[];
  facets: readonly Facet[];
  /** Pairs of panels that hold together along the edge they share. Everything else is cut apart. */
  joined: readonly (readonly [number, number])[];
  pose: (t: number) => Mat[];
  steps: readonly Step[];
  rulers: readonly Ruler[];
  /** The walls that stand in one row, for print that runs around the corners. */
  around?: { rect: Rect; panels: readonly number[] };
  /** From where the closed box looks best, in degrees. */
  view: { yaw: number; pitch: number };
  bounds: Rect;
};

const smooth = (x: number): number => x * x * (3 - 2 * x);
/** Goes from 0 to 1 between two moments, gently at both ends. */
export const during = (t: number, from: number, to: number): number => smooth(clamp((t - from) / (to - from), 0, 1));

/**
 * The angle of a tuck-in tab for the angle of its lid. It bends a little too
 * far, then hangs straight down while the lid comes down the last stretch, so
 * it slides in behind the wall instead of passing through it. How far is too
 * far depends on how long the tab is compared with the lid.
 */
export const tuck = (lid: number, over: number): number => Math.min(lid * 2.6, 90 + Math.min(90 - lid, over));
export const overbend = (tab: number, lid: number): number => (Math.asin(Math.min(0.9, tab / lid)) * 180) / Math.PI + 2;

/** What two parts that slide past each other keep between them. */
export const air = (board: number): number => 0.2 + board * 0.1;

/** A point in the middle of the board, in space, before anything is folded: y points up there. */
export const flat = ([x, y]: Point): Vec => [x, -y, 0];

export type Part = {
  id: string;
  name: string;
  outline: Shape;
  holes?: readonly Shape[];
  kind?: Panel["kind"];
  face?: Rect;
  /** The panel it hangs on, and the crease between them. */
  on?: string;
  hinge?: readonly [Point, Point];
  /** Degrees at a moment, away from the printed side. */
  fold?: (t: number) => number;
  /** For a part that hangs on nothing: how it turns from lying flat to standing as part of the box. */
  stand?: (t: number) => Mat;
  /** For parts that move in their own way: where they are, given the parts before them. */
  place?: (t: number, placed: (id: string) => Mat) => Mat;
};

type Rest = { board: number; also?: readonly (readonly [string, string])[]; around?: readonly string[]; steps: readonly Step[]; rulers: readonly Ruler[]; view: Blank["view"] };

/** The motion of one hinge. */
function hinge([from, to]: readonly [Point, Point], outline: Shape): (degrees: number) => Mat {
  const a = flat(from);
  const axis = unit(add(flat(to), a, -1));
  // Whichever way the crease was written down, a positive angle folds the part away from the print.
  let heavy = 0;
  for (const point of outline) {
    const p = add(flat(point), a, -1);
    const lift = axis[0] * p[1] - axis[1] * p[0];
    if (Math.abs(lift) > Math.abs(heavy)) heavy = lift;
  }
  const way = heavy > 0 ? -1 : 1;
  return (degrees) => turnAbout(a, axis, way * radians(degrees));
}

/** Builds a blank from parts that hang on each other. A part comes after the one it hangs on. */
export function assemble(parts: readonly Part[], { board, also = [], around, steps, rulers, view }: Rest): Blank {
  const at = new Map(parts.map((part, index) => [part.id, index]));
  const indexOf = (id: string): number => {
    const index = at.get(id);
    if (index === undefined) throw new Error(`There is no panel called ${id}.`);
    return index;
  };
  const bounds = boundsOf(parts.flatMap((part) => part.outline));
  const centre = move(-(bounds.x + bounds.w / 2), bounds.y + bounds.h / 2, 0);
  const hinges = parts.map((part) => (part.hinge ? hinge(part.hinge, part.outline) : undefined));
  return {
    board,
    panels: parts.map((part) => ({ id: part.id, name: part.name, outline: part.outline, holes: part.holes ?? [], kind: part.kind ?? "wall", face: part.face ?? boundsOf(part.outline) })),
    facets: parts.map((part, index) => ({ panel: index, outline: part.outline, holes: part.holes ?? [] })),
    joined: [...parts.flatMap((part, index) => (part.on ? [[indexOf(part.on), index] as const] : [])), ...also.map(([a, b]) => [indexOf(a), indexOf(b)] as const)],
    pose: (t) => {
      const out: Mat[] = [];
      parts.forEach((part, index) => {
        const base = part.on ? out[indexOf(part.on)] : part.stand ? join(centre, part.stand(t)) : centre;
        const turn = hinges[index];
        const degrees = part.fold?.(t) ?? 0;
        out.push(part.place ? part.place(t, (id) => out[indexOf(id)]) : turn && degrees ? join(base, turn(degrees)) : base);
      });
      return out;
    },
    around: around && { rect: boundsOf(around.flatMap((id) => parts[indexOf(id)].outline)), panels: around.map(indexOf) },
    steps,
    rulers,
    view,
    bounds,
  };
}

/** Every corner of every piece on both sides of the board, in space. */
export function corners(blank: Blank, pose: readonly Mat[]): Vec[] {
  const half = blank.board / 2;
  return blank.facets.flatMap((facet, index) => facet.outline.flatMap(([x, y]) => [apply(pose[index], [x, -y, half]), apply(pose[index], [x, -y, -half])]));
}
