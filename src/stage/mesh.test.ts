// What the graphics card draws has to be the box that the pattern makes.
import { describe, expect, it } from "vitest";
import type { Blank, Measures } from "@/box/blank";
import { boardOf } from "@/box/lines";
import { apply, cross, minus, size, type Vec } from "@/box/matrix";
import { type StructureId, structures } from "@/box/structures";
import { lidded } from "@/box/structures/tray";
import { meshOf } from "./mesh";

const boards: Record<StructureId, readonly number[]> = { carton: [0.5, 3], open: [0.5, 3], sleeve: [0.5, 3], mailer: [1.5, 3], tray: [0.5, 2], pillow: [0.4], gable: [0.5, 1.5] };
const cases = structures.flatMap(({ id, sample, build }) => boards[id].map((board) => ({ id, name: `${id} in ${board} mm`, measures: { ...sample, board } satisfies Measures, blank: build({ ...sample, board }) })));

/** The triangles in space at a moment of the folding, and the side of the board that each belongs to. */
function posed(blank: Blank, t: number): { points: readonly [Vec, Vec, Vec]; side: number }[] {
  const { pieces, corners, board } = meshOf(blank);
  const pose = blank.pose(t);
  const point = (at: number): Vec => apply(pose[pieces[at]], [corners[6 * at], corners[6 * at + 1], corners[6 * at + 2]]);
  return Array.from({ length: pieces.length / 3 }, (_, index) => ({ points: [point(3 * index), point(3 * index + 1), point(3 * index + 2)] as const, side: board[12 * index + 2] }));
}
const areaOf = ([a, b, c]: readonly [Vec, Vec, Vec]): number => size(cross(minus(b, a), minus(c, a))) / 2;

describe.each(cases)("the board of a $name", ({ id, blank, measures }) => {
  it("shows the whole blank on both sides while it lies flat", () => {
    const flat = posed(blank, 0);
    for (const side of [0, 1]) {
      const area = flat.reduce((sum, one) => (one.side === side ? sum + areaOf(one.points) : sum), 0);
      expect(area).toBeCloseTo(boardOf(blank), 0);
    }
    const heights = flat.flatMap(({ points, side }) => (side === 2 ? [] : points.map((point) => Math.abs(point[2]))));
    expect(Math.max(...heights)).toBeCloseTo(measures.board / 2, 4);
    expect(Math.min(...heights)).toBeCloseTo(measures.board / 2, 4);
  });

  it("has no gap anywhere, however far it is folded", () => {
    for (const t of [0.11, 0.37, 0.52, 0.71, 0.86, 1]) {
      const key = (point: Vec) => point.map((value) => Math.round(value * 100)).join(",");
      const edges = new Map<string, number>();
      for (const { points } of posed(blank, t)) {
        const names = points.map(key);
        // At a crease that is not folded yet the strip has no width.
        if (new Set(names).size < 3) continue;
        names.forEach((name, index) => {
          const pair = [name, names[(index + 1) % 3]].sort().join(" ");
          edges.set(pair, (edges.get(pair) ?? 0) + 1);
        });
      }
      // On a closed surface every edge belongs to two triangles, or to four where two edges fall together.
      const loose = [...edges].filter(([, count]) => count % 2).map(([pair]) => pair);
      expect(loose.length / edges.size, `${loose.slice(0, 3).join(" and ")} at ${t}`).toBeLessThan(0.004);
    }
  });

  it("closes to the size that was asked for", () => {
    const points = posed(blank, 1).flatMap(({ points }) => points);
    const [w, h, d] = [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])) - Math.min(...points.map((point) => point[axis])));
    const wanted = id === "tray" ? lidded(measures) : measures;
    // The pillow box lies on its back, and its sides are folded edges.
    if (id === "pillow") {
      expect(Math.abs(w - wanted.w)).toBeLessThan(measures.board * 1.01);
      expect(Math.abs(h - wanted.d)).toBeLessThan(0.25 * measures.board);
      expect(Math.abs(d - wanted.h)).toBeLessThan(0.25 * measures.board);
      return;
    }
    expect(w).toBeCloseTo(wanted.w, 3);
    expect(d).toBeCloseTo(wanted.d, 3);
    if (id !== "gable") expect(h).toBeCloseTo(wanted.h, 3);
  });
});
