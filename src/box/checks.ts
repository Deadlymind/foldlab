// What one would regret after printing: type too small to read, pictures too
// coarse, words that vanish into the board.
import type { Blank } from "./blank";
import { contrast } from "./colour";
import { colourOf, type Design } from "./design";
import { panelAt } from "./hits";
import type { Layer } from "./print";

export type Finding = {
  kind: "small" | "coarse" | "faint";
  /** Where it is: the surface and the item on it. */
  area: string;
  item: string;
  /** Points, dots per inch, or how many times lighter one colour is than the other. */
  value: number;
};

const point = 72 / 25.4;
export const smallestType = 5;
export const coarsest = 150;
export const faintest = 1.8;

export function checksOf(blank: Blank, design: Pick<Design, "stock" | "ink" | "accent" | "areas">, layers: readonly Layer[]): Finding[] {
  return layers.flatMap(({ surface, placed }) =>
    placed.flatMap(({ item, w, at, marks }): Finding[] => {
      const found = (kind: Finding["kind"], value: number): Finding => ({ kind, area: surface.id, item: item.id, value });
      if (item.kind === "picture") {
        const dots = item.pixels / (w / 25.4);
        return dots < coarsest ? [found("coarse", Math.round(dots))] : [];
      }
      if (item.kind !== "text") return [];
      const sizes = marks.flatMap((mark) => (mark.kind === "text" ? [mark.size * point] : []));
      if (!sizes.length) return [];
      const least = Math.min(...sizes);
      const panel = panelAt(blank, [at[4], at[5]]);
      const id = panel === undefined ? surface.id : blank.panels[panel].id;
      const ground = colourOf(design, (Object.hasOwn(design.areas, id) ? design.areas[id].fill : undefined) ?? "stock");
      const clear = contrast(colourOf(design, item.colour), ground);
      return [...(least < smallestType ? [found("small", Math.round(least * 10) / 10)] : []), ...(clear < faintest ? [found("faint", Math.round(clear * 10) / 10)] : [])];
    }),
  );
}
