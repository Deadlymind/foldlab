"use client";
import { FileDown, RotateCw } from "lucide-react";
import type { Sheet } from "@/box/design";
import { type Nest, sheets } from "@/box/nest";
import { MeasureField } from "@/draw/measure-field";
import { count, inOnePiece, sizeText } from "@/draw/numbers";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import type { Exporter } from "./use-export";

const largestSheet = 3000;
const nameOf = ({ name, width, height }: (typeof sheets)[number]): string => name ?? sizeText([width, height]);
const same = (a: Pick<Sheet, "width" | "height">, b: Pick<Sheet, "width" | "height">) => Math.max(a.width, a.height) === Math.max(b.width, b.height) && Math.min(a.width, a.height) === Math.min(b.width, b.height);

/** What it takes to make this many boxes: how much board, how much of it is wasted, how far the knife travels. */
export function SheetTab({ found, late, exporter }: { found: Nest | undefined; late: boolean; exporter: Exporter }) {
  useLocale();
  const { design, change, unit } = useBench();
  const { sheet } = design;
  const set = (next: Partial<Sheet>, label?: string) => change((now) => ({ ...now, sheet: { ...now.sheet, ...next } }), label);
  const preset = sheets.find((one) => same(one, sheet));
  const fits = found && found.each > 0;
  // The smallest usual sheet that takes at least one box.
  const larger = found && !fits ? sheets.find(({ width, height }) => Math.max(width, height) >= found.needs.width && Math.min(width, height) >= found.needs.height) : undefined;
  return (
    <>
      <header className="settings-head">
        <h2>{t("What it takes")}</h2>
      </header>
      <div className="field wide-number">
        <span>{t("Boxes to make")}</span>
        <MeasureField label={t("Boxes to make")} value={sheet.quantity} range={[1, 1_000_000]} suffix="" onChange={(quantity) => set({ quantity: Math.round(quantity) }, "quantity")} />
      </div>
      {found && !fits && (
        <div className="warning" role="status">
          <p>{t("This box does not fit on the sheet. It needs at least {size}.", { size: sizeText([found.needs.width, found.needs.height], unit) })}</p>
          {larger ? (
            <button type="button" className="quiet-button" onClick={() => set({ width: larger.width, height: larger.height })}>
              {t("Use {name}", { name: nameOf(larger) })}
            </button>
          ) : (
            found.needs.width <= largestSheet && (
              <button type="button" className="quiet-button" onClick={() => set({ width: found.needs.width, height: found.needs.height })}>
                {t("Make the sheet that large")}
              </button>
            )
          )}
        </div>
      )}
      {found && fits && (
        <dl className="facts sheet-facts" aria-busy={late}>
          <div className="first-fact">
            <dt>{t("Sheets of board")}</dt>
            <dd>
              <strong>{count(found.sheets)}</strong>
              <small>
                {found.last < found.each ? plural(found.each, "{count} box on a sheet, {last} on the last one", "{count} boxes on a sheet, {last} on the last one", { last: found.last }) : plural(found.each, "{count} box on a sheet", "{count} boxes on a sheet")}
              </small>
            </dd>
          </div>
          <div>
            <dt>{t("Waste")}</dt>
            <dd>
              <strong>{t("{percent} %", { percent: count((1 - found.used) * 100, 1) })}</strong>
              <small>{t("of a full sheet")}</small>
            </dd>
          </div>
          <div>
            <dt>{t("Board to buy")}</dt>
            <dd>
              <strong>{inOnePiece(t("{area} m²", { area: count(found.bought, found.bought < 10 ? 2 : 0) }))}</strong>
            </dd>
          </div>
          <div>
            <dt>{t("Cut")}</dt>
            <dd className="is-cut">
              <strong>{inOnePiece(t("{metres} m", { metres: count(found.cut, found.cut < 10 ? 1 : 0) }))}</strong>
            </dd>
          </div>
          <div>
            <dt>{t("Crease")}</dt>
            <dd className="is-crease">
              <strong>{inOnePiece(t("{metres} m", { metres: count(found.crease, found.crease < 10 ? 1 : 0) }))}</strong>
            </dd>
          </div>
          <div>
            <dt>{t("All boxes weigh")}</dt>
            <dd>
              <strong>{inOnePiece(t("{kilograms} kg", { kilograms: count(found.kilograms, found.kilograms < 10 ? 2 : 0) }))}</strong>
            </dd>
          </div>
        </dl>
      )}
      <div className="field">
        <label htmlFor="sheet-size">{t("Sheet")}</label>
        <select
          id="sheet-size"
          value={preset ? sheets.indexOf(preset) : ""}
          onChange={(event) => {
            const next = sheets[Number(event.currentTarget.value)];
            if (next) set({ width: next.width, height: next.height });
          }}
        >
          {!preset && <option value="">{t("Your own size")}</option>}
          {sheets.map((one, index) => (
            <option key={nameOf(one)} value={index}>
              {nameOf(one)}
            </option>
          ))}
        </select>
        <div className="sheet-size">
          <MeasureField label={t("Width of the sheet")} value={sheet.width} range={[50, largestSheet]} unit={unit} onChange={(width) => set({ width }, "sheet-width")} />
          <span aria-hidden="true">×</span>
          <MeasureField label={t("Height of the sheet")} value={sheet.height} range={[50, largestSheet]} unit={unit} onChange={(height) => set({ height }, "sheet-height")} />
          <button type="button" className="icon-button" aria-label={t("Turn the sheet")} title={t("Turn the sheet")} onClick={() => set({ width: sheet.height, height: sheet.width })}>
            <RotateCw size={19} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="sheet-pair">
        <div className="field">
          <span>{t("Free edge")}</span>
          <MeasureField label={t("Free edge")} value={sheet.margin} range={[0, 100]} unit={unit} onChange={(margin) => set({ margin }, "margin")} />
        </div>
        <div className="field">
          <span>{t("Between boxes")}</span>
          <MeasureField label={t("Between boxes")} value={sheet.gap} range={[0, 50]} unit={unit} onChange={(gap) => set({ gap }, "gap")} />
        </div>
      </div>
      <button type="button" className="button line full" disabled={!fits || exporter.busy !== undefined} aria-busy={exporter.busy === "sheet"} onClick={() => void exporter.run("sheet")}>
        <FileDown size={18} aria-hidden="true" />
        {t("Download this sheet as DXF")}
      </button>
    </>
  );
}
