"use client";
import type { ReactNode } from "react";
import { areaOf as measureOf } from "@/box/shapes";
import { colourOf } from "@/box/design";
import type { Surface } from "@/box/print";
import { Print } from "@/draw/marks";
import { sizeText } from "@/draw/numbers";
import type { PrintOf } from "@/draw/use-type";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { areaOf } from "./changes";
import { pointAt } from "./pointed";

type Drawn = Pick<PrintOf, "layers" | "grounds">;
/** A panel as one reads it on the box, small, with what is really printed on it. `name` keeps the clip paths of several drawings apart. */
export function PanelDrawing({ surface, stock, layers, grounds, name }: Drawn & { surface: Surface; stock: string; name: string }) {
  const { id, x, y, w, h, turn, clip } = surface;
  const all = id === "around";
  return (
    <svg className="panel-picture" viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} style={{ aspectRatio: `${w} / ${h}` }} aria-hidden="true" data-user-content>
      <g transform={`rotate(${-turn}) translate(${-x} ${-y})`}>
        <path d={clip} fill={stock} fillRule="evenodd" />
        {grounds.map(({ panel, d, colour }) => (
          <path key={panel} d={d} fill={colour} fillRule="evenodd" />
        ))}
        <Print layers={all ? layers : layers.filter((layer) => layer.surface.id === id || layer.surface.id === "around")} name={name} />
      </g>
    </svg>
  );
}

function Row({ surface, children }: { surface: Surface; children?: ReactNode }) {
  const { design, print, select, unit } = useBench();
  const { items, fill } = areaOf(design, surface.id);
  const says = items.length ? undefined : fill ? t("Only a colour") : t("Nothing printed");
  return (
    <li>
      <button type="button" onClick={() => select({ area: surface.id })} onPointerEnter={() => pointAt(surface.id)} onPointerLeave={() => pointAt(undefined)} onFocus={() => pointAt(surface.id)} onBlur={() => pointAt(undefined)}>
        <span className="panel-frame">
          <PanelDrawing surface={surface} stock={design.stock} layers={print.layers} grounds={print.grounds} name={`list-${surface.id}`} />
        </span>
        <span>
          <strong>{t(surface.name)}</strong>
          <small>{sizeText([surface.w, surface.h], unit)}</small>
          {says && <small>{says}</small>}
          {children}
        </span>
        {fill && <span className="panel-fill" style={{ background: colourOf(design, fill) }} />}
      </button>
    </li>
  );
}

/** Everything that can be printed on, walls first. Small flaps that nobody sees on the closed box come last. */
export function PanelList() {
  useLocale();
  const { surfaces, blank } = useBench();
  const kindOf = (id: string) => blank.panels.find((panel) => panel.id === id)?.kind ?? "wall";
  const largest = Math.max(...blank.panels.map((panel) => measureOf(panel.outline)));
  const isWall = ({ id, w, h }: Surface) => kindOf(id) === "wall" && w * h > largest * 0.02;
  const walls = surfaces.filter(isWall);
  const flaps = surfaces.filter((surface) => !isWall(surface));
  return (
    <>
      <ul className="panel-list">
        {walls.map((surface) => (
          <Row key={surface.id} surface={surface}>
            {surface.id === "around" && <small>{t("For print that runs around the corners")}</small>}
          </Row>
        ))}
      </ul>
      {flaps.length > 0 && (
        <details className="panel-flaps">
          <summary>{t("Flaps and inner parts")}</summary>
          <ul className="panel-list">
            {flaps.map((surface) => (
              <Row key={surface.id} surface={surface} />
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
