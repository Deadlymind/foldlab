"use client";
// What every part of the workspace needs to know about the box on the table.
import { createContext, useContext } from "react";
import type { Blank } from "@/box/blank";
import type { Finding } from "@/box/checks";
import type { Design, Item } from "@/box/design";
import type { Surface } from "@/box/print";
import type { Structure } from "@/box/structures";
import type { Unit } from "@/draw/measure-field";
import type { PrintOf } from "@/draw/use-type";
import type { Shown } from "./settings";
import type { Change } from "./use-box";

/** A panel, and maybe one piece of print on it. */
export type Selection = { area: string; item?: string };
export type Tab = "print" | "colour" | "board" | "sheet";

export type Bench = {
  design: Design;
  change: Change;
  structure: Structure;
  blank: Blank;
  /** Everything that can be printed on, "around" first. */
  surfaces: readonly Surface[];
  print: PrintOf;
  selection: Selection | undefined;
  select: (next: Selection | undefined) => void;
  /** What is selected, as long as it is still there. */
  surface: Surface | undefined;
  item: Item | undefined;
  findings: readonly Finding[];
  unit: Unit;
  shown: Shown;
  /** Adds print to the selected panel, or to the main one, and selects it. */
  addText: () => void;
  addMark: () => void;
  pickPicture: () => void;
  /** Goes to the field where the words are written. */
  write: () => void;
  /** Brings the settings up on a phone, where they lie at the lower edge. */
  showSettings: () => void;
};

const BenchContext = createContext<Bench | undefined>(undefined);
export const BenchProvider = BenchContext.Provider;
export function useBench(): Bench {
  const bench = useContext(BenchContext);
  if (!bench) throw new Error("This part belongs into the workspace.");
  return bench;
}
