// Does the printed pattern become the box that was asked for? The first part
// takes nothing but the lines of the pattern and folds them the way board folds:
// about its middle, so that two parallel walls measure from outside what lies
// between their creases and one thickness more. The second part gives every
// piece its thickness and looks whether any two want the same place.
import { describe, expect, it } from "vitest";
import { type Blank, corners, flat, type Measure, type Measures } from "./blank";
import { shared } from "./lines";
import { apply, join, type Mat, undo } from "./matrix";
import { contains, distance, type Point } from "./shapes";
import { fitted, type StructureId, structureOf, structures } from "./structures";
import { lidded } from "./structures/tray";

/** Two sizes and more for every structure, in card, in solid board and in corrugated board. */
const boxes = [{ w: 62, d: 34, h: 88 }, { w: 200, d: 120, h: 80 }, { w: 300, d: 200, h: 110 }, { w: 90, d: 90, h: 40 }];
const thicknesses = [0.4, 0.5, 1.5, 3, 5];
const cases = structures.flatMap(({ id }) =>
  boxes.flatMap((box) =>
    thicknesses.flatMap((board): { id: StructureId; measures: Measures; name: string }[] => {
      const measures = { ...box, board, ...(id === "pillow" ? { d: Math.min(box.d, 26), h: Math.max(box.h, 90) } : {}) };
      const same = fitted(id, measures);
      // Nobody folds a pillow or a roof from thick board, and the editor says so.
      if ((id === "pillow" && board > 1) || (id === "gable" && board > 1.5)) return [];
      return same.w === measures.w && same.d === measures.d && same.h === measures.h ? [{ id, measures, name: `${id} ${box.w} × ${measures.d} × ${measures.h} in ${board} mm` }] : [];
    }),
  ),
);

/** The crease between two panels, or the free edge of the first one on a side. */
function lineOf(blank: Blank, one: string, two: string): readonly [Point, Point] {
  const edges = (id: string) => {
    const { outline } = blank.panels.find((panel) => panel.id === id) ?? { outline: [] };
    return outline.map((point, index) => [point, outline[(index + 1) % outline.length]] as const);
  };
  if (two === "above" || two === "below") {
    const level = edges(one).filter(([a, b]) => Math.abs(a[1] - b[1]) < 1e-9);
    return level.sort((a, b) => (two === "above" ? a[0][1] - b[0][1] : b[0][1] - a[0][1]))[0];
  }
  for (const a of edges(one)) {
    for (const b of edges(two)) {
      const common = shared(a, b);
      if (common && common.to - common.from > 1) return [common.start, common.end];
    }
  }
  throw new Error(`${one} and ${two} share no crease.`);
}
const gapOf = ([a, b]: readonly [Point, Point], [c]: readonly [Point, Point]): number => Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / distance(a, b);

/** For every measure: a panel, the two lines that bound it, and how many of them are creases, where the board bends round a corner. */
const spans: Partial<Record<StructureId, Record<Measure, readonly [panel: string, one: string, two: string, creases: 0 | 1 | 2]>>> = {
  carton: { w: ["back", "left", "right", 2], d: ["left", "front", "back", 2], h: ["back", "lid", "base", 2] },
  open: { w: ["back", "left", "right", 2], d: ["left", "front", "back", 2], h: ["back", "above", "base", 1] },
  sleeve: { w: ["back", "left", "right", 2], d: ["left", "front", "back", 2], h: ["back", "above", "below", 0] },
  mailer: { w: ["base", "left-side", "right-side", 2], d: ["base", "front", "back", 2], h: ["back", "base", "lid", 2] },
  tray: { w: ["base", "left", "right", 2], d: ["base", "front", "back", 2], h: ["back", "base", "below", 1] },
  gable: { w: ["back", "left", "right", 2], d: ["left", "front", "back", 2], h: ["back", "roof-back", "base", 1] },
};

