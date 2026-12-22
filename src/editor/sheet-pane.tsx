"use client";
import type { Blank } from "@/box/blank";
import type { Design } from "@/box/design";
import type { Nest } from "@/box/nest";
import { sizeText } from "@/draw/numbers";
import { SheetPicture } from "@/draw/sheet-picture";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";

/** The sheet of board, in place of the pattern. */
export function SheetPane({ found, blank, sheet, late }: { found: Nest | undefined; blank: Blank; sheet: Design["sheet"]; late: boolean }) {
  useLocale();
  const { design, unit } = useBench();
  const each = found?.each ?? 0;
  return (
    <figure className="sheet-pane" aria-busy={late}>
      <div className="sheet-frame">
        <div style={{ aspectRatio: `${sheet.width} / ${sheet.height}` }} className="sheet-fit">
          <SheetPicture blank={blank} sheet={sheet} spots={found?.spots ?? []} stock={design.stock} name="bench-sheet" label={plural(each, "A sheet of board with {count} box on it", "A sheet of board with {count} boxes on it")} />
        </div>
      </div>
      <figcaption>
        {sizeText([sheet.width, sheet.height], unit)}
        <span>{each ? plural(each, "{count} box on a sheet", "{count} boxes on a sheet") : t("No box fits on this sheet.")}</span>
      </figcaption>
    </figure>
  );
}
