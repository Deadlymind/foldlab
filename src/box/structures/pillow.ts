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
// the crease. The flaps of the back end up inside those of the front, so their
// creases lie one thickness of board further in.
import { type Blank, during, type Facet, type Measures, type Panel } from "../blank";
import { apply, between, carry, join, type Mat, move, radians, turnAbout } from "../matrix";
import { boundsOf, clamp, type Point } from "../shapes";
import { lapOf, spans } from "./walls";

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
  const { d, board } = measures;
  const { w, h: tall } = spans(measures);
  const half = board / 2;
  // The two panels lie on each other at the sides, and the outside of each is one thickness from the middle there.
  const high = d / 2 - board;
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
  /** The crease runs straight over every strip. How far it bows at a distance from the middle. */
  const creaseAt = (s: number): number => {
    const at = clamp((s + wide / 2) / step, 0, strips);
    const index = Math.min(strips - 1, Math.floor(at));
    return c[index] + (c[index + 1] - c[index]) * (at - index);
  };

  /** How far the flap reaches at a distance from the middle; the outer one has a hollow for the thumb. */
  const reach = (s: number, outer: boolean): number => {
    // Just short of the opposite panel, so that the end closes over its whole height. In the corners it still begins off the crease.
    const bowed = creaseAt(s);
    const full = Math.max(2 * bowed - 0.3, 0.9 * bowed);
    return outer && Math.abs(s) < notch ? Math.max(0, full - Math.sqrt(notch * notch - s * s)) : full;
  };
  const parts = 4;
  /** Where the crease begins at the sides: at the end of the front, and one thickness further in on the back. */
  const begin = (side: 0 | 1): number => side * board;
  /** The free edge over one strip, from its left to its right end. */
  const rim = (index: number, side: 0 | 1): [number, number][] =>
    Array.from({ length: parts + 1 }, (_, part) => {
      const s = -wide / 2 + step * (index + part / parts);
      return [s + wide / 2, begin(side) + creaseAt(s) - reach(s, side === 0)];
    });

  const panels: Panel[] = [];
  const facets: Facet[] = [];
  type Piece = { kind: "body" | "top" | "bottom" | "glue"; side: 0 | 1; index: number };
  const pieces: Piece[] = [];
  const add = (panel: Omit<Panel, "holes" | "face"> & { face?: Panel["face"] }) => panels.push({ ...panel, holes: [], face: panel.face ?? boundsOf(panel.outline) }) - 1;
  const upper = (side: 0 | 1): Point[] => c.map((bowed, index): Point => [side * wide + index * step, begin(side) + bowed]);
  const lower = (side: 0 | 1): Point[] => upper(side).map(([x, y]): Point => [x, tall - y]);

  for (const side of [0, 1] as const) {
    const x = side * wide;
    const [over, under] = [upper(side), lower(side)];
    const body = add({ id: side ? "back" : "front", name: side ? "Back" : "Front", kind: "wall", outline: [...over, ...[...under].reverse()], face: { x, y: begin(side) + high, w: wide, h: tall - 2 * (begin(side) + high) } });
    for (let index = 0; index < strips; index += 1) {
      facets.push({ panel: body, holes: [], outline: [over[index], over[index + 1], under[index + 1], under[index]] });
      pieces.push({ kind: "body", side, index });
    }
    for (const where of ["top", "bottom"] as const) {
      const rims = Array.from({ length: strips }, (_, index) => rim(index, side));
      const level = (y: number): number => (where === "top" ? y : tall - y);
      const free = rims.flatMap((points, index) => (index ? points.slice(1) : points)).map(([s, y]): Point => [x + s, level(y)]);
      const edge = where === "top" ? over : under;
      const crease = edge.slice(1, -1).reverse();
      const flap = add({ id: `${side ? "back" : "front"}-${where}`, name: "End flap", kind: "flap", outline: [...free, ...crease] });
      rims.forEach((points, index) => {
        facets.push({ panel: flap, holes: [], outline: [...points.map(([s, y]): Point => [x + s, level(y)]), edge[index + 1], edge[index]] });
        pieces.push({ kind: where, side, index });
      });
    }
  }
  // It is glued to the inside of the back. Its ends run along the creases there, clear of the flaps that turn in on them.
  const ends = Array.from({ length: lapStrips + 1 }, (_, index): Point => [(index - lapStrips) * step, begin(1) + c[lapStrips - index] + half + 0.4]);
  const glue = add({ id: "glue", name: "Glue flap", kind: "glue", outline: [...ends, ...ends.map(([x, y]): Point => [x, tall - y]).reverse()] });
  for (let index = 0; index < lapStrips; index += 1) {
    const [a, b] = [ends[index], ends[index + 1]];
    facets.push({ panel: glue, holes: [], outline: [a, b, [b[0], tall - b[1]], [a[0], tall - a[1]]] });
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
    // Folded over, the two panels lie on each other: their middles are one thickness apart.
    const apart = half * (turned / 180);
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
    const lie = join(centre, turnAbout([wide / 2, -tall / 2, 0], [1, 0, 0], radians(-90 * during(t, 0.36, 0.72))));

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
      const y = (at: number): number => (kind === "top" ? -(begin(side) + c[at]) : begin(side) + c[at] - tall);
      const from = [
        [x + index * step, y(index), 0],
        [x + (index + 1) * step, y(index + 1), 0],
        [x + index * step, y(index) + outward, 0],
      ] as const;
      const start = apply(open, from[0]);
      const sign = side ? -1 : 1;
      const closed = carry(from, [start, apply(open, from[1]), [start[0], start[1] + outward * direction[0], start[2] - sign * direction[1]]]);
      return between(open, closed, share, start);
    };
    return pieces.map((piece) => {
      if (piece.kind === "glue") {
        if (turned < 180) return join(lie, join(move(0, 0, apart - board * (glued / 180)), turnAbout([0, 0, 0], [0, 1, 0], radians(-glued))));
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
    board,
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
      { measure: "d", from: [2 * wide, (tall - d) / 2], to: [2 * wide, (tall + d) / 2], side: "right" },
      { measure: "h", from: [0, -half], to: [0, tall + half], side: "left", clear: lap },
    ],
    view: { yaw: 30, pitch: 32 },
    bounds,
  };
}
