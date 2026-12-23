// Everything that can be done to a box, as functions from one design to the next.
import type { Blank, Measure } from "@/box/blank";
import { type Area, type Colour, type Design, type Item, mostItems, newId, usualWeight } from "@/box/design";
import { type Surface, unitOf } from "@/box/print";
import { type Say, starter } from "@/box/starter";
import { fitted, type StructureId, structureOf, thickestFor } from "@/box/structures";

const nothing: Area = { items: [] };

export const areaOf = (design: Pick<Design, "areas">, id: string): Area => (Object.hasOwn(design.areas, id) ? design.areas[id] : nothing);
export const itemOf = (design: Pick<Design, "areas">, area: string, id: string | undefined): Item | undefined => areaOf(design, area).items.find((item) => item.id === id);
const put = (design: Design, id: string, area: Area): Design => ({ ...design, areas: { ...design.areas, [id]: area } });

/** Adds a piece of print on top of the others. */
export const add = (design: Design, area: string, item: Item): Design => {
  const now = areaOf(design, area);
  return now.items.length >= mostItems ? design : put(design, area, { ...now, items: [...now.items, item] });
};

export function patch<Kind extends Item>(design: Design, area: string, id: string, change: Partial<Kind>): Design {
  const now = areaOf(design, area);
  const item = now.items.find((one) => one.id === id);
  if (!item || Object.entries(change).every(([key, value]) => item[key as keyof Item] === value)) return design;
  return put(design, area, { ...now, items: now.items.map((one) => (one.id === id ? ({ ...one, ...change } as Item) : one)) });
}

export const remove = (design: Design, area: string, id: string): Design => {
  const now = areaOf(design, area);
  return put(design, area, { ...now, items: now.items.filter((item) => item.id !== id) });
};

/** Moves an item in front of its neighbour, or behind it. */
export function reorder(design: Design, area: string, id: string, by: 1 | -1): Design {
  const now = areaOf(design, area);
  const from = now.items.findIndex((item) => item.id === id);
  const to = from + by;
  if (from < 0 || to < 0 || to >= now.items.length) return design;
  const items = [...now.items];
  [items[from], items[to]] = [items[to], items[from]];
  return put(design, area, { ...now, items });
}

/** A copy a little further down, so that it does not hide what it was made from. */
export function duplicate(design: Design, area: string, id: string): { design: Design; id: string } {
  const item = itemOf(design, area, id);
  if (!item || areaOf(design, area).items.length >= mostItems) return { design, id };
  const copy = { ...item, id: newId(design.areas), x: Math.min(1, item.x + 0.04), y: Math.min(1, item.y + 0.06) };
  return { design: add(design, area, copy), id: copy.id };
}

/** Carries an item over to another panel. It keeps the size that it has in millimetres. */
export function carry(design: Design, from: Surface, id: string, to: Surface, place: { x: number; y: number }): Design {
  const item = itemOf(design, from.id, id);
  if (!item || areaOf(design, to.id).items.length >= mostItems) return design;
  return add(remove(design, from.id, id), to.id, { ...item, ...place, size: Math.min(3, Math.max(0.01, (item.size * unitOf(from)) / unitOf(to))) });
}

export const fill = (design: Design, area: string, colour: Colour | undefined): Design => {
  const { items } = areaOf(design, area);
  return put(design, area, colour === undefined || colour === "stock" ? { items } : { items, fill: colour });
};
export const clear = (design: Design, area: string): Design => put(design, area, nothing);

/** Puts the same print on another panel, with names of its own. */
export function copyTo(design: Design, from: string, to: string): Design {
  const area = areaOf(design, from);
  let next = put(design, to, { ...area, items: [] });
  for (const item of area.items) next = add(next, to, { ...item, id: newId(next.areas) });
  return next;
}

const swaps = [["front", "back"], ["left", "right"], ["lid", "base"], ["above", "below"], ["top", "bottom"]] as const;
/** The panel on the other side of the box, if there is one that can be printed. */
export function across(surfaces: readonly Surface[], id: string): Surface | undefined {
  for (const [one, two] of swaps) {
    const words = id.split("-");
    const at = words.findIndex((word) => word === one || word === two);
    if (at < 0) continue;
    words[at] = words[at] === one ? two : one;
    const other = surfaces.find((surface) => surface.id === words.join("-"));
    if (other) return other;
  }
  return undefined;
}

export const measured = (design: Design, measure: Measure, value: number): Design => ({ ...design, ...fitted(design.structure, { w: design.w, d: design.d, h: design.h, board: design.board, [measure]: value }) });
/** Another board. The box keeps its size, so board that is too thick for it is taken no thicker than it can be. */
export const onBoard = (design: Design, { board, weight, inside }: Pick<Design, "board" | "weight" | "inside">): Design => ({ ...design, board: Math.min(board, thickestFor(design.structure, design)), weight, inside });
/** The same board thicker or thinner. Its weight goes along the way it usually does for board of that thickness. */
export function thicker(design: Design, thickness: number): Design {
  const { board, inside } = onBoard(design, { ...design, board: Math.round(thickness * 100) / 100 });
  const usual = usualWeight(design.board);
  const weight = design.weight === usual ? usualWeight(board) : Math.round((design.weight * usualWeight(board) * 100) / usual) / 100;
  return { ...design, board, inside, weight: Math.min(3000, Math.max(40, weight)) };
}
export const inColours = (design: Design, { stock, ink, accent }: Pick<Design, "stock" | "ink" | "accent">): Design => ({ ...design, stock, ink, accent });

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Nobody has set its measures yet. */
const isSampleSize = ({ structure, w, d, h }: Design): boolean => same([w, d, h], [structureOf(structure).sample.w, structureOf(structure).sample.d, structureOf(structure).sample.h]);
/** Whether measures that somebody has set had to give way, because the new structure cannot be built in them. */
export const hadToGiveWay = (before: Design, after: Design): boolean => !isSampleSize(before) && !same([before.w, before.d, before.h], [after.w, after.d, after.h]);
/**
 * The same box in another structure. What has not been changed yet is exchanged
 * for the sample of the new one; own print and own measures come along. The
 * print of the main panel stays on the main panel, and it returns to its place
 * when one goes back.
 */
export function restructured(design: Design, id: StructureId, say: Say): Design {
  if (design.structure === id) return design;
  const before = structureOf(design.structure);
  const after = structureOf(id);
  const { w, d, h, board } = design;
  const size = fitted(id, isSampleSize(design) ? { ...after.sample, board } : { w, d, h, board });
  let areas = design.areas;
  if (same(areas, starter(say, before.id).areas)) areas = starter(say, id).areas;
  else if (before.main !== after.main) areas = { ...areas, [after.main]: areaOf(design, before.main), [before.main]: areaOf(design, after.main) };
  const next = { ...design, ...size, structure: id, areas };
  // Print that ran around the walls has no place where the walls are not in a row.
  if (!areaOf(next, after.main).items.length && areaOf(next, "around").items.length && !after.build(next).around) return copyTo(next, "around", after.main);
  return next;
}

/** The middle of the board on the screen, for things that are added without pointing at a panel. */
export const mainSurface = (blank: Blank, surfaces: readonly Surface[], main: string): Surface => surfaces.find((surface) => surface.id === main) ?? surfaces[blank.around ? 1 : 0];
