"use client";
// Moving, sizing and turning print on the pattern by hand.
import { type PointerEvent as Press, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { type Item, mostItems } from "@/box/design";
import { panelAt, shareOn } from "@/box/hits";
import { place, type Surface, unitOf } from "@/box/print";
import type { Point } from "@/box/shapes";
import { useBench } from "./bench";
import { areaOf, carry, patch } from "./changes";

export type Grip = "move" | "size" | "turn";
export type Guides = { surface: Surface; across: boolean; down: boolean } | undefined;
/** Pixels: how near the middle catches, and how far a click may slip before it is a drag. */
const near = 6;
const slip = 3;

/** The largest size that still shows: type is never set wider or taller than its panel. */
export function effective(item: Item, surface: Surface, bench: Pick<ReturnType<typeof useBench>, "design" | "print">): number {
  if (item.kind !== "text") return item.size;
  const sizes = place(item, surface, bench.design, bench.print.type.measure).marks.flatMap((mark) => (mark.kind === "text" ? [mark.size] : []));
  return sizes.length ? Math.min(item.size, Math.max(...sizes) / unitOf(surface)) : item.size;
}
const rounded = (value: number, digits = 4): number => Math.round(value * 10 ** digits) / 10 ** digits;

export function useGrips(sheet: RefObject<HTMLDivElement | null>) {
  const bench = useBench();
  const now = useRef(bench);
  now.current = bench;
  const [guides, setGuides] = useState<Guides>();
  const [held, setHeld] = useState<Grip>();
  const stop = useRef<(() => void) | undefined>(undefined);
  /** Whether the last press became a drag. The click that follows it then means nothing. */
  const dragged = useRef(false);
  useEffect(() => () => stop.current?.(), []);

  const take = useCallback(
    (event: Press<HTMLElement>, grip: Grip, from: Surface, item: Item) => {
      const box = sheet.current?.getBoundingClientRect();
      if (event.button || !box) return;
      event.stopPropagation();
      stop.current?.();
      const { blank } = now.current;
      const scale = box.width / blank.bounds.w;
      const onSheet = (x: number, y: number): Point => [(x - box.left) / scale + blank.bounds.x, (y - box.top) / scale + blank.bounds.y];
      const start = onSheet(event.clientX, event.clientY);
      const middle = place(item, from, now.current.design, now.current.print.type.measure).at;
      const centre: Point = [middle[4], middle[5]];
      const first = { x: event.clientX, y: event.clientY };
      const { pointerId } = event;
      const label = `${grip}-${item.id}-${event.timeStamp}`;
      const reach = Math.max(1e-6, Math.hypot(start[0] - centre[0], start[1] - centre[1]));
      const angle = Math.atan2(start[1] - centre[1], start[0] - centre[0]);
      let area = from;
      let moving = false;
      dragged.current = false;

      const move = (next: PointerEvent) => {
        if (next.pointerId !== pointerId) return;
        if (!moving) {
          if (Math.hypot(next.clientX - first.x, next.clientY - first.y) < slip) return;
          moving = true;
          dragged.current = true;
          setHeld(grip);
        }
        const point = onSheet(next.clientX, next.clientY);
        const { change, surfaces, select } = now.current;
        if (grip === "size") {
          const size = Math.min(3, Math.max(0.02, (item.size * Math.hypot(point[0] - centre[0], point[1] - centre[1])) / reach));
          change((design) => patch(design, area.id, item.id, { size: rounded(effective({ ...item, size }, area, now.current)) }), label);
          return;
        }
        if (grip === "turn") {
          const turned = item.turn + ((Math.atan2(point[1] - centre[1], point[0] - centre[0]) - angle) * 180) / Math.PI;
          const round = Math.round(turned / 90) * 90;
          const turn = Math.abs(turned - round) < 4 ? round : Math.round(turned);
          change((design) => patch(design, area.id, item.id, { turn: ((((turn + 180) % 360) + 360) % 360) - 180 }), label);
          return;
        }
        // Print that is carried over another panel lands on it. Print that runs around the walls stays there.
        const under = area.id === "around" ? undefined : panelAt(blank, point);
        const over = under === undefined ? undefined : surfaces.find(({ id }) => id === blank.panels[under].id);
        // A panel that is full does not take it.
        const to = over && (over.id === area.id || areaOf(now.current.design, over.id).items.length < mostItems) ? over : area;
        const wanted = shareOn(to, [centre[0] + point[0] - start[0], centre[1] + point[1] - start[1]]);
        const catches = { across: Math.abs(wanted.x - 0.5) * to.w * scale < near && !next.altKey, down: Math.abs(wanted.y - 0.5) * to.h * scale < near && !next.altKey };
        const at = { x: catches.across ? 0.5 : rounded(Math.min(1, Math.max(0, wanted.x))), y: catches.down ? 0.5 : rounded(Math.min(1, Math.max(0, wanted.y))) };
        const before = area;
        area = to;
        change((design) => (before.id === to.id ? patch(design, to.id, item.id, at) : carry(design, before, item.id, to, at)), label);
        if (before.id !== to.id) select({ area: to.id, item: item.id });
        setGuides(catches.across || catches.down ? { surface: to, ...catches } : undefined);
      };
      const end = (next?: Event) => {
        if (next instanceof PointerEvent && next.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        stop.current = undefined;
        setGuides(undefined);
        setHeld(undefined);
      };
      stop.current = () => end();
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    },
    [sheet],
  );
  return { take, guides, held, dragged };
}
