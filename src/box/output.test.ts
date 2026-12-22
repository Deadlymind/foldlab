import { describe, expect, it } from "vitest";
import { boards, readDesign, text } from "./design";
import type { Blank } from "./blank";
import { onSheet, type Spot, toDxf } from "./dxf";
import { boardOf, lengthOf, linesOf, pathData } from "./lines";
import { nest } from "./nest";
import { overlap, pagesOf } from "./pages";
import { groundsOf, layersOf, place, surfacesOf } from "./print";
import { areaOf, boundsOf, contains, distance, type Point, rounded, rectangle, type Shape, triangles } from "./shapes";
import { starter } from "./starter";
import { fitted, largest, smallest, structureOf, structures } from "./structures";
import { hatch, patternSvg } from "./svg";
import { broken, estimate, filled } from "./type";

/** Where a blank lies on its sheet, as a rectangle. */
function spotBounds(blank: Blank, spot: Spot) {
  const at = onSheet(blank, spot);
  const { x, y, w, h } = blank.bounds;
  return boundsOf([at([x, y]), at([x + w, y + h])]);
}

const blanks = structures.map(({ id, build, sample }) => ({ id, blank: build({ ...sample, board: id === "mailer" ? 1.5 : 0.5 }) }));

describe("shapes", () => {
  it("cuts any outline with holes into triangles of the same area", () => {
    for (const { blank } of blanks) {
      for (const panel of blank.panels) {
        const parts = triangles(panel.outline, panel.holes);
        let sum = 0;
        for (let index = 0; index < parts.length; index += 3) sum += areaOf(parts.slice(index, index + 3));
        expect(Math.abs(sum - areaOf(panel.outline, panel.holes)), panel.id).toBeLessThan(0.01);
      }
    }
  });
  it("rounds corners without leaving the shape", () => {
    const soft = rounded(rectangle(0, 0, 20, 10), [3, 3, 0, 99]);
    expect(boundsOf(soft)).toEqual({ x: 0, y: 0, w: 20, h: 10 });
    expect(areaOf(soft)).toBeLessThan(200);
  });
});

