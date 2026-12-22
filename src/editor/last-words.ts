// The last change before the page goes away. The store takes its time, and what
// it begins while a page closes is thrown away by the browser. This is written
// at once, and handed back the next time the editor opens.
import { type Design, readDesign } from "@/box/design";
import { draftName } from "./draft-name";

const place = `${draftName}-last`;
export type LeftBehind = { at: number; design: Design };

export function leaveBehind(design: Design): void {
  try {
    localStorage.setItem(place, JSON.stringify({ at: Date.now(), design }));
  } catch {
    // Too large, or not allowed. An older one must not pass for the last one.
    clearLeft();
  }
}

export function leftBehind(): LeftBehind | undefined {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(place) ?? "null");
    if (typeof kept !== "object" || !kept || !("at" in kept) || typeof kept.at !== "number" || !("design" in kept)) return undefined;
    const design = readDesign(kept.design);
    return design && { at: kept.at, design };
  } catch {
    return undefined;
  }
}

export function clearLeft(): void {
  try {
    localStorage.removeItem(place);
  } catch {
    // Then there was nothing to clear.
  }
}
