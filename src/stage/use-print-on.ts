"use client";
import { type RefObject, useEffect, useRef } from "react";
import type { Blank } from "@/box/blank";
import { linesOf } from "@/box/lines";
import type { PrintOf } from "@/draw/use-type";
import { loadPictures, paintPattern, textureScale } from "./paint";
import type { Stage } from "./stage";

/** Changes that follow each other faster than this are one motion of the hand. */
const rapid = 300;

/**
 * Keeps the print on the folded box up to date. While something is being
 * dragged it is painted coarsely, and sharply once the hand rests.
 */
export function usePrintOn(stage: Stage | null | undefined, blank: Blank, print: PrintOf, /** Pixels for one millimetre on the screen. */ sharp: RefObject<number>, done: () => void, creases = true): void {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const last = useRef(Number.NEGATIVE_INFINITY);
  const ready = useRef(done);
  ready.current = done;
  useEffect(() => {
    if (!stage || !print.type.ready) return;
    let active = true;
    let timer = 0;
    const hurried = performance.now() - last.current < rapid;
    last.current = performance.now();
    const { bounds } = blank;
    loadPictures(print.layers)
      // A picture that cannot be decoded is left out; everything else still prints.
      .catch(() => new Map())
      .then((images) => {
        if (!active) return;
        const put = (scale: number) => {
          canvas.current ??= document.createElement("canvas");
          paintPattern(canvas.current, bounds, scale, { blank, layers: print.layers, grounds: print.grounds, family: print.type.family, images, creases: creases ? linesOf(blank) : undefined });
          stage.setPrint(canvas.current, bounds);
          ready.current();
        };
        const full = textureScale(bounds, Math.max(3, sharp.current * 1.3));
        const quick = Math.min(full, 1300 / Math.max(bounds.w, bounds.h));
        put(hurried ? quick : full);
        if (hurried && quick < full) timer = window.setTimeout(() => put(full), rapid);
      });
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [stage, blank, print, sharp, creases]);
}
