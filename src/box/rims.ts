// What runs along the edge of every piece: a cut, a crease, or nothing at all
// where a curved panel only goes on in the next narrow strip. An edge can change
// half way, where the lid that hangs on it is narrower than the wall.
import type { Blank } from "./blank";
import { type Segment, shared } from "./lines";
import { boundsOf, distance, type Point } from "./shapes";

export type Edge = "cut" | "crease" | "none";
/** The corners of a loop and what the edge after each of them is. */
export type Rim = { points: readonly Point[]; edges: readonly Edge[] };

const near = 1e-3;
const known = new WeakMap<Blank, readonly (readonly Rim[])[]>();

/** The outline of every facet, followed by its holes. */
export function rimsOf(blank: Blank): readonly (readonly Rim[])[] {
  const before = known.get(blank);
  if (before) return before;
  const holds = new Set(blank.joined.flatMap(([a, b]) => [`${a}-${b}`, `${b}-${a}`]));
  const facets = blank.facets.map(({ outline, panel }) => ({ panel, box: boundsOf(outline), edges: outline.map((point, index): Segment => [point, outline[(index + 1) % outline.length]]) }));
  const rims = blank.facets.map((facet, index) => {
    const { box, edges, panel } = facets[index];
    const beside = facets.filter((other, at) => at !== index && other.box.x <= box.x + box.w + near && other.box.x + other.box.w >= box.x - near && other.box.y <= box.y + box.h + near && other.box.y + other.box.h >= box.y - near);
    const points: Point[] = [];
    const kinds: Edge[] = [];
    const put = (point: Point, kind: Edge) => {
      points.push(point);
      kinds.push(kind);
    };
    for (const edge of edges) {
      const stretches = beside
        .flatMap((other) => other.edges.flatMap((side) => {
          const common = shared(edge, side);
          return common ? [{ ...common, kind: (other.panel === panel ? "none" : holds.has(`${panel}-${other.panel}`) ? "crease" : "cut") as Edge }] : [];
        }))
        .sort((a, b) => a.from - b.from);
      let at = 0;
      let from = edge[0];
      for (const stretch of stretches) {
        if (stretch.from - at > near) put(from, "cut");
        if (stretch.to <= at + near) continue;
        put(stretch.from < at ? from : stretch.start, stretch.kind);
        at = stretch.to;
        from = stretch.end;
      }
      if (distance(edge[0], edge[1]) - at > near) put(from, "cut");
    }
    return [{ points, edges: kinds }, ...facet.holes.map((hole) => ({ points: hole, edges: hole.map((): Edge => "cut") }))];
  });
  known.set(blank, rims);
  return rims;
}
