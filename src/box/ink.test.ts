// Ink has to go on past every cut, and never over a panel that is not its own.
import { describe, expect, it } from "vitest";
import type { Blank } from "./blank";
import { text } from "./design";
import { inkShapes, without } from "./ink";
import { linesOf } from "./lines";
import { layersOf, surfacesOf } from "./print";
import { areaOf, contains, distance, type Point, type Shape, toEdge, turnsRight } from "./shapes";
import { starter } from "./starter";
import { structureOf, structures } from "./structures";
import { patternSvg } from "./svg";
import { estimate } from "./type";

/** Whether shapes that lie over each other cover a point, as a printer fills them. */
const covers = (shapes: readonly Shape[], point: Point): boolean => shapes.reduce((sum, shape) => sum + (contains(shape, point) ? (turnsRight(shape) ? 1 : -1) : 0), 0) !== 0;
const onPanel = (blank: Blank, index: number, point: Point): boolean => contains(blank.panels[index].outline, point) && !blank.panels[index].holes.some((hole) => contains(hole, point));
const onBoard = (blank: Blank, point: Point): boolean => blank.panels.some((_, index) => onPanel(blank, index, point));

/** Points beside every edge of a panel, `far` outside of it. */
function beside(outline: Shape, far: number, inHole = false): Point[] {
  const way = turnsRight(outline) === !inHole ? 1 : -1;
  return outline.flatMap((a, index) => {
    const b = outline[(index + 1) % outline.length];
    const long = distance(a, b);
    if (long < 0.5) return [];
    return [0.04, 0.47, 0.93].map((share): Point => [a[0] + (b[0] - a[0]) * share + (way * (b[1] - a[1]) * far) / long, a[1] + (b[1] - a[1]) * share - (way * (b[0] - a[0]) * far) / long]);
  });
}

const blanks = structures.flatMap(({ id, build, sample }) => [
  { id, name: id, blank: build({ ...sample, board: id === "mailer" ? 1.5 : 0.5 }) },
  { id, name: `${id}, small`, blank: build({ ...sample, w: sample.w * 0.6, d: sample.d * 0.7, h: sample.h * 0.6, board: 0.3 }) },
]);

describe.each(blanks)("the print of a $name", ({ blank }) => {
  const inked = blank.panels.flatMap(({ kind }, index) => (kind === "glue" ? [] : [index]));
  it("goes on for as far as it should past every cut", () => {
    const pale: string[] = [];
    let looked = 0;
    const areas = blank.panels.map((_, index) => (inked.includes(index) ? inkShapes(blank, [index], 2) : []));
    // All around the board, at its corners too, and in the holes.
    const points = blank.panels.flatMap(({ outline, holes }) => [0.03, 1.1, 1.93].flatMap((far) => [...beside(outline, far), ...around(outline, far), ...holes.flatMap((hole) => beside(hole, Math.min(far, 0.4), true))]));
    for (const point of points) {
      if (onBoard(blank, point)) continue;
      const far = blank.panels.map(({ outline, holes }) => Math.min(...[outline, ...holes].map((loop) => toEdge(loop, point))));
      const nearest = far.indexOf(Math.min(...far));
      if (far[nearest] > 1.95 || !inked.includes(nearest)) continue;
      looked += 1;
      // The nearest panel goes on there. Between two that are just as near, either does.
      if (!areas.some((shapes, index) => far[index] < far[nearest] + 0.02 && covers(shapes, point))) pale.push(`${blank.panels[nearest].id} at ${point}`);
    }
    expect(looked).toBeGreaterThan(20);
    expect(pale).toEqual([]);
  });
  it("covers its own panel and no other", () => {
    const wrong: string[] = [];
    for (const bleed of [0, 2, 5]) {
      for (const index of inked) {
        const shapes = inkShapes(blank, [index], bleed);
        blank.panels.forEach(({ outline, id }, other) => {
          // Beside the edge, further in than the hair that hides the crease.
          for (const point of beside(outline, -0.15)) {
            if (!onPanel(blank, other, point) || toEdge(outline, point) < 0.14) continue;
            if (covers(shapes, point) !== (other === index)) wrong.push(`${blank.panels[index].id} ${other === index ? "misses itself" : `runs over ${id}`} at ${point} with ${bleed}`);
          }
        });
      }
    }
    expect(wrong).toEqual([]);
  });
  it("ends at the cut when it should not run past it", () => {
    for (const index of inked) {
      const { outline, holes, id } = blank.panels[index];
      const shapes = inkShapes(blank, [index], 0);
      const over = [...beside(outline, 0.15), ...holes.flatMap((hole) => beside(hole, 0.15, true))].filter((point) => covers(shapes, point) && !onPanel(blank, index, point));
      expect(over, id).toEqual([]);
    }
  });
});

