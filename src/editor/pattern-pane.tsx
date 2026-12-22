"use client";
import { type CSSProperties, type MouseEvent, type PointerEvent as Press, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { pagesOf } from "@/box/pages";
import { shapeData } from "@/box/lines";
import { motifs } from "@/box/motifs";
import type { Item } from "@/box/design";
import type { Surface } from "@/box/print";
import { DrawingBoard } from "@/draw/drawing-board";
import { Pattern, viewBoxOf } from "@/draw/pattern";
import { Rulers } from "@/draw/rulers";
import { t } from "@/i18n";
import type { Options } from "@/output/options";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { measured } from "./changes";
import { pointAt, usePointed } from "./pointed";
import { type Guides, useGrips } from "./use-grips";

export const mostZoom = 8;
/** A place on the screen, and the same place as a part of the drawing. */
type Held = { x: number; y: number; u: number; v: number };

/** What an item is called: its words, the name of its mark, or the name of its picture. */
export const nameOfItem = (item: Item): string => (item.kind === "text" ? item.text.trim().replace(/\s+/g, " ") || t("Empty text") : item.kind === "motif" ? t(motifs[item.motif].name) : item.name || t("Picture"));

/** The lines that come and go: what is pointed at, what is selected, the middle that something caught, and the pages of the printer. */
function Marks({ guides, options }: { guides: Guides; options: Options }) {
  const { blank, surface, selection, shown } = useBench();
  const pointed = usePointed();
  const panel = (id: string | undefined) => blank.panels.find((one) => one.id === id);
  const outlineOf = (id: string | undefined): string | undefined => {
    if (id === "around" && blank.around) return blank.around.panels.map((index) => shapeData(blank.panels[index].outline)).join("");
    const found = panel(id);
    return found && shapeData(found.outline, found.holes);
  };
  const bleed = options.print ? options.bleed : 0;
  const pages = useMemo(() => (shown.pages ? pagesOf(blank, options.paper, bleed).pages : []), [blank, shown.pages, options.paper, bleed]);
  const chosen = outlineOf(surface?.id ?? selection?.area);
  const over = pointed && pointed !== selection?.area ? outlineOf(pointed) : undefined;
  return (
    <svg className="pattern-marks" viewBox={viewBoxOf(blank)} aria-hidden="true">
      {pages.map(({ row, column, part: { x, y, w, h } }, index) => (
        <g key={`${row}-${column}`} className="page-edge">
          <rect x={x} y={y} width={w} height={h} />
          <text x={x + 3} y={y + 7} fontSize="6">
            {index + 1}
          </text>
        </g>
      ))}
      {over && <path className="mark-over" d={over} />}
      {chosen && <path className="mark-chosen" d={chosen} />}
      {guides && (
        <g transform={`translate(${guides.surface.x} ${guides.surface.y}) rotate(${guides.surface.turn})`}>
          {guides.across && <path className="mark-guide" d={`M0 ${-guides.surface.h / 2}V${guides.surface.h / 2}`} />}
          {guides.down && <path className="mark-guide" d={`M${-guides.surface.w / 2} 0H${guides.surface.w / 2}`} />}
        </g>
      )}
    </svg>
  );
}

const mm = (value: number): string => `calc(var(--mm) * ${value.toFixed(3)})`;

/** Every piece of print as something that can be taken hold of. */
function Holds({ take, dragged, held }: Pick<ReturnType<typeof useGrips>, "take" | "dragged" | "held">) {
  useLocale();
  const { blank, print, selection, select, write, showSettings } = useBench();
  const { x, y, w: wide, h: high } = blank.bounds;
  const all: { surface: Surface; item: Item; at: readonly number[]; style: CSSProperties }[] = print.layers.flatMap(({ surface, placed }) =>
    placed.map(({ item, at, w, h }) => ({ surface, item, at, style: { left: mm(at[4] - x), top: mm(at[5] - y), width: mm(w), height: mm(h), rotate: `${surface.turn + item.turn}deg` } })),
  );
  const chosen = all.find(({ surface, item }) => surface.id === selection?.area && item.id === selection.item);
  // The knob that turns stands on the side of the middle of the drawing, clear of the rulers. It does not change sides in the hand.
  const below = useRef(false);
  if (chosen && held !== "turn") {
    const angle = ((chosen.surface.turn + chosen.item.turn) * Math.PI) / 180;
    below.current = Math.sin(angle) * (x + wide / 2 - chosen.at[4]) - Math.cos(angle) * (y + high / 2 - chosen.at[5]) < -1;
  }
  return (
    <>
      {all.map(({ surface, item, style }) => (
        <button
          key={item.id}
          type="button"
          className="hold"
          style={style}
          aria-label={t("{name} on {panel}", { name: nameOfItem(item), panel: t(surface.name) })}
          aria-pressed={chosen?.item.id === item.id}
          data-user-content
          onPointerEnter={() => pointAt(surface.id)}
          onPointerLeave={() => pointAt(undefined)}
          onPointerDown={(event) => {
            select({ area: surface.id, item: item.id });
            take(event, "move", surface, item);
          }}
          onClick={(event) => {
            event.stopPropagation();
            if (dragged.current) return;
            select({ area: surface.id, item: item.id });
            showSettings();
          }}
          onDoubleClick={() => item.kind === "text" && write()}
          onKeyDown={(event) => {
            if (event.key === "Enter" && item.kind === "text" && chosen?.item.id === item.id) {
              event.preventDefault();
              write();
            }
          }}
        />
      ))}
      {chosen && (
        <div className="hold-frame" style={chosen.style} aria-hidden="true">
          {(["nw", "ne", "sw", "se"] as const).map((corner) => (
            <span key={corner} className="hold-size" data-corner={corner} onPointerDown={(event) => take(event, "size", chosen.surface, chosen.item)} />
          ))}
          <span className="hold-turn" data-below={below.current || undefined} onPointerDown={(event) => take(event, "turn", chosen.surface, chosen.item)} />
        </div>
      )}
    </>
  );
}

export function PatternPane({ zoom, onZoom, options }: { zoom: number; onZoom: (zoom: number) => void; options: Options }) {
  useLocale();
  const { design, change, blank, structure, print, unit, shown, select, showSettings } = useBench();
  const [held, setHeld] = useState(false);
  const board = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const { take, guides, held: gripped, dragged } = useGrips(sheet);

  // While it is enlarged, one place on the drawing stays where it is on the
  // screen: the one under the hand, or else the one in the middle.
  const hand = useRef<Held | undefined>(undefined);
  const middle = useRef<Held | undefined>(undefined);
  const heldAt = (x: number, y: number): Held | undefined => {
    const box = sheet.current?.getBoundingClientRect();
    return box?.width ? { x, y, u: (x - box.left) / box.width, v: (y - box.top) / box.height } : undefined;
  };
  const noteMiddle = () => {
    const box = board.current?.getBoundingClientRect();
    if (box) middle.current = heldAt(box.left + box.width / 2, box.top + box.height / 2);
  };
  const latest = useRef({ zoom, onZoom, heldAt, noteMiddle });
  latest.current = { zoom, onZoom, heldAt, noteMiddle };
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the size of the drawing changes
  useLayoutEffect(() => {
    const keep = hand.current ?? middle.current;
    const box = sheet.current?.getBoundingClientRect();
    hand.current = undefined;
    if (keep && box && board.current) {
      board.current.scrollLeft += box.left + keep.u * box.width - keep.x;
      board.current.scrollTop += box.top + keep.v * box.height - keep.y;
    }
    latest.current.noteMiddle();
  }, [zoom]);
  useEffect(() => {
    const element = board.current;
    if (!element) return;
    const wheel = (event: WheelEvent) => {
      // Two fingers on a touchpad scroll, or arrive with Ctrl held down when they pinch. A mouse wheel turns in large steps.
      const mouse = !event.deltaX && Math.abs(event.deltaY) >= 50 && Number.isInteger(event.deltaY);
      if (!event.ctrlKey && !event.metaKey && !mouse) return;
      event.preventDefault();
      hand.current = latest.current.heldAt(event.clientX, event.clientY);
      latest.current.onZoom(latest.current.zoom * Math.exp(-Math.max(-240, Math.min(240, event.deltaY)) * (mouse ? 0.0018 : 0.006)));
    };
    const moved = () => latest.current.noteMiddle();
    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("scroll", moved, { passive: true });
    return () => {
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("scroll", moved);
    };
  }, []);

  // Larger than its pane, the drawing is pushed around with the mouse. Fingers scroll it.
  const pan = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const press = (event: Press<HTMLDivElement>) => {
    const element = board.current;
    if (event.button || event.pointerType === "touch" || zoom <= 1 || !element) return;
    if (event.target instanceof Element && event.target.closest("input, .ruler")) return;
    pan.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop, moved: false };
  };
  const pull = (event: Press<HTMLDivElement>) => {
    const from = pan.current;
    const element = board.current;
    if (!from || !element) return;
    if (!from.moved && Math.hypot(event.clientX - from.x, event.clientY - from.y) < 4) return;
    if (!from.moved) event.currentTarget.setPointerCapture(event.pointerId);
    from.moved = true;
    element.scrollLeft = from.left - (event.clientX - from.x);
    element.scrollTop = from.top - (event.clientY - from.y);
  };
  const release = () => {
    pan.current = null;
  };
  /** Where the last press began. A click that ends somewhere else was a pull at something, and chooses nothing. */
  const began = useRef({ x: 0, y: 0 });
  const choose = useCallback(
    (event: MouseEvent, area: string | undefined) => {
      event.stopPropagation();
      if (Math.hypot(event.clientX - began.current.x, event.clientY - began.current.y) > 4) return;
      select(area ? { area } : undefined);
      if (area) showSettings();
    },
    [select, showSettings],
  );

  const hidden = Object.entries(shown).flatMap(([name, on]) => (on ? [] : [name])).join(" ");
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the same can be done with the scroll bars and the list of panels
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape deselects from anywhere
    <div className="pattern-pane" data-hide={hidden || undefined} data-gripped={gripped} onPointerDownCapture={(event) => (began.current = { x: event.clientX, y: event.clientY })} onPointerDown={press} onPointerMove={pull} onPointerUp={release} onPointerCancel={release} onClick={(event) => !(event.target as Element).closest(".ruler, .hold, .hold-frame") && choose(event, undefined)}>
      <DrawingBoard blank={blank} held={held} zoom={zoom} board={board} sheet={sheet}>
        <Pattern blank={blank} stock={design.stock} print={print} name="bench" label={t("The flat pattern, {name}", { name: t(structure.name) })} />
        <svg className="panel-holds" viewBox={viewBoxOf(blank)} aria-hidden="true">
          {blank.panels.map((panel) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: the list of panels does the same for the keyboard
            // biome-ignore lint/a11y/useKeyWithClickEvents: the list of panels does the same for the keyboard
            <path key={panel.id} d={shapeData(panel.outline, panel.holes)} data-panel={panel.id} onPointerEnter={() => pointAt(panel.id)} onPointerLeave={() => pointAt(undefined)} onClick={(event) => choose(event, panel.id)} />
          ))}
        </svg>
        <Marks guides={guides} options={options} />
        <Holds take={take} dragged={dragged} held={gripped} />
        <Rulers blank={blank} structure={structure} measures={design} unit={unit} onChange={(measure, value) => change((now) => measured(now, measure, value), `measure-${measure}`)} onHold={setHeld} />
      </DrawingBoard>
    </div>
  );
}
