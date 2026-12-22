// The last few boxes that made way for another one. They stay in this browser.
import { type Design, readDesign } from "@/box/design";
import { readKey, writeKey } from "@/kit";
import { shelfName } from "./draft-name";

export type Earlier = { at: number; design: Design };
const room = 8;

export async function readShelf(): Promise<Earlier[]> {
  const kept = await readKey<unknown>(shelfName);
  if (!Array.isArray(kept)) return [];
  return kept.flatMap((one): Earlier[] => {
    const design = readDesign(one?.design);
    return design && typeof one.at === "number" ? [{ at: one.at, design }] : [];
  });
}

/** Puts a box in front of the others and lets go of the oldest. The same box is kept only once. */
export async function shelve(design: Design, taken?: number): Promise<Earlier[]> {
  const words = JSON.stringify(design);
  const rest = (await readShelf()).filter((one) => one.at !== taken && JSON.stringify(one.design) !== words);
  const next = [{ at: Date.now(), design }, ...rest].slice(0, room);
  await writeKey(shelfName, next);
  return next;
}