describe("lines", () => {
  it.each(blanks)("cuts and creases every line of the $id once", ({ blank }) => {
    const { cut, crease } = linesOf(blank);
    // Every edge is a cut or a crease. An edge that two panels share is one line, not two.
    const edges = blank.panels.reduce((sum, panel) => sum + [panel.outline, ...panel.holes].reduce((part, shape) => part + around(shape), 0), 0);
    const shared = edges - lengthOf(cut) - lengthOf(crease);
    expect(shared).toBeGreaterThan(0);
    const pieces = [...cut, ...crease].flatMap(({ points, closed }) => points.flatMap((point, index) => (index || closed ? [[points[(index + points.length - 1) % points.length], point] as const] : [])));
    pieces.forEach(([a, b], one) => {
      // Two points on it: lines may cross each other, but not lie on each other.
      const part = (share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
      for (const [other, [c, d]] of pieces.entries()) {
        if (other === one) continue;
        expect(onSegment(part(0.43), c, d) && onSegment(part(0.47), c, d), `${a} to ${b} lies on ${c} to ${d}`).toBe(false);
      }
    });
  });
  it("creases a carton where its walls and flaps meet", () => {
    const { w, d, h, board } = { w: 62, d: 34, h: 88, board: 0.5 };
    const blank = structureOf("carton").build({ w, d, h, board });
    // Three wall creases, the glue flap, four small flaps, lid, base and their two tabs.
    const walls = 4 * (h - 2 * board);
    const flaps = 2 * (d + (d - board));
    const covers = 2 * (w + (w - 2 * (0.5 + 1.2)));
    expect(lengthOf(linesOf(blank).crease)).toBeCloseTo(walls + flaps + covers, 3);
  });
  it("knows how much board a sleeve takes", () => {
    const blank = structureOf("sleeve").build({ w: 100, d: 50, h: 40, board: 1 });
    const lap = 12;
    const slope = 40 * 0.08;
    expect(boardOf(blank)).toBeCloseTo((100 + 50 + 100 + 49) * 40 + lap * (40 - slope), 6);
  });
});

describe("sizes", () => {
  it("brings every box into a size that can be built", () => {
    for (const { id, sample } of structures) {
      for (const measures of [{ w: 1, d: 1, h: 1, board: 0 }, { w: 9999, d: 9999, h: 9999, board: 99 }, { w: 20, d: 500, h: 300, board: 3 }, { ...sample, board: 0.4 }]) {
        const good = fitted(id, measures);
        for (const measure of ["w", "d", "h"] as const) {
          const [low, high] = structureOf(id).range(measure, good);
          expect(good[measure], `${id} ${measure}`).toBeGreaterThanOrEqual(low - 0.02);
          expect(good[measure], `${id} ${measure}`).toBeLessThanOrEqual(high + 0.02);
          expect(good[measure]).toBeLessThanOrEqual(largest);
          if (id !== "pillow") expect(good[measure]).toBeGreaterThanOrEqual(smallest);
        }
        const blank = structureOf(id).build(good);
        for (const panel of blank.panels) for (const point of panel.outline) expect(point.every(Number.isFinite), `${id} ${panel.id}`).toBe(true);
      }
    }
  });
  it("leaves a size alone that fits", () => {
    for (const { id, sample } of structures) expect(fitted(id, { ...sample, board: 0.4 })).toEqual({ ...sample, board: 0.4 });
  });
});

describe("board calculator", () => {
  const sheet = { width: 1000, height: 700, margin: 10, gap: 5, quantity: 500 };
  it.each(blanks)("lays the $id out without overlaps, inside the margins", ({ blank }) => {
    const lines = linesOf(blank);
    const result = nest(blank, lines, sheet, 350);
    expect(result.each).toBeGreaterThan(1);
    expect(result.spots).toHaveLength(result.each);
    const copies = result.spots.map((spot) => {
      const at = onSheet(blank, spot);
      return { box: spotBounds(blank, spot), shapes: blank.panels.map((panel) => panel.outline.map(at)) };
    });
    copies.forEach(({ box, shapes }, one) => {
      expect(box.x).toBeGreaterThanOrEqual(sheet.margin - 0.001);
      expect(box.y).toBeGreaterThanOrEqual(sheet.margin - 0.001);
      expect(box.x + box.w).toBeLessThanOrEqual(sheet.width - sheet.margin + 0.001);
      expect(box.y + box.h).toBeLessThanOrEqual(sheet.height - sheet.margin + 0.001);
      copies.forEach((other, two) => {
        if (two <= one || other.box.x > box.x + box.w || box.x > other.box.x + other.box.w || other.box.y > box.y + box.h || box.y > other.box.y + other.box.h) return;
        for (const a of shapes) for (const b of other.shapes) expect(gapBetween(a, b)).toBeGreaterThan(sheet.gap - 0.05);
      });
    });
    expect(result.sheets).toBe(Math.ceil(500 / result.each));
    expect(result.last).toBeGreaterThan(0);
    expect(result.last).toBeLessThanOrEqual(result.each);
    expect(result.used).toBeGreaterThan(0.3);
    expect(result.used).toBeLessThan(1);
    expect(result.board).toBeCloseTo((boardOf(blank) * 500) / 1e6, 6);
    expect(result.kilograms).toBeCloseTo(result.board * 0.35, 6);
  });
  it("does better than plain rectangles where flaps can interlock", () => {
    const { blank } = blanks[0];
    const { w, h } = blank.bounds;
    const plain = Math.max(Math.floor(985 / (w + 5)) * Math.floor(685 / (h + 5)), Math.floor(985 / (h + 5)) * Math.floor(685 / (w + 5)));
    expect(nest(blank, linesOf(blank), sheet, 350).each).toBeGreaterThan(plain);
  });
  it("says what sheet it would need when the blank is too large", () => {
    const { blank } = blanks[0];
    const result = nest(blank, linesOf(blank), { ...sheet, width: 150, height: 150 }, 350);
    expect(result.each).toBe(0);
    expect(result.sheets).toBe(0);
    const again = nest(blank, linesOf(blank), { ...sheet, ...result.needs }, 350);
    expect(again.each).toBe(1);
  });
});

describe("DXF", () => {
  const { blank } = blanks[0];
  const lines = linesOf(blank);
  const pairs = (dxf: string) => {
    const rows = dxf.trimEnd().split("\r\n");
    expect(rows.length % 2).toBe(0);
    return Array.from({ length: rows.length / 2 }, (_, index) => [Number(rows[2 * index]), rows[2 * index + 1]] as const);
  };
  const read = (dxf: string) => {
    const lengths: Record<string, number> = { CUT: 0, CREASE: 0, GLUE: 0 };
    let now: { layer: string; closed: boolean; points: Point[] } | undefined;
    let x = 0;
    let vertex = false;
    let entity = "";
    for (const [code, value] of pairs(dxf)) {
      if (code === 0) {
        entity = value;
        vertex = value === "VERTEX";
        if (value === "POLYLINE") now = { layer: "", closed: false, points: [] };
        if (value === "SEQEND" && now) {
          const { layer, closed, points } = now;
          lengths[layer] += points.reduce((sum, point, index) => sum + (index || closed ? distance(points[(index + points.length - 1) % points.length], point) : 0), 0);
          now = undefined;
        }
      }
      if (!now) continue;
      if (entity === "POLYLINE" && code === 8) now.layer = value;
      if (entity === "POLYLINE" && code === 70) now.closed = value === "1";
      if (vertex && code === 10) x = Number(value);
      if (vertex && code === 20) now.points.push([x, Number(value)]);
    }
    return lengths;
  };
  it("has the cut and crease lines on layers of their own, at full length", () => {
    const lengths = read(toDxf(blank, lines));
    expect(lengths.CUT).toBeCloseTo(lengthOf(lines.cut), 1);
    expect(lengths.CREASE).toBeCloseTo(lengthOf(lines.crease), 1);
    expect(lengths.GLUE).toBeGreaterThan(0);
  });
  it("is in millimetres and ends as a DXF file should", () => {
    const list = pairs(toDxf(blank, lines));
    expect(list[0]).toEqual([0, "SECTION"]);
    expect(list.at(-1)).toEqual([0, "EOF"]);
    const units = list.findIndex(([, value]) => value === "$INSUNITS");
    expect(list[units + 1]).toEqual([70, "4"]);
    expect(list.filter(([code, value]) => code === 0 && value === "LAYER")).toHaveLength(3);
  });
  it("holds every blank of a sheet", () => {
    const sheet = { width: 1000, height: 700, margin: 10, gap: 5, quantity: 10 };
    const { spots, each } = nest(blank, lines, sheet, 350);
    const lengths = read(toDxf(blank, lines, { ...sheet, spots }));
    expect(Math.abs(lengths.CUT - lengthOf(lines.cut) * each)).toBeLessThan(0.1 * each);
  });
});

describe("pages", () => {
  it("puts a small box on one page and a large one on several that overlap", () => {
    const small = structureOf("carton").build({ w: 40, d: 20, h: 60, board: 0.4 });
    expect(pagesOf(small, "a4").pages).toHaveLength(1);
    const { blank } = blanks[1];
    const { pages, rows, columns } = pagesOf(blank, "a4");
    expect(rows * columns).toBeGreaterThan(1);
    expect(pages.length).toBeLessThanOrEqual(rows * columns);
    const [first] = pages;
    const beside = pages.find((page) => page.row === first.row && page.column === first.column + 1);
    if (beside) expect(first.part.x + first.part.w - beside.part.x).toBeCloseTo(overlap, 6);
  });
  it("shows every part of the pattern on some page and prints no empty ones", () => {
    for (const { blank } of blanks) {
      for (const paper of ["a4", "a3", "letter", "full"] as const) {
        const { pages } = pagesOf(blank, paper, 2);
        for (const panel of blank.panels) for (const [x, y] of panel.outline) expect(pages.some(({ part }) => x >= part.x && x <= part.x + part.w && y >= part.y && y <= part.y + part.h)).toBe(true);
        for (const { part } of pages) expect(blank.panels.some((panel) => overlaps(boundsOf(panel.outline), part))).toBe(true);
      }
    }
  });
});

describe("print", () => {
  const design = starter();
  const { blank } = blanks[0];
  it("reads upright on the closed box", () => {
    const turns = Object.fromEntries(surfacesOf(blank).map(({ id, turn }) => [id, turn]));
    expect(turns.front).toBe(0);
    // One reads the lid from the front, and it hangs on the back.
    expect(turns.lid).toBe(180);
    const mailer = Object.fromEntries(surfacesOf(blanks[1].blank).map(({ id, turn }) => [id, turn]));
    expect(mailer).toMatchObject({ lid: 0, front: 0, back: 180, "left-side": 270, "right-side": 90 });
  });
  it("keeps long and tall text on its panel", () => {
    const front = surfacesOf(blank).find(({ id }) => id === "front");
    if (!front) throw new Error("The carton has no front.");
    for (const words of ["A name that is far too long for any box this small", "One\nword\non\nevery\nsingle\nline\nof\nthe\nbox"]) {
      for (const fill of [true, false]) {
        const { w, h } = place(text("a", words, { size: 0.9, fill }), front, design, estimate);
        expect(w).toBeLessThanOrEqual(front.w);
        expect(h).toBeLessThanOrEqual(front.h);
      }
    }
  });
  it("prints nothing on the glue flap", () => {
    const layers = layersOf(blank, { ...design, areas: { glue: { items: [text("a", "Never")], fill: "ink" } } }, estimate);
    expect(layers).toHaveLength(0);
    expect(groundsOf(blank, { ...design, areas: { glue: { items: [], fill: "ink" } } })).toHaveLength(0);
  });
  it("fills a line by widening the type before it stretches it", () => {
    const line = filled("into a box", 10, 800, 50, estimate);
    expect(line.width).toBeCloseTo(50, 6);
    expect(line.size).toBe(10);
    expect(line.stretch).toBe(100);
    const long = filled("a line that is much too long for this", 10, 800, 50, estimate);
    expect(long.size).toBeLessThan(10);
  });
  it("breaks a sentence into lines of similar length, in any script", () => {
    expect(broken("Mind the gap between the lines", 2)).toEqual(["Mind the gap", "between the lines"]);
    expect(broken("One two three", 3)).toEqual(["One", "two", "three"]);
    expect(broken("このページは箱になります", 2).join("")).toBe("このページは箱になります");
    expect(broken("Word", 3)).toEqual(["Word"]);
  });
});

describe("SVG", () => {
  const design = starter();
  const { blank } = blanks[0];
  const make = (title: string, print = true) => patternSvg(blank, linesOf(blank), layersOf(blank, design, estimate), groundsOf(blank, design), { title, family: "Archivo", print, ground: design.stock, bleed: 2, marks: true });
  it("escapes what people type", () => {
    const evil = `<script>alert("1 & 2")</script>`;
    const svg = patternSvg(blank, linesOf(blank), layersOf(blank, { ...design, areas: { front: { items: [text("a", evil)] } } }, estimate), [], { title: evil, family: "Archivo", print: true, bleed: 0, marks: false });
    expect(svg).not.toContain("<script");
    expect(svg).toContain("&#60;script&#62;");
  });
  it("has a layer for print, glue, crease and cut, at actual size", () => {
    const svg = make("Spare time");
    for (const id of ["print", "glue", "crease", "cut"]) expect(svg).toContain(`<g id="${id}"`);
    expect(svg).toMatch(/width="[\d.]+mm"/);
    expect(make("Spare time", false)).not.toContain("<text");
  });
  it("hatches the glue flap without leaving it", () => {
    const glue = blank.panels.find((panel) => panel.kind === "glue");
    if (!glue) throw new Error("The carton has no glue flap.");
    const numbers = [...hatch(glue.outline).matchAll(/-?[\d.]+/g)].map(([value]) => Number(value));
    expect(numbers.length).toBeGreaterThan(40);
    const box = boundsOf(glue.outline);
    for (let index = 0; index < numbers.length; index += 2) {
      expect(numbers[index]).toBeGreaterThan(box.x - 0.01);
      expect(numbers[index + 1]).toBeLessThan(box.y + box.h + 0.01);
    }
  });
  it("writes paths that a browser can read", () => {
    expect(pathData(linesOf(blank).cut)).toMatch(/^M-?[\d.]+ -?[\d.]+L/);
    expect(pathData(linesOf(blank).cut)).not.toContain("NaN");
  });
});

describe("saved designs", () => {
  it("come back exactly as they were", () => {
    expect(readDesign(JSON.parse(JSON.stringify(starter())))).toEqual(starter());
  });
  it("survive damage", () => {
    for (const value of [null, 3, "x", [], {}, { structure: "tent" }]) expect(readDesign(value)).toBeUndefined();
    const odd = readDesign({ structure: "pillow", w: "wide", d: 1e9, h: Number.NaN, stock: "red", areas: { front: { items: [{ id: "1", kind: "picture", src: "https://example.com/spy.png" }, { id: "2", kind: "text", text: 5, x: 77 }, 4] }, back: 3 }, sheet: { quantity: -4 } });
    if (!odd) throw new Error("A damaged design should still open.");
    expect(odd.stock).toBe("#cfa173");
    expect(odd.areas.front.items).toHaveLength(1);
    expect(odd.sheet.quantity).toBe(1);
    expect(odd).toMatchObject(fitted("pillow", odd));
  });
  it("offer boards that can be built", () => {
    for (const { board } of boards) for (const { id, sample } of structures) expect(fitted(id, { ...sample, board }).board).toBe(board);
  });
});

function around(shape: Shape): number {
  return shape.reduce((sum, point, index) => sum + distance(point, shape[(index + 1) % shape.length]), 0);
}
function onSegment(p: Point, a: Point, b: Point): boolean {
  const length = distance(a, b);
  const off = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / length;
  const at = ((b[0] - a[0]) * (p[0] - a[0]) + (b[1] - a[1]) * (p[1] - a[1])) / length;
  return off < 1e-3 && at > 1e-3 && at < length - 1e-3;
}
function overlaps(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
/** The smallest distance between two outlines, or 0 when one lies in the other. */
function gapBetween(a: Shape, b: Shape): number {
  if (contains(a, b[0]) || contains(b, a[0])) return 0;
  let least = Number.POSITIVE_INFINITY;
  for (const [one, two] of [[a, b], [b, a]] as const) {
    for (const p of one) {
      two.forEach((q, index) => {
        const r = two[(index + 1) % two.length];
        const length = distance(q, r);
        const at = length ? Math.max(0, Math.min(1, ((p[0] - q[0]) * (r[0] - q[0]) + (p[1] - q[1]) * (r[1] - q[1])) / length ** 2)) : 0;
        least = Math.min(least, Math.hypot(p[0] - q[0] - at * (r[0] - q[0]), p[1] - q[1] - at * (r[1] - q[1])));
      });
    }
  }
  return least;
}
