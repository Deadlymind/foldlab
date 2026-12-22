import { t } from "@/i18n";
import type { Design } from "./design";
import { structureOf } from "./structures";

/** What a box is called: the first words on its front, or else its kind. */
export function titleOf(design: Design): string {
  for (const id of ["front", "lid", "lid-top", "base", "back", "around"]) {
    const items = Object.hasOwn(design.areas, id) ? design.areas[id].items : [];
    for (const item of items) if (item.kind === "text" && item.text.trim()) return item.text.trim().replace(/\s+/g, " ").slice(0, 60);
  }
  return t(structureOf(design.structure).name);
}
