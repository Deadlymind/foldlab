// A drawing of a folded blank as plain polygons, back to front. The order comes
// from a tree of planes that splits pieces where they cross, so it is right for
// every pose. It serves small pictures, the first paint and browsers without WebGL.
import type { Blank } from "./blank";
import { add, apply, applyTurn, dot, join, type Mat, minus, radians, turn, unit, type Vec } from "./matrix";
import type { Point } from "./shapes";
import { boundsOf } from "./shapes";

export type View = { yaw: number; pitch: number };

/** Turns the box in front of the viewer: around its upright axis first, then towards the eye. */
export const facing = ({ yaw, pitch }: View): Mat => join(turn([1, 0, 0], radians(pitch)), turn([0, 1, 0], radians(yaw)));

type Edge = "cut" | "crease" | "none";
type Piece = { facet: number; loops: { points: Vec[]; edges: Edge[] }[]; normal: Vec; offset: number };
type Node = { normal: Vec; offset: number; pieces: Piece[]; front?: Node; back?: Node };

const thin = 1e-4;

/** Splits a loop at a plane and keeps the part on the asked side. */
function clip(points: readonly Vec[], edges: readonly Edge[], normal: Vec, offset: number, side: 1 | -1): { points: Vec[]; edges: Edge[] } {
  const out: { points: Vec[]; edges: Edge[] } = { points: [], edges: [] };
  const far = points.map((point) => side * (dot(normal, point) - offset));
  points.forEach((point, index) => {
    const next = (index + 1) % points.length;
    const a = far[index];
    const b = far[next];
    if (a >= 0) {
      out.points.push(point);
      // An edge that leaves here is followed by one along the plane.
      out.edges.push(edges[index]);
    }
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) {
      const at = a / (a - b);
      out.points.push(add(point, minus(points[next], point), at));
      out.edges.push(a > 0 ? "none" : edges[index]);
    } else if (a >= 0 && b < 0 && a === 0) {
      out.edges[out.edges.length - 1] = "none";
    }
  });
  return out;
}

function insert(node: Node | undefined, piece: Piece): Node {
  if (!node) return { normal: piece.normal, offset: piece.offset, pieces: [piece] };
  let above = false;
  let below = false;
  for (const loop of piece.loops) {
    for (const point of loop.points) {
      const far = dot(node.normal, point) - node.offset;
      if (far > thin) above = true;
      else if (far < -thin) below = true;
    }
  }
  if (!above && !below) node.pieces.push(piece);
  else if (!below) node.front = insert(node.front, piece);
  else if (!above) node.back = insert(node.back, piece);
  else {
    const part = (side: 1 | -1): Piece => ({ ...piece, loops: piece.loops.map((loop) => clip(loop.points, loop.edges, node.normal, node.offset, side)).filter((loop) => loop.points.length > 2) });
    const over = part(1);
    const under = part(-1);
    if (over.loops.length) node.front = insert(node.front, over);
    if (under.loops.length) node.back = insert(node.back, under);
  }
  return node;
}

export type Drawn = {
  panel: number;
  facet: number;
  /** Whether the printed side is seen. */
  print: boolean;
  /** How much light falls on it: 1 leaves the colour as it is. */
  light: number;
  /** The outline and any holes, in drawing units. */
  loops: Point[][];
  cuts: [Point, Point][];
  creases: [Point, Point][];
};

export type Drawing = {
  pieces: Drawn[];
  box: { x: number; y: number; w: number; h: number };
  /** Where any other point of the space around the box comes to lie, for lines that are drawn beside it. */
  at: (point: Vec) => Point;
};

/** Light from above on the right. What faces the viewer squarely keeps its exact colour. */
export const lamp = unit([0.36, 0.72, 0.66]);
export const lightOn = (normal: Vec): number => 1 + 0.5 * (Math.max(0, dot(normal, lamp)) - lamp[2]);

/**
 * Draws a pose seen from a direction. `far` is the distance of the eye in
 * multiples of the size of the box; the nearer it is, the stronger the perspective.
 */
