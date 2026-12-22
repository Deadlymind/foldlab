"use client";
// Looking at the box from any side: with a mouse, one finger or two, or the keys.
import { type KeyboardEvent, type PointerEvent as Press, type RefObject, useCallback, useEffect, useMemo, useRef } from "react";
import { front, type Orbit } from "@/stage/camera";

export const nearest = 0.4;
export const farthest = 6;
const keep = (zoom: number): number => Math.min(farthest, Math.max(nearest, zoom));
const steep = (pitch: number): number => Math.min(85, Math.max(-85, pitch));
/** The shorter way round. */
const round = (degrees: number): number => ((((degrees + 180) % 360) + 360) % 360) - 180;

export type OrbitHands = {
  orbit: RefObject<Orbit>;
  /** Goes there smoothly, by the shorter way. */
  turnTo: (next: Partial<Orbit>) => void;
  zoomBy: (times: number) => void;
  dragging: RefObject<boolean>;
  hands: { onPointerDown: (event: Press<HTMLElement>) => void; onPointerMove: (event: Press<HTMLElement>) => void; onPointerUp: (event: Press<HTMLElement>) => void; onPointerCancel: (event: Press<HTMLElement>) => void; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void };
};

/** `tapped` is called for a press that did not turn into a drag. */
export function useOrbit(pane: RefObject<HTMLElement | null>, paint: () => void, tapped: (event: Press<HTMLElement>) => void): OrbitHands {
  const orbit = useRef<Orbit>({ ...front });
  const goal = useRef<Orbit | null>(null);
  const frame = useRef(0);
  const draw = useRef(paint);
  draw.current = paint;
  const tap = useRef(tapped);
  tap.current = tapped;
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const dragging = useRef(false);
  const moved = useRef(0);

  const turnTo = useCallback((next: Partial<Orbit>) => {
    const from = orbit.current;
    const to = { ...from, ...next };
    goal.current = { ...to, yaw: from.yaw + round(to.yaw - from.yaw) };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      orbit.current = goal.current;
      goal.current = null;
      draw.current();
      return;
    }
    if (frame.current) return;
    let before = performance.now();
    const step = (time: number) => {
      const end = goal.current;
      frame.current = 0;
      if (!end) return;
      const share = 1 - Math.exp(-Math.min(0.05, Math.max(0, time - before) / 1000) * 10);
      before = time;
      const now = orbit.current;
      const mix = (key: keyof Orbit) => now[key] + (end[key] - now[key]) * share;
      orbit.current = { yaw: mix("yaw"), pitch: mix("pitch"), zoom: mix("zoom"), x: mix("x"), y: mix("y") };
      const left = Math.max(Math.abs(end.yaw - orbit.current.yaw), Math.abs(end.pitch - orbit.current.pitch), Math.abs(end.zoom - orbit.current.zoom) * 100, Math.abs(end.x - orbit.current.x), Math.abs(end.y - orbit.current.y));
      if (left < 0.05) {
        orbit.current = end;
        goal.current = null;
      } else frame.current = requestAnimationFrame(step);
      draw.current();
    };
    frame.current = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const set = useCallback((next: Partial<Orbit>) => {
    goal.current = null;
    orbit.current = { ...orbit.current, ...next };
    draw.current();
  }, []);
  /** Zooms so that the place under the hand stays there. */
  const zoomAt = useCallback(
    (times: number, clientX: number, clientY: number) => {
      const box = pane.current?.getBoundingClientRect();
      if (!box) return;
      const { zoom, x, y } = orbit.current;
      const next = keep(zoom * times);
      const [px, py] = [clientX - box.left - box.width / 2, clientY - box.top - box.height / 2];
      set({ zoom: next, x: px + (x - px) * (next / zoom), y: py + (y - py) * (next / zoom) });
    },
    [pane, set],
  );
  const zoomBy = useCallback((times: number) => turnTo({ zoom: keep((goal.current ?? orbit.current).zoom * times) }), [turnTo]);

  useEffect(() => {
    const element = pane.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomAt(Math.exp(-Math.max(-240, Math.min(240, event.deltaY)) * (event.ctrlKey ? 0.006 : 0.0016)), event.clientX, event.clientY);
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => element.removeEventListener("wheel", wheel);
  }, [pane, zoomAt]);

  const hands = useMemo(() => {
    const release = (event: Press<HTMLElement>) => {
      const known = fingers.current.delete(event.pointerId);
      if (fingers.current.size) return;
      dragging.current = false;
      if (known && moved.current < 5 && event.type === "pointerup") tap.current(event);
    };
    return {
      onPointerDown: (event: Press<HTMLElement>) => {
        if (event.button > 1) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        if (!fingers.current.size) moved.current = 0;
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        dragging.current = true;
      },
      onPointerMove: (event: Press<HTMLElement>) => {
        const before = fingers.current.get(event.pointerId);
        if (!before) return;
        const [dx, dy] = [event.clientX - before.x, event.clientY - before.y];
        moved.current += Math.hypot(dx, dy);
        const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
        fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const { yaw, pitch, x, y } = orbit.current;
        if (other) {
          // Two fingers: what lies between them stays between them.
          const long = (from: { x: number; y: number }) => Math.max(20, Math.hypot(from.x - other.x, from.y - other.y));
          set({ x: x + dx / 2, y: y + dy / 2 });
          zoomAt(long({ x: event.clientX, y: event.clientY }) / long(before), (event.clientX + other.x) / 2, (event.clientY + other.y) / 2);
        } else if (event.shiftKey || event.buttons & 4) set({ x: x + dx, y: y + dy });
        else if (moved.current >= 5) set({ yaw: yaw + dx * 0.45, pitch: steep(pitch + dy * 0.4) });
      },
      onPointerUp: release,
      onPointerCancel: release,
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.target !== event.currentTarget) return;
        const { yaw, pitch } = goal.current ?? orbit.current;
        const by = event.shiftKey ? 45 : 10;
        if (event.key === "ArrowLeft") turnTo({ yaw: yaw - by });
        else if (event.key === "ArrowRight") turnTo({ yaw: yaw + by });
        else if (event.key === "ArrowUp") turnTo({ pitch: steep(pitch - by) });
        else if (event.key === "ArrowDown") turnTo({ pitch: steep(pitch + by) });
        else if (event.key === "+" || event.key === "=") zoomBy(1.25);
        else if (event.key === "-") zoomBy(0.8);
        else if (event.key === "0" || event.key === "Home") turnTo(front);
        else return;
        event.preventDefault();
      },
    };
  }, [set, turnTo, zoomAt, zoomBy]);

  return { orbit, turnTo, zoomBy, dragging, hands };
}