describe("a pattern that is cut out and folded", () => {
  for (const { id, measures, name } of cases) {
    const wanted = spans[id];
    if (!wanted) continue;
    it(`gives ${name}, measured from outside`, () => {
      const blank = structureOf(id).build(measures);
      for (const measure of ["w", "d", "h"] as const) {
        const [panel, one, two, creases] = wanted[measure];
        const outside = gapOf(lineOf(blank, panel, one), lineOf(blank, panel, two)) + (creases * measures.board) / 2;
        expect(outside, measure).toBeCloseTo(measures[measure], 6);
      }
    });
  }

  it("knows a few boxes by heart", () => {
    // A carton of 62 × 34 × 88 mm in 0.5 mm board: 61.5 mm between the creases of the back, 33.5 mm on the side, 87.5 mm from lid to base.
    const thin = structureOf("carton").build({ w: 62, d: 34, h: 88, board: 0.5 });
    expect(gapOf(lineOf(thin, "back", "left"), lineOf(thin, "back", "right"))).toBeCloseTo(61.5, 9);
    expect(gapOf(lineOf(thin, "left", "front"), lineOf(thin, "left", "back"))).toBeCloseTo(33.5, 9);
    expect(gapOf(lineOf(thin, "back", "lid"), lineOf(thin, "back", "base"))).toBeCloseTo(87.5, 9);
    // The side that is glued behind the front is one thickness narrower.
    expect(gapOf(lineOf(thin, "right", "glue"), lineOf(thin, "right", "back"))).toBeCloseTo(33, 9);
    // A mailer of 300 × 200 × 80 mm in 3 mm corrugated board.
    const thick = structureOf("mailer").build({ w: 300, d: 200, h: 80, board: 3 });
    expect(gapOf(lineOf(thick, "base", "left-side"), lineOf(thick, "base", "right-side"))).toBeCloseTo(297, 9);
    expect(gapOf(lineOf(thick, "back", "base"), lineOf(thick, "back", "lid"))).toBeCloseTo(77, 9);
    // Its side wall ends under the lid and the rolled edge: 80 less two thicknesses of 3 mm.
    expect(gapOf(lineOf(thick, "left-side", "base"), lineOf(thick, "left-side", "left-roll"))).toBeCloseTo(74, 9);
  });

  it("puts the tabs of a mailer over the slots of its base", () => {
    for (const board of [0.5, 1.5, 3, 5]) {
      const blank = structureOf("mailer").build({ w: 300, d: 200, h: 100, board });
      const [base, side, roll] = ["base", "left-side", "left-inner"].map((id) => blank.panels.find((panel) => panel.id === id));
      if (!base || !side || !roll) throw new Error("A part is missing.");
      // Folded about the middle, the inner wall comes down as far from the crease of the side wall as the rolled edge is wide.
      const down = gapOf(lineOf(blank, "left-roll", "left-side"), lineOf(blank, "left-roll", "left-inner"));
      for (const slot of base.holes.filter((hole) => hole[0][0] < 100)) {
        const [left, right] = [Math.min(...slot.map(([x]) => x)), Math.max(...slot.map(([x]) => x))];
        expect((left + right) / 2, `${board} mm`).toBeCloseTo(down, 6);
        expect(right - left).toBeGreaterThan(board + 0.25);
      }
      // The ear between the two walls has room: from middle to middle there are two thicknesses and a little air.
      expect(down - 2 * board).toBeGreaterThan(0.25);
      expect(down - 2 * board).toBeLessThan(1);
    }
  });

  it("closes to its size on the screen too, whatever the board", () => {
    for (const { id, measures, name } of cases) {
      const { w, d, h, board } = measures;
      const blank = structureOf(id).build(measures);
      const points = corners(blank, blank.pose(1));
      const long = [0, 1, 2].map((axis) => Math.max(...points.map((point) => point[axis])) - Math.min(...points.map((point) => point[axis])));
      if (id === "tray") {
        const lid = lidded(measures);
        for (const [found, right] of [[long[0], lid.w], [long[1], lid.h], [long[2], lid.d]]) expect(found, name).toBeCloseTo(right, 6);
        continue;
      }
      if (id === "pillow") {
        // It lies on its back. Its sides are folded edges, half round and up to a thickness wide.
        expect(Math.abs(long[0] - w), name).toBeLessThan(board + 1e-6);
        expect(Math.abs(long[1] - d), name).toBeLessThan(0.2 * board);
        expect(Math.abs(long[2] - h), name).toBeLessThan(0.2 * board);
        continue;
      }
      expect(long[0], name).toBeCloseTo(w, 6);
      if (id === "gable") {
        expect(long[1], name).toBeGreaterThan(h);
        continue;
      }
      expect(long[2], name).toBeCloseTo(d, 6);
      expect(long[1], name).toBeCloseTo(h, 6);
    }
  });
});

/** Whether two lines cross in the middle of both. */
function cross(a: Point, b: Point, c: Point, d: Point): boolean {
  const side = (p: Point, q: Point, r: Point) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < -1e-7 && side(c, d, a) * side(c, d, b) < -1e-7;
}
describe("a pattern of any size", () => {
  for (const { id, build } of structures) {
    it(`of the structure ${id} has parts that never cross themselves or lie on each other`, () => {
      // The same odd boxes every time: very flat, very slim, tiny, and in board of every thickness.
      let seed = 11;
      const between = (low: number, high: number) => {
        seed = (seed * 48_271) % 2_147_483_647;
        return low * (high / low) ** (seed / 2_147_483_647);
      };
      for (let count = 0; count < 60; count += 1) {
        const measures = fitted(id, { w: between(15, 600), d: between(15, 600), h: between(15, 600), board: between(0.2, 5) });
        const name = `${measures.w} × ${measures.d} × ${measures.h} in ${measures.board} mm`;
        const { panels } = build(measures);
        for (const { id: part, outline, holes } of panels) {
          for (const loop of [outline, ...holes]) {
            const sides = loop.map((point, index) => [point, loop[(index + 1) % loop.length]] as const);
            const knots = sides.filter(([a, b], one) => sides.slice(one + 2).some(([c, d]) => cross(a, b, c, d)));
            expect(knots, `${part} of ${name}`).toEqual([]);
          }
          for (const hole of holes) expect(hole.every((point) => contains(outline, point)), `hole in ${part} of ${name}`).toBe(true);
          const under = panels.filter((other) => other.id !== part && outline.some((point) => contains(other.outline, point) && toRim(point, [other.outline]) > 0.02));
          expect(under.map((other) => other.id), `under ${part} of ${name}`).toEqual([]);
        }
      }
    });
  }
});

