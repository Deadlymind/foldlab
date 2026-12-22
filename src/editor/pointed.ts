"use client";
// The panel under the pointer, wherever the pointer is: on the pattern, on the
// folded box or in the list. It changes with every movement of the hand, so it
// lives outside of the workspace and only wakes the parts that show it.
import { useSyncExternalStore } from "react";

let pointed: string | undefined;
const listeners = new Set<() => void>();

export function pointAt(panel: string | undefined): void {
  if (panel === pointed) return;
  pointed = panel;
  for (const listener of listeners) listener();
}
export const pointedNow = (): string | undefined => pointed;
export function onPointed(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const usePointed = (): string | undefined => useSyncExternalStore(onPointed, pointedNow, () => undefined);