export function solid(blank: Blank, pose: readonly Mat[], view: View, far = 3.4): Drawing {
  const look = facing(view);
  const every: Vec[] = [];
  // Edges that a hinge holds together are creases; the rest are cut edges.
  const holds = new Set(blank.joined.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  const edgeKey = ([x1, y1]: Point, [x2, y2]: Point): string => {
    const one = `${x1.toFixed(3)},${y1.toFixed(3)}`;
    const two = `${x2.toFixed(3)},${y2.toFixed(3)}`;
    return one < two ? `${one} ${two}` : `${two} ${one}`;
  };
  const owners = new Map<string, number[]>();
  blank.facets.forEach((facet, index) => {
    facet.outline.forEach((point, at) => {
      const key = edgeKey(point, facet.outline[(at + 1) % facet.outline.length]);
      const list = owners.get(key);
      if (list) list.push(index);
      else owners.set(key, [index]);
    });
  });
  const pieces = blank.facets.map((facet, index): Piece => {
    const mat = join(look, pose[index]);
    const loop = (shape: readonly Point[], outer: boolean) => {
      const points = shape.map(([x, y]) => apply(mat, [x, -y, 0]));
      if (outer) every.push(...points);
      const edges = shape.map((point, at): Edge => {
        const others = outer ? (owners.get(edgeKey(point, shape[(at + 1) % shape.length])) ?? []) : [];
        const other = others.find((one) => one !== index);
        if (other === undefined) return "cut";
        const panel = blank.facets[other].panel;
        if (panel === facet.panel) return "none";
        return holds.has(`${panel}-${facet.panel}`) ? "crease" : "cut";
      });
      return { points, edges };
    };
    const normal = applyTurn(mat, [0, 0, 1]);
    const loops = [loop(facet.outline, true), ...facet.holes.map((hole) => loop(hole, false))];
    return { facet: index, loops, normal, offset: dot(normal, loops[0].points[0]) };
  });

  const middle = centreOf(every);
  const reach = Math.max(...every.map((point) => Math.hypot(...minus(point, middle))), 1);
  const eye: Vec = add(middle, [0, 0, 1], reach * far);
  let tree: Node | undefined;
  // Big pieces first: they split the fewest others.
  const order = [...pieces].sort((a, b) => spanOf(b) - spanOf(a));
  for (const piece of order) tree = insert(tree, piece);

  const out: Drawn[] = [];
  const project = (point: Vec): Point => {
    const near = (reach * far) / (eye[2] - point[2]);
    return [(point[0] - middle[0]) * near, -(point[1] - middle[1]) * near];
  };
  const draw = (piece: Piece) => {
    const print = dot(piece.normal, eye) > piece.offset;
    const drawn: Drawn = { panel: blank.facets[piece.facet].panel, facet: piece.facet, print, light: lightOn(print ? piece.normal : [-piece.normal[0], -piece.normal[1], -piece.normal[2]]), loops: [], cuts: [], creases: [] };
    for (const loop of piece.loops) {
      const points = loop.points.map(project);
      drawn.loops.push(points);
      loop.edges.forEach((edge, index) => {
        if (edge !== "none") drawn[edge === "cut" ? "cuts" : "creases"].push([points[index], points[(index + 1) % points.length]]);
      });
    }
    out.push(drawn);
  };
  const walk = (node: Node | undefined) => {
    if (!node) return;
    const inFront = dot(node.normal, eye) > node.offset;
    walk(inFront ? node.back : node.front);
    node.pieces.forEach(draw);
    walk(inFront ? node.front : node.back);
  };
  walk(tree);
  return { pieces: out, box: boundsOf(out.flatMap((piece) => piece.loops.flat())), at: (point) => project(apply(look, point)) };
}

const spanOf = (piece: Piece): number => {
  const [first, ...rest] = piece.loops[0].points;
  return Math.max(...rest.map((point) => Math.hypot(...minus(point, first))));
};

export function centreOf(points: readonly Vec[]): Vec {
  const low = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const high = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const point of points) {
    for (let axis = 0; axis < 3; axis += 1) {
      low[axis] = Math.min(low[axis], point[axis]);
      high[axis] = Math.max(high[axis], point[axis]);
    }
  }
  return [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
}
