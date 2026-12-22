"use client";
// Everything that can be taken away, and how far along it is.
import { useCallback, useRef, useState } from "react";
import type { Design } from "@/box/design";
import { titleOf } from "@/box/title";
import { t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import type { Options } from "@/output/options";
import type { Orbit } from "@/stage/camera";
import { boxFile, ending } from "./box-file";

export type Format = "pdf" | "svg" | "dxf" | "sheet" | "png" | "foldlab";
/** How the folded box stands on the screen, for its picture. */
export type Stand = () => { fold: number; orbit: Orbit };
export type Exporter = {
  busy: Format | undefined;
  /** From 0 to 1, where the work has steps that can be counted. */
  progress: number | undefined;
  /** Makes a file and saves it on the device. `quiet` leaves the telling to whoever asked, who gets the file, or why there is none. */
  run: (format: Format, quiet?: boolean) => Promise<File | Error | undefined>;
  /** Makes a file and hands it over. */
  make: (format: Format) => Promise<File>;
  /** The picture of the folded box, small, to look at before it is saved. */
  look: () => Promise<Blob>;
};

export function useExport(design: Design, options: Options, stand: Stand): Exporter {
  const [busy, setBusy] = useState<Format>();
  const [progress, setProgress] = useState<number>();
  const now = useRef({ design, options, stand });
  now.current = { design, options, stand };
  const working = useRef(false);

  const make = useCallback(async (format: Format): Promise<File> => {
    const { design: box, options: wanted, stand: seen } = now.current;
    const name = titleOf(box);
    const file = (blob: Blob, end: string, title = name) => new File([blob], fileName(title, end), { type: blob.type });
    if (format === "foldlab") return file(boxFile(box), ending);
    const files = await import("@/output/files");
    if (format === "pdf") return file(await files.pdfOf(box, wanted, (done, all) => setProgress(done / all)), "pdf");
    if (format === "svg") return file(await files.svgOf(box, wanted), "svg");
    if (format === "dxf") return file(files.dxfOf(box), "dxf");
    if (format === "sheet") return file(files.sheetDxfOf(box), "dxf", t("{name}, full sheet", { name }));
    const { fold, orbit } = seen();
    return file(await files.pictureOf(box, fold, orbit, { white: wanted.white, print: wanted.print }), "png");
  }, []);

  const look = useCallback(async () => {
    const { design: box, options: wanted, stand: seen } = now.current;
    const { fold, orbit } = seen();
    return (await import("@/output/files")).pictureOf(box, fold, orbit, { size: 800, white: wanted.white, print: wanted.print });
  }, []);

  const run = useCallback(
    async (format: Format, quiet = false) => {
      // One at a time: a second click while a file is being made is the same wish.
      if (working.current) return;
      working.current = true;
      setBusy(format);
      try {
        const file = await make(format);
        save(file, file.name, { quiet });
        return file;
      } catch (error) {
        const reason = error instanceof Error ? error : new Error(String(error));
        if (!quiet) toast.error(t("The file could not be made."), { description: t(reason.message) });
        return reason;
      } finally {
        working.current = false;
        setBusy(undefined);
        setProgress(undefined);
      }
    },
    [make],
  );
  return { busy, progress, run, make, look };
}
