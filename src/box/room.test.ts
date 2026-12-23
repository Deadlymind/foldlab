// The room inside is measured in the folded box itself: from its middle, how
// far is it to the board in every direction? Rays are sent out from the whole
// cross-section, so that tabs and flaps beside the middle are found as well.
import { describe, expect, it } from "vitest";
import type { Blank, Measure, Measures } from "./blank";
import { apply, applyTurn, dot, minus, undo, type Vec } from "./matrix";
import { closedSize, roomIn } from "./room";
import { contains } from "./shapes";
import { type StructureId, structureOf, structures } from "./structures";

/** The distance from a point to the first piece of board in a direction. */
function clear(blank: Blank, from: Vec, way: Vec): number {
  let nearest = Number.POSITIVE_INFINITY;
  blank.pose(1).forEach((mat, index) => {
    const normal = applyTurn(mat, [0, 0, 1]);
    const slope = dot(way, normal);
    if (Math.abs(slope) < 1e-6) return;
    // Print on one side, bare board on the other: both can be what one bumps into. The middle layer lies between them.
    for (const depth of [blank.board / 2, -blank.board / 2]) {
      const far = dot(minus(apply(mat, [0, 0, depth]), from), normal) / slope;
      if (far <= 0 || far >= nearest) continue;
      const [x, y] = apply(undo(mat), [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far]);
      const { outline, holes } = blank.facets[index];
      if (contains(outline, [x, -y]) && !holes.some((hole) => contains(hole, [x, -y]))) nearest = far;
    }
  });
  return nearest;
}

/** Between which places the walls of the closed box stand, to the side, up and towards the viewer. */
function between(blank: Blank, ids: readonly string[]): (readonly [number, number])[] {
  const pose = blank.pose(1);
  const points = blank.facets.flatMap((facet, index) => (ids.includes(blank.panels[facet.panel].id) ? facet.outline.map(([x, y]) => apply(pose[index], [x, -y, 0])) : []));
  return [0, 1, 2].map((axis) => [Math.min(...points.map((point) => point[axis])), Math.max(...points.map((point) => point[axis]))] as const);
}

const sizes: Pick<Measures, Measure>[] = [{ w: 120, d: 80, h: 70 }, { w: 200, d: 90, h: 60 }];
const walls: Partial<Record<StructureId, readonly string[]>> = { pillow: ["front", "back"], mailer: ["front", "back", "left-side", "right-side"] };
/** Which way a measure runs in the closed box. A pillow box lies on its back. */
const ways = (id: StructureId): Record<Measure, 0 | 1 | 2> => (id === "pillow" ? { w: 0, d: 1, h: 2 } : { w: 0, h: 1, d: 2 });

describe("the size of the closed box", () => {
  const sizeOf = (id: StructureId, measures: Measures) => closedSize(structureOf(id).build(measures));
  it("is the one that was typed in, where nothing stands out", () => {
    for (const id of ["carton", "open", "mailer", "sleeve"] as const) {
      const { w, d, h } = sizeOf(id, { w: 180, d: 90, h: 70, board: 2 });
      expect(w, id).toBeCloseTo(180, 6);
      expect(d, id).toBeCloseTo(90, 6);
      expect(h, id).toBeCloseTo(70, 6);
    }
  });
  it("counts the lid over a tray", () => {
    const { w, d, h } = sizeOf("tray", { w: 200, d: 150, h: 50, board: 2 });
    // On each side 0.7 mm of air and a wall of 2 mm, in front and behind the glued tabs of the lid too, and on top its board.
    expect(w).toBeCloseTo(200 + 2 * 2.7, 6);
    expect(d).toBeCloseTo(150 + 2 * 4.7, 6);
    expect(h).toBeCloseTo(52, 6);
  });
  it("counts the roof and the handle", () => {
    const { w, d, h } = sizeOf("gable", { w: 110, d: 70, h: 74, board: 0.5 });
    // The roof leans in by 48 degrees over 34.45 mm: from the middle of the wall to the middle of the handle, which stands 0.3 mm beside the middle of the box.
    const roof = 34.45 / Math.tan((48 * Math.PI) / 180);
    // The handle is 0.3 times as high as the walls are wide from crease to crease.
    expect(h).toBeCloseTo(74 + roof + 0.3 * 109.5, 2);
    expect(w).toBeCloseTo(110, 6);
    expect(d).toBeCloseTo(70, 6);
  });
});

describe("the room inside", () => {
  for (const { id, build, range } of structures) {
    for (const board of [0.4, 1.5, 3]) {
      for (const size of sizes) {
        it(`is what a ${id} of ${size.w} mm in ${board} mm board leaves free`, () => {
          const measures = { ...size, board };
          if (id === "pillow") measures.d = Math.min(30, range("d", measures)[1]);
          const blank = build(measures);
          const stand = between(blank, walls[id] ?? ["front", "back", "left", "right"]);
          const middle = stand.map(([low, high]) => (low + high) / 2);
          const room = roomIn(id, measures);
          const way = ways(id);
          // Curved ends leave most room in the middle, and that is what the app speaks of. Everywhere else the whole cross-section counts.
          const shares = room.where === "middle" ? [0.004] : [-0.94, -0.7, -0.35, 0.02, 0.35, 0.7, 0.94];
          for (const measure of ["w", "d", "h"] as const) {
            const axis = way[measure];
            // Open at both ends: as long as its walls. The triangles in the roof of the gable box are not looked at, the app says "up to the roof".
            if ((id === "sleeve" && measure === "h") || (id === "pillow" && measure === "w")) {
              expect(room[measure]).toBeCloseTo(measures[measure], 6);
              continue;
            }
            const topless = measure === "h" && (id === "open" || id === "gable");
            const [one, two] = (["w", "d", "h"] as const).filter((other) => other !== measure);
            const free = [1, -1].map((sign) => {
              if (topless && sign > 0) return stand[1][1] - middle[1];
              const towards: Vec = [0, 1, 2].map((index) => (index === axis ? sign : 0)) as [number, number, number];
              return Math.min(
                ...shares.flatMap((a) =>
                  shares.map((b) => {
                    const from = [...middle] as [number, number, number];
                    from[way[one]] += (a * room[one]) / 2;
                    from[way[two]] += (b * room[two]) / 2;
                    return clear(blank, from, towards);
                  }),
                ),
              );
            });
            const found = free[0] + free[1];
            // Never more than there is, and no more than a hair less.
            expect(found, `${measure} of ${id}`).toBeGreaterThanOrEqual(room[measure] - 0.01);
            expect(found, `${measure} of ${id}`).toBeLessThanOrEqual(room[measure] + 0.05);
          }
        });
      }
    }
  }
});
