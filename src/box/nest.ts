// How many blanks come out of one sheet, and where they lie. Every blank is
// described by its left and right edge at each height. Blanks in a row move
// together until those edges nearly touch, and rows do the same with their
// upper and lower edges, so flaps reach into the hollows of the next one.
import type { Blank } from "./blank";
import { boardOf, type Lines, lengthOf } from "./lines";
import type { Sheet } from "./design";
import { type Spot } from "./dxf";
import type { Point, Shape } from "./shapes";

export type Nest = {
  spots: Spot[];
  /** Blanks on one sheet. */
  each: number;
  sheets: number;
  /** Blanks on the last sheet, which may stay half empty. */
  last: number;
  /** Part of a full sheet that becomes box, 0 to 1. */
  used: number;
  /** For the whole quantity: metres of cut and crease, square metres of board bought and used, kilograms of box. */
  cut: number;
  crease: number;
  bought: number;
  board: number;
  kilograms: number;
  /** The smallest sheet that one blank fits on, for when it does not fit on this one. */
  needs: { width: number; height: number };
};

/** The extent of a shape in every narrow strip across it. */
type Outline = { low: Float64Array; high: Float64Array; along: number; across: number };

const strip = 1;
function outlineOf(shapes: readonly Shape[], w: number, h: number, vertical: boolean): Outline {
  const count = Math.max(1, Math.ceil((vertical ? w : h) / strip));
  const low = new Float64Array(count).fill(Number.POSITIVE_INFINITY);
  const high = new Float64Array(count).fill(Number.NEGATIVE_INFINITY);
  const across = ([x, y]: Point): readonly [number, number] => (vertical ? [x, y] : [y, x]);
  const note = (index: number, value: number) => {
    if (index < 0 || index >= count) return;
    if (value < low[index]) low[index] = value;
    if (value > high[index]) high[index] = value;
  };
  for (const shape of shapes) {
    shape.forEach((point, at) => {
      const [a1, b1] = across(point);
      const [a2, b2] = across(shape[(at + 1) % shape.length]);
      const from = Math.min(a1, a2);
      const to = Math.max(a1, a2);
      const first = Math.floor(from / strip + 1e-9);
      const last = Math.min(count - 1, Math.floor(to / strip - 1e-9));
      note(Math.min(first, count - 1), a1 <= a2 ? b1 : b2);
      note(Math.max(0, last), a1 <= a2 ? b2 : b1);
      if (to - from < 1e-9) {
        note(first, b1);
        note(first, b2);
        return;
      }
      const slope = (b2 - b1) / (a2 - a1);
      // The line at both ends of every strip it passes.
      for (let index = first; index <= last; index += 1) {
        note(index, b1 + slope * (Math.max(from, index * strip) - a1));
        note(index, b1 + slope * (Math.min(to, (index + 1) * strip) - a1));
      }
    });
  }
  return { low, high, along: vertical ? w : h, across: vertical ? h : w };
}

/** How far the second shape has to move away from the first, when it is also shifted along the strips. */
function apart(first: Outline, second: Outline, shift: number, gap: number): number {
  // One strip of slack on both sides, because the shapes are only known strip by strip.
  let far = Number.NEGATIVE_INFINITY;
  const pad = Math.ceil(gap / strip);
  for (let index = 0; index < second.low.length; index += 1) {
    const low = second.low[index];
    if (low === Number.POSITIVE_INFINITY) continue;
    const middle = index + Math.round(shift / strip);
    for (let near = middle - pad; near <= middle + pad; near += 1) {
      const high = first.high[near];
      if (high !== undefined && high - low > far) far = high - low;
    }
  }
  return far + gap;
}

type Way = { turn: Spot["turn"]; w: number; h: number; rows: Outline; columns: Outline };

