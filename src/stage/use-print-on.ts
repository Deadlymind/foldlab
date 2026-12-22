"use client";
import { type RefObject, useCallback, useEffect, useRef } from "react";
import type { Blank } from "@/box/blank";
import { linesOf } from "@/box/lines";
import type { PrintOf } from "@/draw/use-type";
import { loadPictures, paintPattern, textureScale } from "./paint";
import type { Stage } from "./stage";

/** Changes that follow each other faster than this are one motion of the hand. */
const rapid = 300;

/**
 * Keeps the print on the folded box up to date. While something is being
 * dragged it is painted coarsely, and sharply once the hand rests. Returns what
 * prints it once more if it has become too coarse for the screen, as after zooming in.
 */
export function usePrintOn(stage: Stage | null | undefined, blank: Blank, print: PrintOf, /** Pixels for one millimetre on the screen. */ sharp: RefObject<number>, done: () => void, creases = true): () => void {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const last = useRef(Number.NEGATIVE_INFINITY);
  const ready = useRef(done);
  ready.current = done;
  /** Prints at a scale, once its pictures are loaded. Also how finely it was printed last, and whether a finer print is on its way. */
  const press = useRef<{ put: (scale: number) => void; scale: number; waits: boolean } | undefined>(undefined);
  useEffect(() => {
    if (!stage || !print.type.ready) return;
    let active = true;
    let timer = 0;
    const hurried = performance.now() - last.current < rapid;
    last.current = performance.now();
    const { bounds } = blank;
    loadPictures(print.layers).then((images) => {
      if (!active) return;
      const put = (scale: number) => {
        press.current = { put, scale, waits: false };
        canvas.current ??= document.createElement("canvas");
        paintPattern(canvas.current, bounds, scale, { blank, layers: print.layers, grounds: print.grounds, family: print.type.family, images, creases: creases ? linesOf(blank) : undefined });
        stage.setPrint(canvas.current, bounds);
        ready.current();
      };
      const full = fine(bounds, sharp.current);
      const quick = Math.min(full, 1300 / Math.max(bounds.w, bounds.h));
      put(hurried ? quick : full);
      if (!hurried || quick === full || !press.current) return;
      press.current.waits = true;
      timer = window.setTimeout(() => put(full), rapid);
    });
    return () => {
      active = false;
      press.current = undefined;
      clearTimeout(timer);
    };
  }, [stage, blank, print, sharp, creases]);
  return useCallback(() => {
    const now = press.current;
    const wanted = fine(blank.bounds, sharp.current);
    if (now && !now.waits && wanted > now.scale * 1.3) now.put(wanted);
  }, [blank, sharp]);
}

const fine = (bounds: Blank["bounds"], pixels: number): number => textureScale(bounds, Math.max(3, pixels * 1.3));
