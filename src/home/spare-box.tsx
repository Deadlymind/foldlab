import type { Blank } from "@/box/blank";
import type { Design } from "@/box/design";
import { groundsOf } from "@/box/print";
import { solid } from "@/box/solid";
import { solidShapes } from "@/draw/solid-picture";
import type { Format } from "./page-box";
import { best, standing, turning } from "./view-over";

/** The folding page where the browser has no WebGL: the same motion, drawn as plain shapes. */
export function SpareBox({ blank, format, design, fold }: { blank: Blank; format: Format; design: Design; fold: number }) {
  const share = turning(fold);
  const drawing = solid(blank, blank.pose(fold), { yaw: best.yaw * share, pitch: best.pitch * share }, 5);
  const { box } = drawing;
  const { x, y, w, h } = blank.bounds;
  const front = blank.panels[0].face;
  const { across, size } = standing(blank, format, fold);
  const panels = new Map(groundsOf(blank, design).map(({ panel, colour }) => [panel, colour]));
  // Flat it lies in its place on the page. Folded it stands where the other one would.
  const middle = x + w / 2;
  const left = middle + (front.x + front.w / 2 + across - middle) * share - (box.w * size) / 2;
  const top = front.y + (front.h - box.h * size) / 2;
  return (
    <svg className="spare-box" viewBox={`${x} ${y} ${w} ${h}`} aria-hidden="true">
      <g transform={`translate(${left} ${top}) scale(${size})`}>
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
