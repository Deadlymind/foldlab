import { describe, expect, it } from "vitest";
import { type Blank, corners, flat, type Measures } from "./blank";
import { shared } from "./lines";
import { add, apply, applyTurn, dot, type Mat, minus, size, type Vec } from "./matrix";
import { areaOf, contains, distance, type Point } from "./shapes";
import { fitted, type StructureId, structures } from "./structures";

/** The sample size, and sizes that are awkward: thick board, very flat, very slim, very small. */
const sizes: Record<StructureId, Measures[]> = {
  carton: [{ w: 62, d: 34, h: 88, board: 0.5 }, { w: 180, d: 60, h: 40, board: 1.5 }, { w: 25, d: 60, h: 120, board: 0.4 }, { w: 15, d: 15, h: 15, board: 0.3 }],
  open: [{ w: 74, d: 74, h: 92, board: 0.5 }, { w: 200, d: 40, h: 30, board: 1.5 }],
  sleeve: [{ w: 86, d: 30, h: 58, board: 0.5 }, { w: 40, d: 120, h: 20, board: 1.5 }],
  mailer: [{ w: 150, d: 100, h: 42, board: 1.5 }, { w: 400, d: 300, h: 100, board: 3 }, { w: 80, d: 60, h: 90, board: 1 }, { w: 220, d: 160, h: 25, board: 1.5 }],
  tray: [{ w: 90, d: 90, h: 36, board: 0.5 }, { w: 300, d: 200, h: 60, board: 2 }, { w: 50, d: 140, h: 100, board: 0.6 }],
  pillow: [{ w: 78, d: 26, h: 112, board: 0.4 }, { w: 200, d: 40, h: 90, board: 0.6 }, { w: 60, d: 22, h: 60, board: 0.3 }],
  gable: [{ w: 110, d: 70, h: 74, board: 0.5 }, { w: 200, d: 200, h: 100, board: 1.5 }, { w: 160, d: 40, h: 60, board: 0.5 }],
};
const cases = structures.flatMap(({ id, build }) => sizes[id].map((measures) => ({ id, name: `${id} ${measures.w} × ${measures.d} × ${measures.h}, board ${measures.board}`, measures: fitted(id, measures), build })));
const moments = Array.from({ length: 81 }, (_, index) => index / 80);

const nameOf = (blank: Blank, facet: number): string => blank.panels[blank.facets[facet].panel].id;
const normal = (mat: Mat): Vec => applyTurn(mat, [0, 0, 1]);

/** How deep the edge of one piece goes through the face of another, in millimetres. */
function pierced(blank: Blank, pose: readonly Mat[], one: number, two: number): number {
  const up = normal(pose[two]);
  const level = dot(up, apply(pose[two], flat(blank.facets[two].outline[0])));
  const { outline, holes } = blank.facets[two];
  const mat = pose[two];
  const shape = blank.facets[one].outline.map((point) => apply(pose[one], flat(point)));
  let deepest = 0;
  shape.forEach((a, index) => {
    const b = shape[(index + 1) % shape.length];
    const over = dot(up, a) - level;
    const under = dot(up, b) - level;
    if (over * under >= 0) return;
    const at = add(a, minus(b, a), over / (over - under));
    // Back into the flat plane of the second piece.
    const local = minus(at, [mat[12], mat[13], mat[14]]);
    const point: Point = [dot(local, [mat[0], mat[1], mat[2]]), -dot(local, [mat[4], mat[5], mat[6]])];
    if (!contains(outline, point) || holes.some((hole) => contains(hole, point))) return;
    const rim = Math.min(...[outline, ...holes].flatMap((loop) => loop.map((p, i) => toSegment(point, p, loop[(i + 1) % loop.length]))));
    deepest = Math.max(deepest, Math.min(Math.abs(over), Math.abs(under), rim));
  });
  return deepest;
}
function toSegment(p: Point, a: Point, b: Point): number {
  const length = distance(a, b) ** 2;
  const at = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / length)) : 0;
  return Math.hypot(p[0] - a[0] - at * (b[0] - a[0]), p[1] - a[1] - at * (b[1] - a[1]));
}

