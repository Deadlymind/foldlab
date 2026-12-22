// The room inside is measured in the folded box itself: from its middle, how
// far is it to the board in every direction?
import { describe, expect, it } from "vitest";
import type { Blank, Measures } from "./blank";
import { applyTurn, dot, minus, undo, type Vec, apply } from "./matrix";
import { roomIn } from "./room";
import { contains } from "./shapes";
import { structures } from "./structures";

/** The distance from a point to the inner side of the first piece of board in a direction. */
function clear(blank: Blank, from: Vec, way: Vec, board: number): number {
  let nearest = Number.POSITIVE_INFINITY;
  blank.pose(1).forEach((mat, index) => {
    const normal = applyTurn(mat, [0, 0, 1]);
    const slope = dot(way, normal);
    if (Math.abs(slope) < 1e-6) return;
    // Print on one side, bare board on the other: both can be what one bumps into.
    for (const depth of [0, -board]) {
      const far = dot(minus(apply(mat, [0, 0, depth]), from), normal) / slope;
      if (far <= 0 || far >= nearest) continue;
      const [x, y] = apply(undo(mat), [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far]);
      const { outline, holes } = blank.facets[index];
      if (contains(outline, [x, -y]) && !holes.some((hole) => contains(hole, [x, -y]))) nearest = far;
    }
  });
  return nearest;
}

/** The middle of the walls of the closed box. */
function middleOf(blank: Blank, ids: readonly string[]): Vec {
  const pose = blank.pose(1);
  const points = blank.facets.flatMap((facet, index) => (ids.includes(blank.panels[facet.panel].id) ? facet.outline.map(([x, y]) => apply(pose[index], [x, -y, 0])) : []));
  const mid = (axis: 0 | 1 | 2) => (Math.min(...points.map((point) => point[axis])) + Math.max(...points.map((point) => point[axis]))) / 2;
  return [mid(0), mid(1), mid(2)];
}

const sizes: Pick<Measures, "w" | "d" | "h">[] = [{ w: 120, d: 80, h: 70 }, { w: 200, d: 90, h: 60 }];
const walls: Record<string, readonly string[]> = { pillow: ["front", "back"], mailer: ["front", "back", "left-side", "right-side"], default: ["front", "back", "left", "right"] };

describe("the room inside", () => {
  for (const { id, build, range } of structures) {
    for (const board of [0.4, 1.5]) {
      for (const size of sizes) {
        it(`is what a ${id} of ${size.w} mm in ${board} mm board leaves free`, () => {
          const measures = { ...size, board };
          if (id === "pillow") Object.assign(measures, { d: Math.min(30, range("d", measures)[1]) });
          const blank = build(measures);
          const middle = middleOf(blank, walls[id] ?? walls.default);
          const room = roomIn(id, measures);
          const across = (way: Vec) => clear(blank, middle, way, board) + clear(blank, middle, [-way[0], -way[1], -way[2]], board);
          const found = { w: across([1, 0, 0]), h: across([0, 1, 0]), d: across([0, 0, 1]) };
          // A pillow box lies on its back, so its depth is up and its height is towards the viewer.
          const free = id === "pillow" ? { w: found.w, d: found.h, h: found.d } : found;
          for (const measure of ["w", "d", "h"] as const) {
            const open = (id === "open" && measure === "h") || (id === "sleeve" && measure === "h") || (id === "gable" && measure === "h") || (id === "pillow" && measure === "w");
            if (open) continue;
            // Never more than there is. Less by a few thicknesses at most, where a flap or tab stands beside the middle.
            expect(free[measure], `${measure} of ${id}`).toBeGreaterThanOrEqual(room[measure] - 0.05);
            expect(free[measure], `${measure} of ${id}`).toBeLessThanOrEqual(room[measure] + 4 * board + 3);
          }
        });
      }
    }
  }
});
