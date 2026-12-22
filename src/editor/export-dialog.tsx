"use client";
import { Check as Done, Download, TriangleAlert, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { Nest } from "@/box/nest";
import { type PaperId, pagesOf, papers } from "@/box/pages";
import { titleOf } from "@/box/title";
import { sizeText } from "@/draw/numbers";
import { PagePicture } from "@/draw/page-picture";
import { Pattern } from "@/draw/pattern";
import { SheetPicture } from "@/draw/sheet-picture";
import { plural, t } from "@/i18n";
import { fileName, readableSize, SendMenu } from "@/kit";
import type { Options } from "@/output/options";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { ending } from "./box-file";
import { Check, Choice, Slider } from "./fields";
import { saysOf } from "./print-tab";
import type { Exporter, Format } from "./use-export";
import { useNest } from "./use-nest";

const formats: { id: Format; name: string; does: string; end: string; action: string }[] = [
  { id: "pdf", name: "PDF", does: "To print at actual size, on as many pages as it takes", end: "pdf", action: "Download PDF" },
  { id: "svg", name: "SVG", does: "To go on with in a drawing program, words stay words", end: "svg", action: "Download SVG" },
  { id: "dxf", name: "DXF", does: "For cutting machines, one box, cuts and creases apart", end: "dxf", action: "Download DXF" },
  { id: "sheet", name: "DXF, full sheet", does: "As many boxes as fit on your sheet of board", end: "dxf", action: "Download the sheet" },
  { id: "png", name: "PNG", does: "The folded box as a picture, the way it stands now", end: "png", action: "Download PNG" },
  { id: "foldlab", name: "FoldLab file", does: "To keep, and to open again here with everything on it", end: ending, action: "Download the file" },
];
const typeOf: Record<Format, string> = { pdf: "application/pdf", svg: "image/svg+xml", dxf: "image/vnd.dxf", sheet: "image/vnd.dxf", png: "image/png", foldlab: "application/json" };
const drawn: readonly Format[] = ["pdf", "svg"];

/** The picture of the folded box as it will be saved, only smaller. */
function BoxPicture({ exporter, white, print }: { exporter: Exporter; white: boolean; print: boolean }) {
  const [address, setAddress] = useState<string>();
  const [failed, setFailed] = useState(false);
  const { look } = exporter;
  // biome-ignore lint/correctness/useExhaustiveDependencies: the two options change what the exporter makes
  useEffect(() => {
    let made: string | undefined;
    let active = true;
    look()
      .then((blob) => {
        if (!active) return;
        made = URL.createObjectURL(blob);
        setAddress(made);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [look, white, print]);
  if (failed) return <p className="note">{t("This browser cannot make the picture of the folded box. All other files work.")}</p>;
  return <div className="picture-look" data-clear={!white || undefined} aria-busy={!address}>{address && <img src={address} alt={t("The folded box as it will be saved")} />}</div>;
}

function Preview({ format, options, exporter, found }: { format: Format; options: Options; exporter: Exporter; found: Nest | undefined }) {
  const { blank, design, print, unit } = useBench();
  const late = useDeferredValue(options);
  const pages = useMemo(() => pagesOf(blank, late.paper, late.print ? late.bleed : 0), [blank, late.paper, late.print, late.bleed]);
  if (format === "pdf") {
    const all = pages.pages.length + (options.guide ? 1 : 0);
    return (
      <figure className="look">
        <div className="look-fit" style={{ aspectRatio: `${pages.columns * pages.width} / ${pages.rows * pages.height}` }}>
          <PagePicture blank={blank} print={late.print ? print : undefined} stock={late.print && late.ground ? design.stock : undefined} paper={late.paper} bleed={late.print ? late.bleed : 0} name="look" label={t("The pattern on its pages")} />
        </div>
        <figcaption>
          {options.paper === "full" ? t("One page of {size}", { size: sizeText([pages.width, pages.height], unit) }) : plural(pages.pages.length, "{count} page of {paper} at actual size", "{count} pages of {paper} at actual size", { paper: t(papers[options.paper].name) })}
          {options.guide && <span>{t("and a page that shows how to fold it, {count} in all", { count: all })}</span>}
        </figcaption>
      </figure>
    );
  }
  if (format === "png") {
    return (
      <figure className="look">
        <BoxPicture exporter={exporter} white={options.white} print={options.print} />
        <figcaption>{t("2000 × 2000 pixels. Turn and fold the box to change the picture.")}</figcaption>
      </figure>
    );
  }
  if (format === "sheet") {
    return (
      <figure className="look">
        <div className="look-fit" style={{ aspectRatio: `${design.sheet.width} / ${design.sheet.height}` }}>
          <SheetPicture blank={blank} sheet={design.sheet} spots={found?.spots ?? []} stock={design.stock} name="look-sheet" label={t("The sheet of board")} />
        </div>
        <figcaption>{found?.each ? plural(found.each, "{count} box on {size}", "{count} boxes on {size}", { size: sizeText([design.sheet.width, design.sheet.height], unit) }) : t("No box fits on this sheet. Choose a larger one in the settings under Sheet.")}</figcaption>
      </figure>
    );
  }
  const { w, h } = blank.bounds;
  const onBoard = format === "foldlab" || (format === "svg" && options.print && options.ground);
  return (
    <figure className="look">
      <div className="look-fit" style={{ aspectRatio: `${w} / ${h}` }}>
        <Pattern blank={blank} stock={onBoard ? design.stock : "#ffffff"} print={format === "foldlab" || (format === "svg" && options.print) ? print : undefined} name="look" label={t("The flat pattern")} />
      </div>
      <figcaption>{format === "foldlab" ? t("Structure, measurements, print and pictures in one file") : t("Flat size {size}", { size: sizeText([w, h], unit) })}</figcaption>
    </figure>
  );
}

/** Every file that can be made, with what it will look like. */
export function ExportDialog({ options, onOptions, exporter, onClose }: { options: Options; onOptions: (next: Partial<Options>) => void; exporter: Exporter; onClose: () => void }) {
  useLocale();
  const { blank, design, findings, select, surfaces } = useBench();
  const dialog = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<Format>("pdf");
  /** Notices of the page lie under an open dialog, so it says itself what came of the last file. */
  const [outcome, setOutcome] = useState<File | Error>();
  // biome-ignore lint/correctness/useExhaustiveDependencies: another choice makes another file
  useEffect(() => setOutcome(undefined), [format, options, design]);
  useEffect(() => dialog.current?.showModal(), []);
  const chosen = formats.find(({ id }) => id === format) ?? formats[0];
  const { found } = useNest(blank, design, format === "sheet");
  /** An empty sheet is nothing to send to a machine. What to do about it stands under the picture. */
  const empty = format === "sheet" && !found?.each;
  const name = titleOf(design);
  const { busy, progress } = exporter;
  const download = async () => {
    setOutcome(undefined);
    setOutcome(await exporter.run(format, true));
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes every dialog
    <dialog ref={dialog} className="export" aria-labelledby="export-title" onClose={onClose} onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}>
      <div className="export-inner">
        <header>
          <h2 id="export-title">{t("Take it with you")}</h2>
          <button type="button" className="icon-button" aria-label={t("Close")} title={t("Close")} onClick={() => dialog.current?.close()}>
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        <fieldset className="formats">
          <legend className="unseen">{t("Kind of file")}</legend>
          {formats.map(({ id, name: title, does }) => (
            <label key={id}>
              <input type="radio" name="format" checked={id === format} onChange={() => setFormat(id)} />
              <span>
                <strong>{t(title)}</strong>
                <small>{t(does)}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="export-look on-ink">
          <Preview format={format} options={options} exporter={exporter} found={found} />
        </div>
        <div className="export-options">
          {format === "pdf" && <Choice label={t("Paper")} value={options.paper} options={(Object.keys(papers) as PaperId[]).map((id) => ({ value: id, name: t(papers[id].name) }))} onChange={(paper) => onOptions({ paper })} />}
          {(drawn.includes(format) || format === "png") && <Check label={t("With the print")} checked={options.print} onChange={(print) => onOptions({ print })} />}
          {drawn.includes(format) && options.print && (
            <>
              <Check label={t("Print the colour of the board too")} checked={options.ground} onChange={(ground) => onOptions({ ground })}>
                {t("Leave it off if your board has this colour already.")}
              </Check>
              <Slider label={t("Print past the edge")} unit="mm" value={options.bleed} range={[0, 5]} step={0.5} onChange={(bleed) => onOptions({ bleed })} />
            </>
          )}
          {drawn.includes(format) && <Check label={t("Mark where the glue goes")} checked={options.marks} onChange={(marks) => onOptions({ marks })} />}
          {format === "pdf" && <Check label={t("Add a page that shows how to fold it")} checked={options.guide} onChange={(guide) => onOptions({ guide })} />}
          {format === "png" && <Check label={t("White background")} checked={options.white} onChange={(white) => onOptions({ white })} />}
          {(format === "dxf" || format === "sheet") && <p>{t("In millimetres, with cuts, creases and glue areas on layers of their own.")}</p>}
          {format === "foldlab" && <p>{t("Open it with File, or drop it anywhere on this page.")}</p>}
          {(drawn.includes(format) || format === "png") && options.print && findings.length > 0 && (
            <div className="warning">
              <p>
                <TriangleAlert size={18} aria-hidden="true" />
                {t("Look at this before you print")}
              </p>
              <ul>
                {findings.map((one) => (
                  <li key={`${one.kind}-${one.item}`}>
                    <button
                      type="button"
                      onClick={() => {
                        dialog.current?.close();
                        select({ area: one.area, item: one.item });
                      }}
                    >
                      <strong>{t(surfaces.find(({ id }) => id === one.area)?.name ?? "")}</strong> {saysOf(one)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <footer>
          <p role="status" data-user-content translate="no" data-done={outcome instanceof File || undefined} data-bad={outcome instanceof Error || undefined}>
            {outcome instanceof File ? (
              <>
                <Done size={18} aria-hidden="true" />
                {t("Saved {name}, {size}", { name: outcome.name, size: readableSize(outcome.size) })}
              </>
            ) : outcome ? (
              `${t("The file could not be made.")} ${t(outcome.message)}`
            ) : (
              fileName(format === "sheet" ? t("{name}, full sheet", { name }) : name, chosen.end)
            )}
          </p>
          {!empty && <SendMenu className="button line" like={{ name: `${name}.${chosen.end}`, type: typeOf[format] }} make={async () => [await exporter.make(format)]} />}
          <button type="button" className="button red" aria-busy={busy === format} disabled={busy !== undefined || empty} onClick={download}>
            <Download size={18} aria-hidden="true" />
            {t(chosen.action)}
            {busy && <span className="button-progress" style={{ inlineSize: `${Math.round((progress ?? 0.08) * 100)}%` }} />}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
