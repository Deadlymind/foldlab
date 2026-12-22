"use client";
import { type CSSProperties, useMemo } from "react";
import { contrast } from "@/box/colour";
import { palettes } from "@/box/design";
import { groundsOf, layersOf } from "@/box/print";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { inColours, mainSurface } from "./changes";
import { ColourInput } from "./fields";
import { PanelDrawing } from "./panel-list";

/** The main panel of the box in every palette, so that one chooses between boxes and not between names. */
function Palettes() {
  const { design, change, blank, surfaces, structure, print } = useBench();
  const { areas } = design;
  const surface = mainSurface(blank, surfaces, structure.main);
  const { measure } = print.type;
  const boxes = useMemo(
    () =>
      palettes.map((palette) => {
        const colours = { ...palette, areas };
        return { palette, layers: layersOf(blank, colours, measure), grounds: groundsOf(blank, colours) };
      }),
    [areas, blank, measure],
  );
  return (
    <ul className="palettes">
      {boxes.map(({ palette, layers, grounds }) => (
        <li key={palette.name}>
          <button type="button" aria-pressed={palette.stock === design.stock && palette.ink === design.ink && palette.accent === design.accent} onClick={() => change((now) => inColours(now, palette))}>
            <span className="palette-face" style={{ "--stock": palette.stock } as CSSProperties}>
              <PanelDrawing surface={surface} stock={palette.stock} layers={layers} grounds={grounds} name={`palette-${palette.name}`} />
            </span>
            {t(palette.name)}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ColourTab() {
  useLocale();
  const { design, change } = useBench();
  const { stock, ink, accent, inside } = design;
  const faint = contrast(stock, ink) < 3;
  return (
    <>
      <header className="settings-head">
        <h2>{t("Colours of the box")}</h2>
      </header>
      <Palettes />
      <div className="colour-inputs">
        <ColourInput label={t("Board")} value={stock} onChange={(colour) => change((now) => ({ ...now, stock: colour }), "stock")} />
        <ColourInput label={t("Ink")} value={ink} onChange={(colour) => change((now) => ({ ...now, ink: colour }), "ink")} />
        <ColourInput label={t("Second colour")} value={accent} onChange={(colour) => change((now) => ({ ...now, accent: colour }), "accent")} />
        <ColourInput label={t("Inside of the board")} value={inside} onChange={(colour) => change((now) => ({ ...now, inside: colour }), "inside")} />
      </div>
      {faint && <p className="warning">{t("Ink and board are nearly the same. Small print will be hard to read.")}</p>}
    </>
  );
}
