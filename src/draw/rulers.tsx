"use client";
import { type CSSProperties, type PointerEvent as Press, useRef } from "react";
import type { Blank, Measure, Measures, Ruler } from "@/box/blank";
import { clamp } from "@/box/shapes";
import type { Structure } from "@/box/structures";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { MeasureField } from "./measure-field";
import { inUnit, pulled, type Unit } from "./numbers";

export const measureNames: Record<Measure, string> = { w: "Width", d: "Depth", h: "Height" };
const millimetreNames: Record<Measure, string> = { w: "Width in millimetres", d: "Depth in millimetres", h: "Height in millimetres" };
const inchNames: Record<Measure, string> = { w: "Width in inches", d: "Depth in inches", h: "Height in inches" };

/** Pixels that a press may slip before it is a pull. */
const slip = 3;
/** Pixels that a ruler needs beside the drawing: above and below, and to the sides, where the number lies across. */
const reach = { top: 46, bottom: 46, left: 64, right: 64 };
/** How much room the rulers need around a blank, in pixels. Many of them fit into the hollows of the outline. */
export function roomAround({ bounds, rulers }: Blank): { top: number; right: number; bottom: number; left: number } {
  const room = { top: 14, right: 14, bottom: 14, left: 14 };
  for (const { side, from, to, clear = 0 } of rulers) {
    const free = side === "top" ? Math.min(from[1], to[1]) - clear - bounds.y : side === "bottom" ? bounds.y + bounds.h - Math.max(from[1], to[1]) - clear : side === "left" ? Math.min(from[0], to[0]) - clear - bounds.x : bounds.x + bounds.w - Math.max(from[0], to[0]) - clear;
    // Half of what is free counts, because a small screen shows it at half the size.
    room[side] = Math.max(room[side], reach[side] - Math.max(0, free) * 0.6);
  }
  return room;
}

function placeOf({ side, from, to, clear = 0 }: Ruler, { x, y }: Blank["bounds"]): CSSProperties {
  const mm = (value: number) => `calc(var(--mm) * ${value.toFixed(3)})`;
  const left = Math.min(from[0], to[0]) - x;
  const top = Math.min(from[1], to[1]) - y;
  if (side === "top" || side === "bottom") {
    const width = mm(Math.abs(to[0] - from[0]));
    return side === "top" ? { left: mm(left), width, bottom: `calc(100% - var(--mm) * ${(top - clear).toFixed(3)})`, "--clear": mm(clear) } as CSSProperties : { left: mm(left), width, top: mm(top + clear), "--clear": mm(clear) } as CSSProperties;
  }
  const height = mm(Math.abs(to[1] - from[1]));
  return side === "right" ? { top: mm(top), height, left: mm(left + clear), "--clear": mm(clear) } as CSSProperties : { top: mm(top), height, right: `calc(100% - var(--mm) * ${(left - clear).toFixed(3)})`, "--clear": mm(clear) } as CSSProperties;
}

type Props = {
  blank: Blank;
  structure: Structure;
  measures: Measures;
  unit?: Unit;
  onChange: (measure: Measure, value: number) => void;
  /** Called when a handle is taken and let go, so that the drawing can keep its scale in between. */
  onHold?: (held: boolean) => void;
};

/** The three measures, written on the drawing the way a draughtsman does. Numbers are typed, line ends are dragged. */
export function Rulers({ blank, structure, measures, unit = "mm", onChange, onHold }: Props) {
  useLocale();
  const drag = useRef<{ at: number; from: number; scale: number; moves: boolean } | null>(null);
  return blank.rulers.map((ruler) => {
    const { measure, side } = ruler;
    const upright = side === "left" || side === "right";
    const range = structure.range(measure, measures);
    const long = Math.max(1e-6, Math.abs(upright ? ruler.to[1] - ruler.from[1] : ruler.to[0] - ruler.from[0]));
    const press = (event: Press<HTMLSpanElement>) => {
      if (event.button) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.setPointerCapture(event.pointerId);
      const box = event.currentTarget.parentElement?.getBoundingClientRect();
      const pixels = box ? (upright ? box.height : box.width) : 1;
      // A line that shows a measure larger or smaller than it is moves by that much more or less.
      drag.current = { at: upright ? event.clientY : event.clientX, from: measures[measure], scale: Math.max(1e-6, pixels / long) * (long / measures[measure]), moves: false };
      onHold?.(true);
    };
    const pull = (event: Press<HTMLSpanElement>) => {
      const start = drag.current;
      if (!start) return;
      const moved = (upright ? event.clientY : event.clientX) - start.at;
      // A hand that only trembles on the handle leaves a size like 62.5 as it is.
      start.moves ||= Math.abs(moved) >= slip;
      if (start.moves) onChange(measure, clamp(pulled(start.from + moved / start.scale, unit), range[0], range[1]));
    };
    const release = () => {
      if (!drag.current) return;
      drag.current = null;
      onHold?.(false);
    };
    return (
      <div key={measure} className="ruler" data-side={side} style={placeOf(ruler, blank.bounds)}>
        <MeasureField label={unit === "in" ? t(inchNames[measure]) : t(millimetreNames[measure])} value={measures[measure]} range={range} unit={unit} suffix="" onChange={(value) => onChange(measure, value)} />
        {/* Where the fields stand below the drawing, it still says how long each line is. */}
        <span className="ruler-number" aria-hidden="true" translate="no">
          {inUnit(measures[measure], unit)}
        </span>
        <span className="ruler-grip" title={t("Drag to change")} aria-hidden="true" onPointerDown={press} onPointerMove={pull} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} />
      </div>
    );
  });
}
