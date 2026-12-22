// A pillow box: two panels that bulge, closed by four flaps on curved creases.
//
// Curved creases have an exact solution when the curved panel is part of a
// cylinder and the crease lies in one plane: the flap then either carries on as
// the same cylinder, or it is the mirror image of it in that plane. Let c(s) be
// how far the crease bows into the panel at the distance s from its middle. If
// the panel bulges by λ·c(s), the crease stays in a plane for every λ. At λ = 1
// that plane leans by 45°, so the mirrored flap stands square to the panel and
// closes the end. So the box first bulges with its flaps stretched out, then
// they snap in, the inner ones before the outer ones. Every panel is made of
// flat strips; while a flap snaps in, each strip turns around its own piece of
// the crease.
import { type Blank, during, type Facet, type Measures, type Panel } from "../blank";
import { apply, between, carry, join, type Mat, move, radians, turnAbout } from "../matrix";
import { boundsOf, clamp, type Point } from "../shapes";
import { lapOf } from "./walls";

/** The bow of an arc with a chord and a height, at a distance from its middle. */
function bow(chord: number, height: number): (s: number) => number {
  const radius = (chord * chord) / (8 * height) + height / 2;
  return (s) => Math.sqrt(Math.max(0, radius * radius - s * s)) - (radius - height);
}

/** How wide the bulging panel is from crease to crease, when its flat width is `wide`. */
function spread(wide: number, height: number, strips: number, bulge: number): number {
  const curve = bow(wide, height);
  let sum = 0;
  for (let index = 0; index < strips; index += 1) {
    const step = wide / strips;
    const rise = bulge * (curve(-wide / 2 + step * (index + 1)) - curve(-wide / 2 + step * index));
    sum += Math.sqrt(Math.max(0, step * step - rise * rise));
  }
  return sum;
}

