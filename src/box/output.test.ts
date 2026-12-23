import { describe, expect, it } from "vitest";
import { boards, readDesign, text } from "./design";
import type { Blank } from "./blank";
import { gluePath, onSheet, type Spot, toDxf } from "./dxf";
import { beside, boardOf, lengthOf, linesOf, pathData } from "./lines";
import { nest } from "./nest";
import { edge, joinsOf, overlap, pagesOf } from "./pages";
import { groundsOf, layersOf, place, surfacesOf } from "./print";
import { areaOf, boundsOf, contains, distance, hatches, type Point, rounded, rectangle, type Shape, toEdge, triangles } from "./shapes";
import { starter } from "./starter";
import { fitted, largest, smallest, structureOf, structures } from "./structures";
import { glueHatch, patternSvg } from "./svg";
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
    const twice: string[] = [];
    pieces.forEach(([a, b], one) => {
      // Two points on it: lines may cross each other, but not lie on each other.
      const part = (share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
      pieces.forEach(([c, d], other) => {
        if (other !== one && onSegment(part(0.43), c, d) && onSegment(part(0.47), c, d)) twice.push(`${a} to ${b} lies on ${c} to ${d}`);
      });
    });
    expect(twice).toEqual([]);
  });
  it("creases a carton where its walls and flaps meet", () => {
    const blank = structureOf("carton").build({ w: 62, d: 34, h: 88, board: 0.5 });
    // Worked out by hand. The side walls end three half thicknesses below the outside, so their three creases are 88 − 1.5 = 86.5 mm long.
    const walls = 3 * 86.5;
    // The glue flap begins 0.3 mm behind the lid and the small flap under it: 88 − 2 × 1.3.
    const glue = 85.4;
    // The small flaps keep half a thickness and 0.3 mm from the faces of front and back, which are 33.5 mm apart from middle to middle.
    const flaps = 4 * (33.5 - 2 * 0.55);
    // Lid and base are as wide as the back, 62 − 0.5. Their tabs stay clear of the side walls: 0.25 of board, 0.5 and 1.2 mm.
    const covers = 2 * (61.5 + (61.5 - 2 * 1.95));
    expect(lengthOf(linesOf(blank).crease)).toBeCloseTo(walls + glue + flaps + covers, 3);
  });
  it("draws a line beside another one, at the same distance everywhere", () => {
    const bend = { points: [[0, 0], [10, 0], [10, 10]] as Point[], closed: false };
    expect(beside(bend, 1).points).toEqual([[0, -1], [11, -1], [11, 10]]);
    expect(beside(bend, -1).points).toEqual([[0, 1], [9, 1], [9, 10]]);
    const frame = { points: [[0, 0], [10, 0], [10, 10], [0, 10]] as Point[], closed: true };
    expect(beside(frame, 1).points).toEqual([[-1, -1], [11, -1], [11, 11], [-1, 11]]);
    // Beside every crease of every structure, also along the curves of the pillow box.
    for (const { blank } of blanks) {
      for (const path of linesOf(blank).crease) {
        beside(path, 0.7).points.forEach((point, index) => {
          const [a, b] = index ? [path.points[index - 1], path.points[index]] : [path.points[0], path.points[1]];
          expect(Math.abs((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])) / distance(a, b)).toBeCloseTo(0.7, 6);
        });
      }
    }
  });
  it("knows how much board a sleeve takes", () => {
    const blank = structureOf("sleeve").build({ w: 100, d: 50, h: 40, board: 1 });
    // Back 99 and left side 49 from crease to crease, the front half a thickness more up to its cut edge, the right side one thickness less because its glue flap lies inside the front.
    const row = 99.5 + 49 + 99 + 48;
    // The glue flap is 12 mm wide and slants by 8 % of the height at both ends.
    expect(boardOf(blank)).toBeCloseTo(row * 40 + 12 * (40 - 40 * 0.08), 6);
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
  const pathsIn = (dxf: string) => {
    const paths: { layer: string; closed: boolean; points: Point[] }[] = [];
    let now: (typeof paths)[number] | undefined;
    let x = 0;
    let vertex = false;
    let entity = "";
    for (const [code, value] of pairs(dxf)) {
      if (code === 0) {
        entity = value;
        vertex = value === "VERTEX";
        if (value === "POLYLINE") now = { layer: "", closed: false, points: [] };
        if (value === "SEQEND" && now) {
          paths.push(now);
          now = undefined;
        }
      }
      if (!now) continue;
      if (entity === "POLYLINE" && code === 8) now.layer = value;
      if (entity === "POLYLINE" && code === 70) now.closed = value === "1";
      if (vertex && code === 10) x = Number(value);
      if (vertex && code === 20) now.points.push([x, Number(value)]);
    }
    return paths;
  };
  const read = (dxf: string) => {
    const lengths: Record<string, number> = { CUT: 0, CREASE: 0, GLUE: 0 };
    for (const path of pathsIn(dxf)) lengths[path.layer] += lengthOf([path]);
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
  it.each(blanks)("shows a machine that takes every layer no line of the $id twice", ({ blank: box }) => {
    const pieces = pathsIn(toDxf(box, linesOf(box))).flatMap(({ layer, points, closed }) => points.flatMap((point, index) => (index || closed ? [{ layer, a: points[(index + points.length - 1) % points.length], b: point }] : [])));
    const twice: string[] = [];
    pieces.forEach(({ layer, a, b }, one) => {
      const part = (share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
      pieces.forEach((other, two) => {
        if (one !== two && onSegment(part(0.43), other.a, other.b) && onSegment(part(0.47), other.a, other.b)) twice.push(`${layer} ${a} to ${b} lies on ${other.layer} ${other.a} to ${other.b}`);
      });
    });
    expect(twice).toEqual([]);
    expect(pieces.filter(({ layer }) => layer === "GLUE").length > 0).toBe(box.panels.some(({ kind }) => kind === "glue"));
  });
  it("leads the glue over the flap and nowhere else", () => {
    for (const { id, blank: box } of blanks) {
      for (const { kind, outline, id: panel } of box.panels) {
        if (kind !== "glue") continue;
        const way = gluePath(outline);
        expect(way.length, `${id} ${panel}`).toBeGreaterThan(3);
        way.slice(1).forEach((to, index) => {
          const from = way[index];
          for (const share of [0, 0.25, 0.5, 0.75, 1]) {
            const point: Point = [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
            expect(contains(outline, point) && toEdge(outline, point) > 0.1, `${id} ${panel} at ${point}`).toBe(true);
          }
        });
      }
    }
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
  it("says how two pages go together so that both show the same place of the pattern", () => {
    const all = pagesOf(blanks[1].blank, "a4", 2);
    let joints = 0;
    all.pages.forEach((page, index) => {
      const { trims } = joinsOf(all, page);
      for (const { side, page: other } of trims) {
        joints += 1;
        const before = all.pages[other];
        const down = side === "top";
        // This page without its margin begins at the frame. That edge lies on the dashed line of the page before.
        const line = joinsOf(all, before).lines.find(([[x1, y1], [x2, y2]]) => (down ? y1 === y2 : x1 === x2));
        if (!line) throw new Error(`Page ${other + 1} has no line for page ${index + 1}.`);
        const shift: Point = down ? [0, line[0][1] - edge] : [line[0][0] - edge, 0];
        // What stands at the same place of the pattern now lies on top of each other.
        expect(before.part.x + shift[0]).toBeCloseTo(page.part.x, 9);
        expect(before.part.y + shift[1]).toBeCloseTo(page.part.y, 9);
        expect(down ? line[0][1] : line[0][0]).toBeCloseTo((down ? edge + before.part.h : edge + before.part.w) - overlap, 9);
      }
      // Whoever has a page before it has to cut, and nobody else.
      expect(trims.length).toBe(all.pages.filter(({ row, column }) => (row === page.row && column === page.column - 1) || (row === page.row - 1 && column === page.column)).length);
    });
    expect(joints).toBeGreaterThan(3);
  });
  it("has two halves of every mark that meet", () => {
    const all = pagesOf(blanks[1].blank, "a4", 2);
    const [first] = all.pages.filter(({ row, column }) => all.pages.some((other) => other.row === row && other.column === column + 1));
    const second = all.pages.find(({ row, column }) => row === first.row && column === first.column + 1);
    if (!second) throw new Error("There is no second page in the row.");
    const shift = first.part.w - overlap;
    // The long side of a half lies on the joint, its tip points away from it.
    const halves = (page: typeof first, moved: number) =>
      joinsOf(all, page).marks.flatMap((mark) => {
        const [a, tip, b] = mark.map(([x, y]): Point => [x + moved, y]);
        return a[0] === b[0] && Math.abs(a[0] - (edge + shift)) < 1e-6 ? [{ from: Math.min(a[1], b[1]), to: Math.max(a[1], b[1]), way: Math.sign(tip[0] - a[0]) }] : [];
      });
    const left = halves(first, 0);
    const right = halves(second, shift);
    expect(left).toHaveLength(2);
    expect(left.every(({ way }) => way === -1)).toBe(true);
    expect(right).toEqual(left.map((half) => ({ ...half, way: 1 })));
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
    const lines = hatches(glue.outline, 3);
    expect(lines.length).toBeGreaterThan(10);
    for (const [a, b] of lines) {
      expect(contains(glue.outline, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])).toBe(true);
      expect(Math.max(toEdge(glue.outline, a), toEdge(glue.outline, b))).toBeLessThan(1e-9);
    }
    expect(glueHatch(blank).match(/M/g)).toHaveLength(lines.length);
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
