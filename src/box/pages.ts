// Laying a pattern out on sheets of paper that a home printer can take.
import type { Blank } from "./blank";
import type { Point, Rect } from "./shapes";
import { contains } from "./shapes";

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
