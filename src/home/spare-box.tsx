import { type Blank, during } from "@/box/blank";
import type { Design } from "@/box/design";
import { groundsOf } from "@/box/print";
import { solid } from "@/box/solid";
import { solidShapes } from "@/draw/solid-picture";

/** The folding page where the browser has no WebGL: the same motion, drawn as plain shapes. */
export function SpareBox({ blank, design, fold }: { blank: Blank; design: Design; fold: number }) {
  const share = during(fold, 0.04, 0.62);
  const drawing = solid(blank, blank.pose(fold), { yaw: 28 * share, pitch: 15 * share }, 5);
  const { box } = drawing;
  const { x, y, w, h } = blank.bounds;
  const front = blank.panels[0].face;
  const panels = new Map(groundsOf(blank, design).map(({ panel, colour }) => [panel, colour]));
  // Flat it lies in its place on the page; folded it stands where its front was.
  const left = x + (w - box.w) / 2 + (front.x + front.w / 2 - x - w / 2) * share;
  const top = front.y + (front.h - box.h) / 2;
  return (
    <svg className="spare-box" viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true">
      <g transform={`translate(${left} ${top})`}>
        {solidShapes(drawing, { stock: design.stock, inside: design.inside, panels }, box, 1).map(({ d, colour, cuts }, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are in drawing order and have no other name
          <g key={index}>
            <path d={d} fill={colour} fillRule="evenodd" />
            <path d={cuts} className="solid-cut" />
          </g>
        ))}
      </g>
    </svg>
  );
}
