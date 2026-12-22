"use client";
import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Folding = {
  /** 0 is flat, 1 is closed. For what is shown on the page. */
  fold: number;
  /** The same, up to date within a frame. For what is drawn. */
  now: RefObject<number>;
  /** Where it is heading. Moves are counted from here, so quick ones add up. */
  goal: RefObject<number>;
  playing: boolean;
  goTo: (goal: number) => void;
  toggle: () => void;
};

/**
 * The motion of folding. It eases towards where it was sent, or runs through by
 * itself; every frame calls `onFrame`, and nothing runs while nothing moves.
 */
export function useFolding(onFrame: () => void, start = 0): Folding {
  const now = useRef(start);
  const goal = useRef(start);
  const speed = useRef(0);
  const frame = useRef(0);
  const [fold, setFold] = useState(start);
  const [playing, setPlaying] = useState(false);
  const paint = useRef(onFrame);
  paint.current = onFrame;

  const run = useCallback(() => {
    if (frame.current) return;
    let before = performance.now();
    const step = (time: number) => {
      const passed = Math.min(0.05, Math.max(0, time - before) / 1000);
      before = time;
      if (speed.current) {
        goal.current = Math.min(1, Math.max(0, goal.current + speed.current * passed));
        if (goal.current === (speed.current > 0 ? 1 : 0)) {
          speed.current = 0;
          setPlaying(false);
        }
      }
      now.current += (goal.current - now.current) * (still() ? 1 : 1 - Math.exp(-passed * 14));
      if (Math.abs(goal.current - now.current) < 0.0008) now.current = goal.current;
      setFold(now.current);
      paint.current();
      frame.current = now.current === goal.current && !speed.current ? 0 : requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, []);
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    },
    [],
  );

  const goTo = useCallback(
    (next: number) => {
      speed.current = 0;
      goal.current = Math.min(1, Math.max(0, next));
      setPlaying(false);
      run();
    },
    [run],
  );
  const toggle = useCallback(() => {
    if (speed.current) {
      goTo(now.current);
      return;
    }
    // Closed boxes open again, a little faster than they were folded.
    if (still()) {
      goTo(now.current > 0.98 ? 0 : 1);
      return;
    }
    speed.current = now.current > 0.98 ? -0.5 : 0.24;
    setPlaying(true);
    run();
  }, [goTo, run]);

  return { fold, now, goal, playing, goTo, toggle };
}
