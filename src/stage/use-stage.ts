"use client";
import { type RefObject, useEffect, useState } from "react";
import { fleckTile } from "./flecks";
import { Stage } from "./stage";

/** `undefined` while it is on its way, `null` where the browser cannot do it. */
export type StageState = { stage: Stage | null | undefined; /** Goes up when something arrived that has to be drawn. */ turn: number };

export function useStage(canvas: RefObject<HTMLCanvasElement | null>, wanted = true): StageState {
  const [state, setState] = useState<StageState>({ stage: undefined, turn: 0 });
  useEffect(() => {
    const element = canvas.current;
    if (!wanted || !element) return;
    let made: Stage | undefined;
    let active = true;
    const start = () => {
      try {
        const stage = new Stage(element);
        made = stage;
        setState(({ turn }) => ({ stage, turn: turn + 1 }));
        fleckTile()
          .then((tile) => {
            if (!active || made !== stage) return;
            stage.setFlecks(tile);
            setState(({ turn }) => ({ stage, turn: turn + 1 }));
          })
          // Plain board without fibres is still board.
          .catch(() => undefined);
      } catch {
        setState(({ turn }) => ({ stage: null, turn: turn + 1 }));
      }
    };
    const lose = (event: Event) => {
      event.preventDefault();
      if (made) made.lost = true;
      made = undefined;
      setState(({ turn }) => ({ stage: null, turn: turn + 1 }));
    };
    element.addEventListener("webglcontextlost", lose);
    element.addEventListener("webglcontextrestored", start);
    start();
    return () => {
      active = false;
      element.removeEventListener("webglcontextlost", lose);
      element.removeEventListener("webglcontextrestored", start);
      made?.dispose();
      setState(({ turn }) => ({ stage: undefined, turn }));
    };
  }, [canvas, wanted]);
  return state;
}