type Corner = { own: Point; there: readonly [number, number, number] };
/** Cuts a polygon at a height of the other piece. */
function below(polygon: readonly Corner[], level: number, side: 1 | -1): Corner[] {
  return polygon.flatMap((a, index) => {
    const b = polygon[(index + 1) % polygon.length];
    const [fa, fb] = [side * (level - a.there[2]), side * (level - b.there[2])];
    const out = fa >= 0 ? [a] : [];
    if (fa * fb < 0) {
      const k = fa / (fa - fb);
      const mix = (p: number, q: number) => p + (q - p) * k;
      out.push({ own: [mix(a.own[0], b.own[0]), mix(a.own[1], b.own[1])], there: [mix(a.there[0], b.there[0]), mix(a.there[1], b.there[1]), mix(a.there[2], b.there[2])] });
    }
    return out;
  });
}
const toRim = (p: Point, loops: readonly (readonly Point[])[]): number =>
  Math.min(
    ...loops.flatMap((loop) =>
      loop.map((a, index) => {
        const b = loop[(index + 1) % loop.length];
        const long = distance(a, b) ** 2;
        const at = long ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long)) : 0;
        return Math.hypot(p[0] - a[0] - at * (b[0] - a[0]), p[1] - a[1] - at * (b[1] - a[1]));
      }),
    ),
  );

/** How deep a place is that two pieces of board both take up, in millimetres. */
function together(blank: Blank, pose: readonly Mat[], one: number, two: number): number {
  const half = blank.board / 2;
  const [a, b] = [blank.facets[one], blank.facets[two]];
  const way = join(undo(pose[two]), pose[one]);
  let deepest = 0;
  for (const layer of [-0.8 * half, 0, 0.8 * half]) {
    let polygon = a.outline.map(([x, y]): Corner => ({ own: [x, y], there: apply(way, [x, -y, layer]) as [number, number, number] }));
    polygon = below(below(polygon, half - 0.01, 1), 0.01 - half, -1);
    if (polygon.length < 3) continue;
    const xs = polygon.map(({ own }) => own[0]);
    const ys = polygon.map(({ own }) => own[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const [nx, ny] = [x1 - x0, y1 - y0].map((long) => Math.min(60, Math.max(3, Math.ceil(long / 0.4))));
    for (let i = 0; i < nx; i += 1) {
      for (let j = 0; j < ny; j += 1) {
        const own: Point = [x0 + ((i + 0.5) / nx) * (x1 - x0), y0 + ((j + 0.5) / ny) * (y1 - y0)];
        const [x, y, z] = apply(way, [own[0], -own[1], layer]);
        const high = half - Math.abs(z);
        if (high <= deepest) continue;
        const there: Point = [x, -y];
        if (!contains(b.outline, there) || !contains(a.outline, own) || a.holes.some((hole) => contains(hole, own)) || b.holes.some((hole) => contains(hole, there))) continue;
        deepest = Math.max(deepest, Math.min(high, half - Math.abs(layer), toRim(own, [a.outline, ...a.holes]), toRim(there, [b.outline, ...b.holes])));
      }
    }
  }
  return deepest;
}

describe("board that has a thickness", () => {
  for (const { id, measures, name } of cases) {
    it(`leaves every part of ${name} a place of its own`, () => {
      const blank = structureOf(id).build(measures);
      const pose = blank.pose(1);
      const joined = new Set(blank.joined.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
      const half = measures.board / 2;
      const spaces = blank.facets.map((facet, index) => {
        const points = facet.outline.flatMap((point) => [half, -half].map((z) => apply(pose[index], [flat(point)[0], flat(point)[1], z])));
        return [0, 1, 2].map((axis) => [Math.min(...points.map((point) => point[axis])), Math.max(...points.map((point) => point[axis]))] as const);
      });
      // Bent and folded back on itself, card gives way a little: in the roof of the gable box and along the sides of the pillow box.
      const allowed = 0.05 + (id === "gable" || id === "pillow" ? measures.board * 0.5 : 0);
      blank.facets.forEach((a, one) => {
        blank.facets.forEach((b, two) => {
          if (one === two || a.panel === b.panel || joined.has(`${a.panel}-${b.panel}`)) return;
          if (spaces[one].some(([low, high], axis) => low > spaces[two][axis][1] - 0.02 || high < spaces[two][axis][0] + 0.02)) return;
          const deep = together(blank, pose, one, two);
          expect(deep, `${blank.panels[a.panel].id} and ${blank.panels[b.panel].id}`).toBeLessThan(allowed);
        });
      });
    });
  }
});
