// What lies under a point of the pattern: a piece of print, or a panel.
import type { Blank } from "./blank";
import type { Flat, Layer, Placed, Surface } from "./print";
import { contains, type Point } from "./shapes";

/** The panel under a point, by its place in the list. */
export function panelAt(blank: Blank, point: Point): number | undefined {
  const index = blank.panels.findIndex(({ outline, holes }) => contains(outline, point) && !holes.some((hole) => contains(hole, point)));
  return index < 0 ? undefined : index;
}

/** The way back through a flat motion. */
export function back([a, b, c, d, e, f]: Flat, [x, y]: Point): Point {
  const size = a * d - b * c;
  return [(d * (x - e) - c * (y - f)) / size, (a * (y - f) - b * (x - e)) / size];
}

/** The topmost piece of print under a point. `slack` makes small things easier to hit. */
export function itemAt(layers: readonly Layer[], point: Point, slack = 0): { surface: Surface; placed: Placed } | undefined {
  for (const { surface, placed } of [...layers].reverse()) {
    for (const one of [...placed].reverse()) {
      const [x, y] = back(one.at, point);
      if (Math.abs(x) <= one.w / 2 + slack && Math.abs(y) <= one.h / 2 + slack) return { surface, placed: one };
    }
  }
  return undefined;
}

/** Where a point lies on a surface as one reads it, from 0 to 1 across and down. */
export function shareOn({ x, y, w, h, turn }: Surface, [px, py]: Point): { x: number; y: number } {
  const angle = (-turn * Math.PI) / 180;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: (c * (px - x) - s * (py - y)) / w + 0.5, y: (s * (px - x) + c * (py - y)) / h + 0.5 };
}