describe.each(cases)("$name", ({ id, measures, build }) => {
  const blank = build(measures);

  it("lies flat at the start, exactly as the pattern is drawn", () => {
    const { x, y, w, h } = blank.bounds;
    const pose = blank.pose(0);
    blank.facets.forEach((facet, index) => {
      for (const point of facet.outline) {
        const at = apply(pose[index], flat(point));
        expect(size(minus(at, [point[0] - x - w / 2, -(point[1] - y - h / 2), 0]))).toBeLessThan(1e-6);
      }
    });
  });

  it("only turns and moves its pieces, and never bends or stretches them", () => {
    let bent = 0;
    for (const t of moments) {
      for (const mat of blank.pose(t)) {
        const axes: Vec[] = [[mat[0], mat[1], mat[2]], [mat[4], mat[5], mat[6]], [mat[8], mat[9], mat[10]]];
        axes.forEach((axis, index) => {
          bent = Math.max(bent, Math.abs(size(axis) - 1), Math.abs(dot(axis, axes[(index + 1) % 3])));
        });
      }
    }
    expect(bent).toBeLessThan(1e-6);
  });

  it("holds together at every crease while it folds", () => {
    // A crease is a line that both panels keep. Only where board lies folded onto itself, in the roof of the gable box and at the sides of the pillow box, it is set apart by its own thickness, and by a glue flap in between.
    const slack = 0.001 + measures.board * (id === "gable" ? 2.05 : id === "pillow" ? 1.05 : 0);
    const joined = new Set(blank.joined.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
    const edges = blank.facets.map(({ outline }) => outline.map((point, index) => [point, outline[(index + 1) % outline.length]] as const));
    // Both ends of every stretch that two pieces have in common.
    const common: [number, Point, number][] = [];
    blank.facets.forEach((a, one) => {
      blank.facets.forEach((b, two) => {
        if (two <= one || (a.panel !== b.panel && !joined.has(`${a.panel}-${b.panel}`))) return;
        // The strips of a curved flap only meet again when the flap is fully open or fully closed.
        if (a.panel === b.panel && blank.panels[a.panel].kind === "flap") return;
        for (const edge of edges[one]) for (const other of edges[two]) {
          const both = shared(edge, other);
          if (both) common.push([one, both.start, two], [one, both.end, two]);
        }
      });
    });
    // One crease for every pair at least.
    expect(common.length).toBeGreaterThanOrEqual(blank.joined.length * 2);
    let worst = { gap: 0, where: "" };
    for (const t of moments) {
      const pose = blank.pose(t);
      for (const [one, point, two] of common) {
        const gap = size(minus(apply(pose[one], flat(point)), apply(pose[two], flat(point))));
        if (gap > worst.gap) worst = { gap, where: `${nameOf(blank, one)} and ${nameOf(blank, two)} at ${t}` };
      }
    }
    expect(worst.gap, worst.where).toBeLessThan(slack);
  });

  it("never passes one part through another", () => {
    // The middle layers are looked at here. In the roof of the gable box board lies folded onto itself, so the pieces that meet at a sharp crease run into each other there.
    const allowed = 0.25 + (id === "gable" ? 0.75 * measures.board : 0);
    let worst = { depth: 0, where: "" };
    for (const t of moments) {
      const pose = blank.pose(t);
      const boxes = blank.facets.map((facet, index) => reach(facet.outline.map((point) => apply(pose[index], flat(point)))));
      for (let one = 0; one < blank.facets.length; one += 1) {
        for (let two = 0; two < blank.facets.length; two += 1) {
          if (one === two || blank.facets[one].panel === blank.facets[two].panel || !near(boxes[one], boxes[two])) continue;
          const depth = pierced(blank, pose, one, two);
          if (depth > worst.depth) worst = { depth, where: `${nameOf(blank, one)} through ${nameOf(blank, two)} at ${t}` };
        }
      }
    }
    expect(worst.depth, worst.where).toBeLessThan(allowed);
  });

  it("moves without jumps", () => {
    const span = Math.max(blank.bounds.w, blank.bounds.h);
    let before = corners(blank, blank.pose(0));
    let largest = { step: 0, at: 0 };
    for (let t = 1; t <= 400; t += 1) {
      const now = corners(blank, blank.pose(t / 400));
      now.forEach((point, index) => {
        const step = size(minus(point, before[index]));
        if (step > largest.step) largest = { step, at: t / 400 };
      });
      before = now;
    }
    expect(largest.step, `at ${largest.at}`).toBeLessThan(span * 0.045);
  });

  it("is drawn without panels that overlap on the sheet", () => {
    blank.panels.forEach((one, a) => {
      blank.panels.forEach((two, b) => {
        if (a === b) return;
        for (const point of one.outline) {
          const inside = contains(two.outline, point) && Math.min(...two.outline.map((p, i) => toSegment(point, p, two.outline[(i + 1) % two.outline.length]))) > 0.02;
          expect(inside, `${one.id} on ${two.id}`).toBe(false);
        }
      });
      expect(areaOf(one.outline, one.holes)).toBeGreaterThan(1);
    });
  });
});

function reach(points: readonly Vec[]): { low: number[]; high: number[] } {
  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const point of points) point.forEach((value, axis) => {
    low[axis] = Math.min(low[axis], value);
    high[axis] = Math.max(high[axis], value);
  });
  return { low, high };
}
const near = (a: ReturnType<typeof reach>, b: ReturnType<typeof reach>): boolean => a.low.every((low, axis) => low <= b.high[axis] && b.low[axis] <= a.high[axis]);
