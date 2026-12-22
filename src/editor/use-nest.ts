"use client";
import { useDeferredValue, useMemo } from "react";
import type { Blank } from "@/box/blank";
import type { Design } from "@/box/design";
import { linesOf } from "@/box/lines";
import { type Nest, nest } from "@/box/nest";

/**
 * The sheet with as many blanks as fit. Trying all the ways to lay them takes a
 * few hundredths of a second, so typing goes first and the sheet follows.
 */
export function useNest(blank: Blank, design: Pick<Design, "sheet" | "weight">, wanted: boolean): { found: Nest | undefined; blank: Blank; sheet: Design["sheet"]; late: boolean } {
  const asked = useMemo(() => ({ blank, sheet: design.sheet, weight: design.weight, wanted }), [blank, design.sheet, design.weight, wanted]);
  const now = useDeferredValue(asked);
  const found = useMemo(() => (now.wanted ? nest(now.blank, linesOf(now.blank), now.sheet, now.weight) : undefined), [now]);
  return { found, blank: now.blank, sheet: now.sheet, late: now !== asked };
}
