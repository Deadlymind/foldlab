import type { Layer, Mark, Surface } from "@/box/print";
import { matrix } from "@/box/svg";
import { isRtl } from "@/box/type";

/** One mark of the print, as a part of a drawing on the page. */
export function PrintMark({ mark }: { mark: Mark }) {
  const transform = matrix(mark.at);
  if (mark.kind === "path") return <path d={mark.d} fill={mark.colour} fillRule="evenodd" transform={transform} />;
  if (mark.kind === "picture") return <image href={mark.src} x={-mark.w / 2} y={-mark.h / 2} width={mark.w} height={mark.h} preserveAspectRatio="none" transform={transform} />;
  const rtl = isRtl(mark.text);
  const anchor = rtl && mark.anchor !== "middle" ? (mark.anchor === "start" ? "end" : "start") : mark.anchor;
  return (
    <text className="print" transform={transform} fontSize={mark.size} fontWeight={mark.weight} style={{ fontStretch: `${mark.stretch}%` }} textAnchor={anchor} direction={rtl ? "rtl" : "ltr"} textLength={mark.width} lengthAdjust={mark.width ? "spacingAndGlyphs" : undefined} fill={mark.colour}>
      {mark.text}
    </text>
  );
}

/** All print, each layer cut off at the edge of its panel, or where `area` ends. `name` keeps the clip paths of several drawings apart. */
export function Print({ layers, name, area = ({ clip }) => clip }: { layers: readonly Layer[]; name: string; area?: (surface: Surface) => string }) {
  return layers.map(({ surface, placed }) => (
    <g key={surface.id} clipPath={`url(#${name}-${surface.id})`}>
      <clipPath id={`${name}-${surface.id}`}>
        <path d={area(surface)} />
      </clipPath>
      {placed.flatMap(({ item, marks }) => marks.map((mark, index) => <PrintMark key={`${item.id}-${index}`} mark={mark} />))}
    </g>
  ));
}
