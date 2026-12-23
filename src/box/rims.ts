// What runs along the edge of every piece: a cut, a crease, or nothing at all
// where a curved panel only goes on in the next narrow strip. An edge can change
// half way, where the lid that hangs on it is narrower than the wall.
import type { Blank } from "./blank";
import { type Segment, shared } from "./lines";
import { boundsOf, distance, type Point, type Shape } from "./shapes";

export type Edge = "cut" | "crease" | "none";
/** The corners of a loop and what the edge after each of them is. */
export type Rim = { points: readonly Point[]; edges: readonly Edge[] };
/** A stretch where two pieces hold together: a crease, or the joint between two strips of a curved panel. */
export type Seam = { one: number; two: number; from: Point; to: Point };

type Piece = { panel: number; outline: Shape; holes: readonly Shape[] };
type Found = { rims: readonly (readonly Rim[])[]; seams: readonly Seam[] };
const near = 1e-3;

function trace(pieces: readonly Piece[], joined: Blank["joined"]): Found {
  const holds = new Set(joined.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  const all = pieces.map(({ outline, panel }, index) => ({ index, panel, box: boundsOf(outline), edges: outline.map((point, at): Segment => [point, outline[(at + 1) % outline.length]]) }));
  const seams: Seam[] = [];
  const rims = pieces.map((piece, index) => {
    const { box, edges, panel } = all[index];
    const beside = all.filter((other) => other.index !== index && other.box.x <= box.x + box.w + near && other.box.x + other.box.w >= box.x - near && other.box.y <= box.y + box.h + near && other.box.y + other.box.h >= box.y - near);
    const points: Point[] = [];
    const kinds: Edge[] = [];
    const put = (point: Point, kind: Edge) => {
      points.push(point);
      kinds.push(kind);
    };
    for (const edge of edges) {
      const stretches = beside
        .flatMap((other) =>
          other.edges.flatMap((side) => {
            const common = shared(edge, side);
            return common ? [{ ...common, other: other.index, kind: (other.panel === panel ? "none" : holds.has(`${panel}-${other.panel}`) ? "crease" : "cut") as Edge }] : [];
          }),
        )
        .sort((a, b) => a.from - b.from);
      let at = 0;
      let from = edge[0];
      for (const stretch of stretches) {
        if (stretch.kind !== "cut" && stretch.other > index) seams.push({ one: index, two: stretch.other, from: stretch.start, to: stretch.end });
        if (stretch.from - at > near) put(from, "cut");
        if (stretch.to <= at + near) continue;
        put(stretch.from < at ? from : stretch.start, stretch.kind);
        at = stretch.to;
        from = stretch.end;
      }
      if (distance(edge[0], edge[1]) - at > near) put(from, "cut");
    }
    return [{ points, edges: kinds }, ...piece.holes.map((hole) => ({ points: hole, edges: hole.map((): Edge => "cut") }))];
  });
  return { rims, seams };
}

const known = new WeakMap<Blank, Found>();
function find(blank: Blank): Found {
  const found = known.get(blank) ?? trace(blank.facets, blank.joined);
  known.set(blank, found);
  return found;
}
/** The outline of every facet, followed by its holes. */
export const rimsOf = (blank: Blank): readonly (readonly Rim[])[] => find(blank).rims;
/** Every stretch where two pieces hold together, once. */
export const seamsOf = (blank: Blank): readonly Seam[] => find(blank).seams;
/** The outline of every panel, followed by its holes. */
export const panelRims = (blank: Blank): readonly (readonly Rim[])[] =>
  trace(
    blank.panels.map(({ outline, holes }, panel) => ({ panel, outline, holes })),
    blank.joined,
  ).rims;
