// Where new print goes, so that it can be seen at once and does not land on what is there.
import { contrast } from "@/box/colour";
import { type Colour, colourOf, type Design, type Item, type PictureItem, text, motif, newId } from "@/box/design";
import { type Surface, unitOf } from "@/box/print";
import { areaOf } from "./changes";
import type { Raster } from "./pictures";

/** The one of the three colours that stands out best from a panel. */
export function clearest(design: Design, area: string, wanted: Colour): Colour {
  const ground = colourOf(design, areaOf(design, area).fill ?? "stock");
  const clear = (colour: Colour) => contrast(colourOf(design, colour), ground);
  if (clear(wanted) >= 3) return wanted;
  return (["ink", "accent", "stock"] as const).reduce<Colour>((best, colour) => (clear(colour) > clear(best) ? colour : best), wanted);
}

/** The height on the panel that is furthest from everything else on it. */
export function freeHeight(items: readonly Pick<Item, "y">[]): number {
  if (!items.length) return 0.5;
  const far = (y: number) => Math.min(...items.map((item) => Math.abs(item.y - y)));
  return [0.5, 0.25, 0.75, 0.12, 0.88].reduce((best, y) => (far(y) > far(best) + 0.01 ? y : best), 0.5);
}

export const newText = (design: Design, surface: Surface, words: string): Item => text(newId(design.areas), words, { y: freeHeight(areaOf(design, surface.id).items), size: surface.id === "around" ? 0.3 : 0.16, colour: clearest(design, surface.id, "ink") });
export const newMark = (design: Design, surface: Surface): Item => motif(newId(design.areas), "sun", { y: freeHeight(areaOf(design, surface.id).items), size: 0.3, colour: clearest(design, surface.id, "accent") });

/** A picture as large as it can be with a little space around it. */
export function newPicture(design: Design, surface: Surface, { src, ratio, pixels, name }: Raster, place?: { x: number; y: number }): PictureItem {
  const width = Math.min(surface.w * 0.8, surface.h * 0.8 * ratio);
  return { id: newId(design.areas), kind: "picture", src, ratio, pixels, name, x: place?.x ?? 0.5, y: place?.y ?? 0.5, turn: 0, colour: "ink", size: Math.min(3, Math.max(0.01, Math.round((width / unitOf(surface)) * 1e4) / 1e4)) };
}