/** Points around every corner of a shape. */
const around = (outline: Shape, far: number): Point[] => outline.flatMap(([x, y], index) => (distance([x, y], outline[(index + 1) % outline.length]) < 0.5 ? [] : [0.3, 1.2, 2.2, 3, 4.1, 5, 5.9].map((angle): Point => [x + far * Math.cos(angle), y + far * Math.sin(angle)])));


describe("taking a triangle away from a shape", () => {
  const square: Shape = [[0, 0], [10, 0], [10, 10], [0, 10]];
  it("leaves the shape alone where they do not meet", () => {
    expect(without(square, [[20, 0], [30, 0], [20, 10]])).toEqual([square]);
    // They only share an edge.
    expect(without(square, [[10, 0], [20, 5], [10, 10]])).toEqual([square]);
  });
  it("leaves nothing of a shape that is covered", () => {
    expect(without(square, [[-30, -30], [60, -30], [-30, 60]])).toEqual([]);
  });
  it("leaves the area that is not covered", () => {
    const left = without(square, [[5, 5], [15, 5], [5, 15]]);
    // The corner from 5,5 to 10,10 lies under the triangle completely.
    expect(left.reduce((sum, shape) => sum + areaOf(shape), 0)).toBeCloseTo(75, 9);
    // The other way round it is the same.
    expect(without(square, [[5, 15], [15, 5], [5, 5]]).reduce((sum, shape) => sum + areaOf(shape), 0)).toBeCloseTo(75, 9);
  });
});

describe("the SVG", () => {
  const blank = structureOf("carton").build({ w: 62, d: 34, h: 88, board: 0.5 });
  const design = starter();
  it("prints a picture past the cut and a coloured lid nowhere but on the lid", () => {
    const lid = surfacesOf(blank).find(({ id }) => id === "lid");
    if (!lid) throw new Error("The carton has no lid.");
    const layers = layersOf(blank, { ...design, areas: { lid: { items: [text("a", "Lid", { size: 0.9 })] } } }, estimate);
    const svg = patternSvg(blank, linesOf(blank), layers, [{ panel: lid.panels[0], colour: "#ffffff" }], { title: "Lid", family: "Archivo", print: true, bleed: 2, marks: false });
    const shapes = (d: string): Shape[] => d.split("Z").filter(Boolean).map((part) => part.slice(1).split("L").map((pair) => pair.split(" ").map(Number) as unknown as Point));
    const clip = shapes(svg.match(/<clipPath id="on-0"><path d="([^"]+)"/)?.[1] ?? "");
    const fill = shapes(svg.match(/<path d="([^"]+)" fill="#ffffff"/)?.[1] ?? "");
    const { x, y, w, h } = blank.panels[lid.panels[0]].face;
    // The lid hangs on the back by its lower edge, its sides are cut.
    for (const area of [clip, fill]) {
      expect(covers(area, [x + w + 1.5, y + h / 2])).toBe(true);
      expect(covers(area, [x - 1.5, y + h / 2])).toBe(true);
      expect(covers(area, [x + w / 2, y + h + 0.5])).toBe(false);
      expect(covers(area, [x + w / 2, y + h - 0.5])).toBe(true);
    }
    expect(svg).not.toContain("<path d=\"\"");
  });
});