export function pillow(measures: Measures, strips = 24): Blank {
  const { w, d, h, board } = measures;
  const high = d / 2;
  // The typed width is that of the closed box; the flat panel has to be a little wider.
  let low = w;
  let top = w * 1.6;
  for (let round = 0; round < 40; round += 1) {
    const middle = (low + top) / 2;
    if (spread(middle, high, strips, 1) < w) low = middle;
    else top = middle;
  }
  const wide = (low + top) / 2;
  const step = wide / strips;
  const curve = bow(wide, high);
  const c = Array.from({ length: strips + 1 }, (_, index) => Math.max(0, curve(-wide / 2 + step * index)));
  const lapStrips = clamp(Math.round(lapOf({ ...measures, w: wide }) / step), 1, 4);
  const lap = lapStrips * step;
  const notch = clamp(d * 0.24, 2, 11);

  /** How far the flap reaches at a distance from the middle; the outer one has a hollow for the thumb. */
  const reach = (s: number, outer: boolean): number => {
    // Just short of the opposite panel, so that the end closes over its whole height.
    const full = Math.max(0, 2 * curve(s) - board - 0.3);
    return outer && Math.abs(s) < notch ? Math.max(0, full - Math.sqrt(notch * notch - s * s)) : full;
  };
  const parts = 4;
  /** The free edge over one strip, from its left to its right end. */
  const rim = (index: number, outer: boolean): [number, number][] =>
    Array.from({ length: parts + 1 }, (_, part) => {
      const s = -wide / 2 + step * (index + part / parts);
      return [s + wide / 2, Math.max(0, curve(s)) - reach(s, outer)];
    });

  const panels: Panel[] = [];
  const facets: Facet[] = [];
  type Piece = { kind: "body" | "top" | "bottom" | "glue"; side: 0 | 1; index: number };
  const pieces: Piece[] = [];
  const add = (panel: Omit<Panel, "holes" | "face"> & { face?: Panel["face"] }) => panels.push({ ...panel, holes: [], face: panel.face ?? boundsOf(panel.outline) }) - 1;
  const upper = (x: number): Point[] => c.map((bowed, index): Point => [x + index * step, bowed]);
  const lower = (x: number): Point[] => c.map((bowed, index): Point => [x + index * step, h - bowed]);

  for (const side of [0, 1] as const) {
    const x = side * wide;
    const body = add({ id: side ? "back" : "front", name: side ? "Back" : "Front", kind: "wall", outline: [...upper(x), ...lower(x).reverse()], face: { x, y: high, w: wide, h: h - 2 * high } });
    for (let index = 0; index < strips; index += 1) {
      facets.push({ panel: body, holes: [], outline: [[x + index * step, c[index]], [x + (index + 1) * step, c[index + 1]], [x + (index + 1) * step, h - c[index + 1]], [x + index * step, h - c[index]]] });
      pieces.push({ kind: "body", side, index });
    }
    for (const where of ["top", "bottom"] as const) {
      const outer = side === 0;
      const rims = Array.from({ length: strips }, (_, index) => rim(index, outer));
      const level = (y: number): number => (where === "top" ? y : h - y);
      const free = rims.flatMap((points, index) => (index ? points.slice(1) : points)).map(([s, y]): Point => [x + s, level(y)]);
      const crease = (where === "top" ? upper(x) : lower(x)).slice(1, -1).reverse();
      const flap = add({ id: `${side ? "back" : "front"}-${where}`, name: "End flap", kind: "flap", outline: [...free, ...crease] });
      rims.forEach((points, index) => {
        facets.push({ panel: flap, holes: [], outline: [...points.map(([s, y]): Point => [x + s, level(y)]), [x + (index + 1) * step, level(c[index + 1])], [x + index * step, level(c[index])]] });
        pieces.push({ kind: where, side, index });
      });
    }
  }
  const slope = Math.min(lap * 0.5, h * 0.08);
  const tilt = (x: number) => (slope * -x) / lap;
  const glue = add({ id: "glue", name: "Glue flap", kind: "glue", outline: [[0, 0], [0, h], [-lap, h - slope], [-lap, slope]] });
  for (let index = 0; index < lapStrips; index += 1) {
    const a = -lap + index * step;
    const b = a + step;
    facets.push({ panel: glue, holes: [], outline: [[a, tilt(a)], [b, tilt(b)], [b, h - tilt(b)], [a, h - tilt(a)]] });
    pieces.push({ kind: "glue", side: 1, index });
  }

  const bounds = boundsOf(panels.flatMap((panel) => panel.outline));
  const centre = move(-(bounds.x + bounds.w / 2), bounds.y + bounds.h / 2, 0);

  const pose = (t: number): Mat[] => {
    const turned = 180 * during(t, 0.07, 0.4);
    const glued = 180 * during(t, 0.02, 0.18);
    const bulge = during(t, 0.4, 0.68);
    const inner = during(t, 0.66, 0.84);
    const outer = during(t, 0.82, 1);
    const apart = board * (turned / 180);
    // Where the strips meet, across the box: x to the side, z towards the viewer.
    const xs = [0];
    for (let index = 0; index < strips; index += 1) {
      const rise = bulge * (c[index + 1] - c[index]);
      xs.push(xs[index] + Math.sqrt(Math.max(0, step * step - rise * rise)));
    }
    // The panels grow narrower as they bulge; keep the middle where it was.
    const shift = (wide - xs[strips]) / 2;
    const z = (index: number): number => bulge * c[index] + apart;
    const direction = [(1 - bulge * bulge) / (1 + bulge * bulge), (2 * bulge) / (1 + bulge * bulge)] as const;
    const lie = join(centre, turnAbout([wide / 2, -h / 2, 0], [1, 0, 0], radians(-90 * during(t, 0.36, 0.72))));

    const front = (index: number): Mat => carry([[index * step, 0, 0], [(index + 1) * step, 0, 0], [index * step, -1, 0]], [[shift + xs[index], 0, z(index)], [shift + xs[index + 1], 0, z(index + 1)], [shift + xs[index], -1, z(index)]]);
    // The back is the front seen from behind: strip 0 of the back lies under the last strip of the front.
    const back = (index: number): Mat => {
      const a = strips - index;
      const b = a - 1;
      return carry([[wide + index * step, 0, 0], [wide + (index + 1) * step, 0, 0], [wide + index * step, -1, 0]], [[shift + xs[a], 0, -z(a)], [shift + xs[b], 0, -z(b)], [shift + xs[a], -1, -z(a)]]);
    };
    const swing = turnAbout([wide, 0, 0], [0, 1, 0], radians(turned));
    const flapOf = ({ side, index, kind }: Piece): Mat => {
      const open = side ? back(index) : front(index);
      const share = side ? inner : outer;
      if (!share) return open;
      const x = side * wide;
      const outward = kind === "top" ? 1 : -1;
      const y = (at: number): number => (kind === "top" ? -c[at] : -(h - c[at]));
      const from = [
        [x + index * step, y(index), 0],
        [x + (index + 1) * step, y(index + 1), 0],
        [x + index * step, y(index) + outward, 0],
      ] as const;
      const start = apply(open, from[0]);
      const sign = side ? -1 : 1;
      const closed = carry(from, [start, apply(open, from[1]), [start[0], start[1] + outward * direction[0], start[2] - sign * direction[1]]]);
      const now = between(open, closed, share, start);
      // The flaps of the back go in first and lie one thickness deeper.
      return side ? join(now, move(0, 0, -board * 1.2 * share)) : now;
    };
    return pieces.map((piece) => {
      if (piece.kind === "glue") {
        if (turned < 180) return join(lie, join(turnAbout([0, 0, 0], [0, 1, 0], radians(-glued)), move(0, 0, -board * 0.5 * (glued / 180))));
        // Glued to the free edge of the back, it goes where the back goes.
        return join(lie, join(back(strips - lapStrips + piece.index), move(2 * wide, 0, -board)));
      }
      if (piece.side === 1 && turned < 180) return join(lie, join(move(0, 0, -apart), swing));
      if (piece.kind === "body") return join(lie, piece.side ? back(piece.index) : front(piece.index));
      return join(lie, flapOf(piece));
    });
  };

  const at = (id: string): number => panels.findIndex((panel) => panel.id === id);
  return {
    panels,
    facets,
    joined: [[at("front"), at("back")], [at("front"), glue], ...(["front", "back"] as const).flatMap((body) => (["top", "bottom"] as const).map((where) => [at(body), at(`${body}-${where}`)] as const))],
    pose,
    steps: [
      { until: 0.02, text: "Score the blue lines, then cut along the red ones." },
      { until: 0.41, text: "Fold the blank in half and glue the narrow flap inside the back." },
      { until: 0.68, text: "Press the long edges together until the box opens." },
      { until: 1, text: "Push in the two back flaps, then the front ones. The bent board holds them shut." },
    ],
    rulers: [
      { measure: "w", from: [0, 0], to: [wide, 0], side: "top", clear: high },
      { measure: "d", from: [2 * wide, h / 2 - high], to: [2 * wide, h / 2 + high], side: "right" },
      { measure: "h", from: [0, 0], to: [0, h], side: "left", clear: lap },
    ],
    view: { yaw: 30, pitch: 32 },
    bounds,
  };
}
