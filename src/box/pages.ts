// Laying a pattern out on sheets of paper that a home printer can take.
import type { Blank } from "./blank";
import { contains, type Point, type Rect, type Shape } from "./shapes";

export type PaperId = "a4" | "a3" | "letter" | "full";
export const papers: Record<PaperId, { name: string; width: number; height: number }> = {
  a4: { name: "A4", width: 210, height: 297 },
  a3: { name: "A3", width: 297, height: 420 },
  letter: { name: "US Letter", width: 215.9, height: 279.4 },
  full: { name: "One page at full size", width: 0, height: 0 },
};

/** White edge that printers leave, room for the caption below, and how much two pages share. */
export const edge = 8;
export const foot = 14;
export const overlap = 8;
/** The line to check the scale with: its length in the unit that people measure in, and how high above the lower edge of the paper it lies. */
export const checkLine = { mm: 20, in: 25.4 } as const;
export const checkRise = 13.5;
/** What a PDF page can measure at most, in millimetres. */
const limit = 5080;

export type Page = {
  /** Position in the grid, from 1. */
  row: number;
  column: number;
  /** The part of the pattern on this page, in pattern millimetres. */
  part: Rect;
};
export type Pages = { width: number; height: number; rows: number; columns: number; pages: Page[] };
/** What stands on a page to lay the next ones against it. Everything is in millimetres of the paper, from its upper left corner. */
export type Joins = {
  /** Where the edges of the pages to the right and below go. */
  lines: readonly (readonly [Point, Point])[];
  /** Halves of small squares in the margin. Each finds its other half when two pages lie right. */
  marks: readonly Shape[];
  /** The margins that have to come off, and the page that the edge under them is laid on, counted from 0. */
  trims: readonly { side: "left" | "top"; page: number }[];
};

/** From the middle of a mark to its corner, and how far its middle is from the frame. */
const half = 1.6;
const off = 2;

/**
 * Pages share a strip. The margin of the next one comes off along its frame, and
 * the edge is laid on the dashed line of the one before: only then do both show
 * the same part of the pattern at the same place.
 */
export function joinsOf({ pages }: Pages, page: Page): Joins {
  const beside = (row: number, column: number): number => pages.findIndex((other) => other.row === page.row + row && other.column === page.column + column);
  const [before, after, above, below] = [beside(0, -1), beside(0, 1), beside(-1, 0), beside(1, 0)];
  const [left, top, right, bottom] = [edge, edge, edge + page.part.w, edge + page.part.h];
  const lines: [Point, Point][] = [];
  const marks: Shape[] = [];
  /** Half a square whose long side lies on the line, above and below the frame. `way` says to which side it points. */
  const upright = (x: number, way: 1 | -1) => {
    for (const y of [top - off, bottom + off]) marks.push([[x, y - half], [x + way * half, y], [x, y + half]]);
  };
  // Rows are put together first. After that only the outer margins are left.
  const level = (y: number, way: 1 | -1) => {
    for (const x of [...(before < 0 ? [left - off] : []), ...(after < 0 ? [right + off] : [])]) marks.push([[x - half, y], [x, y + way * half], [x + half, y]]);
  };
  if (after >= 0) {
    lines.push([[right - overlap, top], [right - overlap, bottom]]);
    upright(right - overlap, -1);
  }
  if (below >= 0) {
    lines.push([[left, bottom - overlap], [right, bottom - overlap]]);
    level(bottom - overlap, -1);
  }
  if (before >= 0) upright(left, 1);
  if (above >= 0) level(top, 1);
  return { lines, marks, trims: [...(before < 0 ? [] : [{ side: "left" as const, page: before }]), ...(above < 0 ? [] : [{ side: "top" as const, page: above }])] };
}

function crosses(blank: Blank, { x, y, w, h }: Rect): boolean {
  const right = x + w;
  const bottom = y + h;
  const inside = ([px, py]: Point) => px > x && px < right && py > y && py < bottom;
  return blank.panels.some(({ outline }) => {
    if (outline.some(inside) || contains(outline, [x + w / 2, y + h / 2])) return true;
    return outline.some(([x1, y1], index) => {
      const [x2, y2] = outline[(index + 1) % outline.length];
      // Clip the line to the page; what is left of it is what the page shows.
      let from = 0;
      let to = 1;
      for (const [start, change, low, high] of [
        [x1, x2 - x1, x, right],
        [y1, y2 - y1, y, bottom],
      ]) {
        if (Math.abs(change) < 1e-9) {
          if (start <= low || start >= high) return false;
          continue;
        }
        const a = (low - start) / change;
        const b = (high - start) / change;
        from = Math.max(from, Math.min(a, b));
        to = Math.min(to, Math.max(a, b));
      }
      return to - from > 1e-6;
    });
  });
}

export function pagesOf(blank: Blank, paper: PaperId, bleed = 0): Pages {
  const room = bleed + 1;
  const area = { x: blank.bounds.x - room, y: blank.bounds.y - room, w: blank.bounds.w + 2 * room, h: blank.bounds.h + 2 * room };
  if (paper === "full") {
    const width = Math.min(limit, Math.max(area.w + 2 * edge, 80));
    return { width, height: Math.min(limit, area.h + 2 * edge + foot), rows: 1, columns: 1, pages: [{ row: 1, column: 1, part: { x: area.x - (width - 2 * edge - area.w) / 2, y: area.y, w: width - 2 * edge, h: area.h } }] };
  }
  const { width, height } = papers[paper];
  const options = ([[width, height], [height, width]] as const).map(([wide, tall]) => {
    const w = wide - 2 * edge;
    const h = tall - 2 * edge - foot;
    const count = (length: number, one: number) => (length <= one ? 1 : Math.ceil((length - overlap) / (one - overlap)));
    const columns = count(area.w, w);
    const rows = count(area.h, h);
    // The pattern sits in the middle of the pages together, so that no page gets only a sliver.
    const left = area.x - (columns * w - (columns - 1) * overlap - area.w) / 2;
    const top = area.y - (rows * h - (rows - 1) * overlap - area.h) / 2;
    const pages: Page[] = [];
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const part = { x: left + column * (w - overlap), y: top + row * (h - overlap), w, h };
        if (crosses(blank, part)) pages.push({ row: row + 1, column: column + 1, part });
      }
    }
    return { width: wide, height: tall, rows, columns, pages };
  });
  return options[0].pages.length <= options[1].pages.length ? options[0] : options[1];
}
