// Boxes that are four walls in a row: the tuck-end carton, the open box and the sleeve.
import { assemble, type Blank, type Measures, type Ruler, type Step } from "../blank";
import { end, flapOf, spans, tube } from "./walls";

const cut: Step = { until: 0.02, text: "Score the blue lines, then cut along the red ones." };
const wrap = (until: number): Step => ({ until, text: "Fold the walls and glue the narrow flap inside the front." });
const close = (until: number): Step => ({ until, text: "Turn in the two small flaps, close the base and tuck its tab in behind the front." });

const walls = ["right", "back", "left", "front"];
/** They run from outside to outside, half a thickness beyond the creases, so each is as long as it says. */
const rulers = (measures: Measures, clear = 0): Ruler[] => {
  const { w, d } = spans(measures);
  const half = measures.board / 2;
  return [
    { measure: "w", from: [-half, 0], to: [w + half, 0], side: "top" },
    { measure: "d", from: [-d - half, 0], to: [half, 0], side: "top", clear },
    { measure: "h", from: [w + half, 0], to: [w + half, measures.h], side: "right" },
  ];
};

export const carton = (measures: Measures): Blank =>
  assemble([...tube(measures, { top: true, bottom: true, to: 0.42 }), ...end(measures, "bottom", 0.4, 0.72), ...end(measures, "top", 0.7, 1)], {
    board: measures.board,
    around: walls,
    steps: [cut, wrap(0.42), close(0.71), { until: 1, text: "Fill the box and close the top the same way." }],
    rulers: rulers(measures, flapOf(measures)),
    view: { yaw: 32, pitch: 20 },
  });

export const open = (measures: Measures): Blank =>
  assemble([...tube(measures, { bottom: true, to: 0.56 }), ...end(measures, "bottom", 0.54, 1)], {
    board: measures.board,
    around: walls,
    steps: [cut, wrap(0.56), close(1)],
    rulers: rulers(measures),
    view: { yaw: 32, pitch: 32 },
  });

export const sleeve = (measures: Measures): Blank =>
  assemble(tube(measures, { to: 1 }), {
    board: measures.board,
    around: walls,
    steps: [cut, wrap(1)],
    rulers: rulers(measures),
    view: { yaw: 36, pitch: 26 },
  });
