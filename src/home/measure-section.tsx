"use client";
import { useDeferredValue, useMemo, useState } from "react";
import type { Blank, Measure } from "@/box/blank";
import { type Design, plainSheet } from "@/box/design";
import { linesOf } from "@/box/lines";
import { nest } from "@/box/nest";
import { structureOf } from "@/box/structures";
import { DrawingBoard } from "@/draw/drawing-board";
import { Figured } from "@/draw/figured";
import { Pattern } from "@/draw/pattern";
import { Rulers } from "@/draw/rulers";
import { SheetPicture } from "@/draw/sheet-picture";
import type { PrintOf } from "@/draw/use-type";
import { locale, plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";

const structure = structureOf("carton");

export function MeasureSection({ design, blank, print, onChange, link }: { design: Design; blank: Blank; print: PrintOf; onChange: (measure: Measure, value: number) => void; link: string }) {
  useLocale();
  const [held, setHeld] = useState(false);
  // The drawing follows the hand; the sheet beside it may come a moment later.
  const settled = useDeferredValue(blank);
  const { each, used, spots, cut, crease, sheets } = useMemo(() => nest(settled, linesOf(settled), plainSheet, 350), [settled]);
  const number = (value: number, digits = 0) => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits }).format(value);
  const percent = Math.round(used * 100);
  const size = `${number(plainSheet.width)} × ${number(plainSheet.height)} mm`;
  const count = plural(each, "{count} box from one sheet of {size}", "{count} boxes from one sheet of {size}", { size });
  return (
    <section className="measure on-board" aria-labelledby="measure-title">
      <div className="measure-words">
        <h2 id="measure-title">Set three measurements</h2>
        <p>Type on the drawing, or pull at the end of a line. Walls, flaps and print follow.</p>
      </div>
      <DrawingBoard blank={blank} held={held}>
        <Pattern blank={blank} stock={design.stock} print={print} name="measure" />
        <Rulers blank={blank} structure={structure} measures={design} onChange={onChange} onHold={setHeld} />
      </DrawingBoard>
      <div className="measure-sheet">
        <p className="measure-count">{each ? <Figured sentence={count} figure={each} /> : t("This box is too large for a sheet of {size}.", { size })}</p>
        <SheetPicture blank={settled} sheet={plainSheet} spots={spots} stock={design.stock} name="measure-sheet" label={count} />
        {each > 0 && (
          <p>
            {t("{used} % of the board becomes box, {waste} % is offcut. A hundred boxes take {sheets} sheets, {cut} m of cutting and {crease} m of creasing.", { used: number(percent), waste: number(100 - percent), sheets: number(sheets), cut: number(cut), crease: number(crease) })}
          </p>
        )}
        <a className="button ink" href={link}>
          Open this box in the editor
        </a>
      </div>
    </section>
  );
}
