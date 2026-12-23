"use client";
import { useEffect, useMemo, useState } from "react";
import type { Blank } from "@/box/blank";
import type { Design } from "@/box/design";
import { type PaperId, pagesOf, papers } from "@/box/pages";
import { titleOf } from "@/box/title";
import { Print } from "@/draw/marks";
import { PagePicture } from "@/draw/page-picture";
import { pathsOf } from "@/draw/pattern";
import type { PrintOf } from "@/draw/use-type";
import { plural, t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { paperHere, plainOptions } from "@/output/options";
import { reasonOf } from "@/output/reason";
import { useLocale } from "@/use-locale";

type Format = "pdf" | "svg" | "dxf" | "png";

/** The four layers of the file, one above the other like films on a light table. */
function LayerPicture({ blank, print, stock }: { blank: Blank; print: PrintOf; stock: string }) {
  const { x, y, w, h } = blank.bounds;
  const { board, crease, cut, glue } = pathsOf(blank);
  const pad = 10;
  const W = w + 2 * pad;
  const H = h + 2 * pad;
  const lean = 0.42;
  const flat = 0.46;
  const rise = H * flat * 0.62;
  const films = [
    <path key="cut" d={cut} className="film-cut" />,
    <path key="crease" d={crease} className="film-crease" />,
    <path key="glue" d={glue} className="film-glue" />,
    <g key="print">
      <path d={board} fill={stock} fillRule="evenodd" />
      <Print layers={print.layers} name="film" />
    </g>,
  ];
  return (
    <svg className="layer-picture" viewBox={`0 0 ${W + H * lean} ${H * flat + rise * 3}`} aria-hidden="true" data-user-content>
      {films.map((film, index) => (
        <g key={film.key} transform={`matrix(1 0 ${-lean} ${flat} ${H * lean} ${rise * (3 - index)}) translate(${pad - x} ${pad - y})`}>
          <rect x={x - pad} y={y - pad} width={W} height={H} className="film" />
          {film}
        </g>
      ))}
    </svg>
  );
}

export function FilesSection({ design, blank, print, link }: { design: Design; blank: Blank; print: PrintOf; link: string }) {
  useLocale();
  const [busy, setBusy] = useState<Format>();
  const [paper, setPaper] = useState<PaperId>("a4");
  useEffect(() => setPaper(paperHere()), []);
  const count = useMemo(() => pagesOf(blank, paper, plainOptions.bleed).pages.length, [blank, paper]);
  const download = async (format: Format) => {
    setBusy(format);
    try {
      const files = await import("@/output/files");
      const options = { ...plainOptions, paper };
      const blob = format === "pdf" ? await files.pdfOf(design, options, "mm") : format === "svg" ? await files.svgOf(design, options) : format === "dxf" ? files.dxfOf(design) : await files.pictureOf(design, 1, { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0 });
      save(blob, fileName(titleOf(design), format));
    } catch (error) {
      toast.error(t("The file could not be made."), { description: reasonOf(error) });
    } finally {
      setBusy(undefined);
    }
  };
  const rows: { format: Format; says: string }[] = [
    { format: "pdf", says: plural(count, "Actual size on {count} page of {paper}, and one that shows how to fold it", "Actual size on {count} pages of {paper}, and one that shows how to fold it", { paper: t(papers[paper].name) }) },
    { format: "svg", says: t("Print, crease and cut lines as layers, for drawing programs") },
    { format: "dxf", says: t("For cutting machines, one box, cuts and creases apart") },
    { format: "png", says: t("The closed box as a picture, for the shop window") },
  ];
  const layers = [
    { id: "print", name: "Print", says: "Runs 2 mm past the cut, so no pale edge shows." },
    { id: "glue", name: "Glue area", says: "Stays free of ink, or the glue will not hold." },
    { id: "crease", name: "Crease", says: "Every fold, exactly where two panels meet." },
    { id: "cut", name: "Cut", says: "Where two flaps touch, the knife passes once." },
  ];
  return (
    <section className="files on-kraft" aria-labelledby="files-title">
      <h2 id="files-title">Print it at home or send it to the cutter</h2>
      <div className="files-pages">
        <PagePicture blank={blank} print={print} stock={design.stock} paper={paper} bleed={plainOptions.bleed} marks={plainOptions.marks} unit="mm" name="page" />
      </div>
      <div className="files-layers">
        <LayerPicture blank={blank} print={print} stock={design.stock} />
        <dl>
          {layers.map(({ id, name, says }) => (
            <div key={id} data-layer={id}>
              <dt>{name}</dt>
              <dd>{says}</dd>
            </div>
          ))}
        </dl>
      </div>
      <ul className="files-list">
        {rows.map(({ format, says }) => (
          <li key={format}>
            <button type="button" className={`button ${format === "pdf" ? "red" : "line"}`} disabled={busy !== undefined} aria-busy={busy === format} onClick={() => download(format)}>
              {t("Download {format}", { format: format.toUpperCase() })}
            </button>
            <span>{says}</span>
          </li>
        ))}
      </ul>
      <p className="files-end">
        These four are the real files of the box above. Your own takes a few minutes.
        <a className="button ink" href={link}>
          Open the editor
        </a>
      </p>
    </section>
  );
}