export function nest(blank: Blank, lines: Lines, sheet: Sheet, grams: number): Nest {
  const { x, y, w, h } = blank.bounds;
  const shapes = blank.panels.map((panel) => panel.outline.map(([px, py]): Point => [px - x, py - y]));
  const way = (turn: Spot["turn"]): Way => {
    const wide = turn % 180 ? h : w;
    const tall = turn % 180 ? w : h;
    const turned = shapes.map((shape) => shape.map(([a, b]): Point => (turn === 90 ? [h - b, a] : turn === 180 ? [w - a, h - b] : turn === 270 ? [b, w - a] : [a, b])));
    return { turn, w: wide, h: tall, rows: outlineOf(turned, wide, tall, false), columns: outlineOf(turned, wide, tall, true) };
  };
  const width = sheet.width - 2 * sheet.margin;
  const height = sheet.height - 2 * sheet.margin;

  let best: Spot[] = [];
  for (const base of [0, 90] as const) {
    const one = way(base);
    const two = way((base + 180) as Spot["turn"]);
    if (one.w > width + 1e-6 || one.h > height + 1e-6) continue;
    // In a row, blanks may all lie the same way or take turns upside down.
    for (const pair of [[one, one], [one, two]] as const) {
      const steps = [apart(pair[0].rows, pair[1].rows, 0, sheet.gap), apart(pair[1].rows, pair[0].rows, 0, sheet.gap)];
      const row: { x: number; kind: 0 | 1 }[] = [];
      let at = 0;
      for (let index = 0; at + pair[index % 2].w <= width + 1e-6; index += 1) {
        const kind = (index % 2) as 0 | 1;
        row.push({ x: at, kind });
        at += steps[kind];
        if (row.length > 4000) break;
      }
      const length = (row.at(-1)?.x ?? 0) + one.w;
      const free = width - length;
      // The next row lies the same way or half turned, and may be shifted sideways within the space that is left.
      for (const flip of [false, true]) {
        const next = flip ? row.map((spot) => ({ x: length - spot.x - one.w, kind: spot.kind })) : row;
        const upper: readonly Way[] = pair;
        const lower: readonly Way[] = flip ? [pair[0] === one ? two : one, pair[1] === one ? two : one] : pair;
        const cover = (spots: typeof row, ways: readonly Way[], side: "low" | "high"): Float64Array => {
          const line = new Float64Array(Math.ceil(length / strip) + 2).fill(side === "low" ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY);
          for (const spot of spots) {
            const values = ways[spot.kind].columns[side];
            const start = Math.floor(spot.x / strip);
            for (let index = 0; index < values.length; index += 1) {
              // A blank that starts between two strips counts for both.
              for (const place of [start + index, start + index + 1]) {
                if (place < line.length) line[place] = side === "low" ? Math.min(line[place], values[index]) : Math.max(line[place], values[index]);
              }
            }
          }
          return line;
        };
        const under = { low: cover(row, upper, "low"), high: cover(row, upper, "high"), along: length, across: one.h };
        const over = { low: cover(next, lower, "low"), high: cover(next, lower, "high"), along: length, across: one.h };
        for (let shift = 0; shift <= free + 1e-6; shift += Math.max(1, Math.min(4, one.w / 40))) {
          const forth = apart(under, over, shift, sheet.gap);
          const back = apart(over, under, -shift, sheet.gap);
          if (forth <= 0 || back <= 0) break;
          const spots: Spot[] = [];
          let top = 0;
          for (let index = 0; top + one.h <= height + 1e-6; index += 1) {
            const odd = index % 2 === 1;
            for (const spot of odd ? next : row) spots.push({ x: sheet.margin + spot.x + (odd ? shift : 0), y: sheet.margin + top, turn: (odd ? lower : upper)[spot.kind].turn });
            top += odd ? back : forth;
            if (spots.length > 20000) break;
          }
          if (spots.length > best.length) best = spots;
        }
      }
    }
  }

  const each = best.length;
  const area = boardOf(blank);
  const sheets = each ? Math.ceil(sheet.quantity / each) : 0;
  const last = each ? sheet.quantity - (sheets - 1) * each : 0;
  const board = (area * sheet.quantity) / 1e6;
  return {
    spots: best,
    each,
    sheets,
    last,
    used: (each * area) / (sheet.width * sheet.height),
    cut: (lengthOf(lines.cut) * sheet.quantity) / 1000,
    crease: (lengthOf(lines.crease) * sheet.quantity) / 1000,
    bought: (sheets * sheet.width * sheet.height) / 1e6,
    board,
    kilograms: (board * grams) / 1000,
    needs: { width: Math.ceil(Math.max(w, h) + 2 * sheet.margin), height: Math.ceil(Math.min(w, h) + 2 * sheet.margin) },
  };
}

/** Sheets that one can buy. Paper has names, board goes by its size. */
export const sheets: readonly { name?: string; width: number; height: number }[] = [
  { name: "A4", width: 297, height: 210 },
  { name: "A3", width: 420, height: 297 },
  { width: 500, height: 350 },
  { width: 700, height: 500 },
  { width: 1000, height: 700 },
  { width: 1200, height: 800 },
];
