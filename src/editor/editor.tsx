"use client";
import { Box as BoxIcon, Maximize, PencilRuler, SlidersHorizontal, ZoomIn, ZoomOut } from "lucide-react";
import { type CSSProperties, type DragEvent, useCallback, useMemo, useRef, useState } from "react";
import { checksOf } from "@/box/checks";
import { mostItems } from "@/box/design";
import { panelAt, shareOn } from "@/box/hits";
import { type Surface, surfacesOf } from "@/box/print";
import { starter } from "@/box/starter";
import { structureOf } from "@/box/structures";
import { titleOf } from "@/box/title";
import "@/draw/draw.css";
import { MeasureField } from "@/draw/measure-field";
import { measureNames } from "@/draw/rulers";
import { usePrint } from "@/draw/use-type";
import { t } from "@/i18n";
import { copy, toast, useIntake } from "@/kit";
import { reasonOf } from "@/output/reason";
import { front } from "@/stage/camera";
import { useLocale } from "@/use-locale";
import { add, areaOf, itemOf, mainSurface, measured } from "./changes";
import { newMark, newPicture, newText } from "./adding";
import { linkTo } from "./address";
import { type Bench, BenchProvider, type Selection, type Tab } from "./bench";
import { BoardTab } from "./board-tab";
import { isBoxFile, readBoxFile } from "./box-file";
import { BoxPane } from "./box-pane";
import { ColourTab } from "./colour-tab";
import { Crease } from "./crease";
import "./editor.css";
import { ExportDialog } from "./export-dialog";
import { Check, Choice } from "./fields";
import { Flap } from "./flap";
import { Inspector } from "./inspector";
import { mostZoom, PatternPane } from "./pattern-pane";
import { rasterOf } from "./pictures";
import { pointAt } from "./pointed";
import { PrintTab } from "./print-tab";
import { plainSettings, type Shown, useSettings } from "./settings";
import { SheetPane } from "./sheet-pane";
import { SheetTab } from "./sheet-tab";
import { type FileActions, Toolbar } from "./toolbar";
import { useBenchCommands } from "./use-bench-commands";
import { useBox } from "./use-box";
import { type Stand, useExport } from "./use-export";
import { useNest } from "./use-nest";

const opens = ".svg,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,.foldlab,.json,image/*";
const shownNames: Record<keyof Shown, string> = { print: "Print", crease: "Fold lines", glue: "Glue area", grid: "Grid of 10 mm", pages: "Pages of the printer" };

/** What the drawing shows and how large, at its foot. */
function PatternFoot({ zoom, onZoom, unit, onUnit, shown, onShown }: { zoom: number; onZoom: (zoom: number) => void; unit: "mm" | "in"; onUnit: (unit: "mm" | "in") => void; shown: Shown; onShown: (shown: Shown) => void }) {
  return (
    <div className="pattern-foot">
      <Choice hidden label={t("Unit")} value={unit} options={[{ value: "mm", name: "mm" }, { value: "in", name: "in" }]} onChange={onUnit} />
      <Flap
        label={t("Show")}
        className="foot-button"
        kind="show-flap"
        above
        face={
          <>
            <SlidersHorizontal size={18} aria-hidden="true" />
            <span className="foot-word">{t("Show")}</span>
          </>
        }
      >
        {() => (Object.keys(shownNames) as (keyof Shown)[]).map((key) => <Check key={key} label={t(shownNames[key])} checked={shown[key]} onChange={(on) => onShown({ ...shown, [key]: on })} />)}
      </Flap>
      <span className="foot-zoom">
        <button type="button" className="icon-button" aria-label={t("Shrink the pattern")} title={t("Shrink the pattern")} disabled={zoom <= 1} onClick={() => onZoom(zoom / 1.25)}>
          <ZoomOut size={19} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label={t("Enlarge the pattern")} title={t("Enlarge the pattern")} disabled={zoom >= mostZoom} onClick={() => onZoom(zoom * 1.25)}>
          <ZoomIn size={19} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label={t("Show the whole pattern")} title={t("Show the whole pattern")} disabled={zoom <= 1} onClick={() => onZoom(1)}>
          <Maximize size={18} aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}

export function Editor() {
  useLocale();
  const box = useBox();
  const [settings, setSettings] = useSettings();
  const { design, change } = box;
  const { unit, shown, output, share } = settings;
  const { w, d, h, board } = design;
  const structure = structureOf(design.structure);
  const blank = useMemo(() => structure.build({ w, d, h, board }), [structure, w, d, h, board]);
  const surfaces = useMemo(() => surfacesOf(blank), [blank]);
  const print = usePrint(blank, design);
  const findings = useMemo(() => checksOf(blank, design, print.layers), [blank, design, print.layers]);

  const [selection, setSelection] = useState<Selection>();
  const [tab, setTab] = useState<Tab>("print");
  /** On a phone one of the two views is shown at a time, and the settings come up from below. */
  const [side, setSide] = useState<"pattern" | "box">("pattern");
  const [open, setOpen] = useState(false);
  const [writes, setWrites] = useState(false);
  const written = useCallback(() => setWrites(false), []);
  const [zoom, setZoom] = useState(1);
  const [exporting, setExporting] = useState(false);
  const zoomTo = useCallback((next: number) => setZoom(next < 1.02 ? 1 : Math.min(mostZoom, next)), []);

  const select = useCallback((next: Selection | undefined) => {
    setSelection((now) => (now?.area === next?.area && now?.item === next?.item ? now : next));
    if (next) setTab("print");
  }, []);
  const surface = surfaces.find(({ id }) => id === selection?.area);
  const item = surface && itemOf(design, surface.id, selection?.item);
  const write = useCallback(() => {
    setTab("print");
    setOpen(true);
    setWrites(true);
  }, []);

  const main = mainSurface(blank, surfaces, structure.main);
  const target = surface ?? main;
  const isFull = (where: Surface) => {
    if (areaOf(design, where.id).items.length < mostItems) return false;
    toast.error(t("This panel is full. Delete something to add more."));
    return true;
  };
  const addText = () => {
    if (isFull(target)) return;
    const next = newText(design, target, t("Your words"));
    change((now) => add(now, target.id, next));
    select({ area: target.id, item: next.id });
    write();
  };
  const addMark = () => {
    if (isFull(target)) return;
    const next = newMark(design, target);
    change((now) => add(now, target.id, next));
    select({ area: target.id, item: next.id });
    setOpen(true);
  };

  /** Where a file that is being dragged would land. */
  const over = useRef<{ surface: Surface; x: number; y: number } | undefined>(undefined);
  const latest = useRef({ design, blank, surfaces, target });
  latest.current = { design, blank, surfaces, target };
  const intake = useIntake({
    accept: opens,
    multiple: true,
    dropText: t("Drop a picture on a panel, or a FoldLab file"),
    onFiles: (files, how) => {
      const place = how === "dropped" ? over.current : undefined;
      over.current = undefined;
      pointAt(undefined);
      box.whenReady(() => void take(files, place));
    },
  });
  const take = async (files: readonly File[], place: typeof over.current) => {
    for (const file of files) {
      try {
        if (isBoxFile(file)) {
          const opened = readBoxFile(await file.text());
          if (!opened) throw new Error(t("There is no box in {name}.", { name: file.name }));
          box.exchange(opened);
          setSelection(undefined);
          toast.success(t("{name} is open.", { name: titleOf(opened) }));
          continue;
        }
        const raster = await rasterOf(file);
        const now = latest.current;
        const where = (place && now.surfaces.find(({ id }) => id === place.surface.id)) ?? now.target;
        if (areaOf(now.design, where.id).items.length >= mostItems) throw new Error(t("This panel is full. Delete something to add more."));
        const next = newPicture(now.design, where, raster, place);
        change((before) => add(before, where.id, next));
        select({ area: where.id, item: next.id });
      } catch (error) {
        toast.error(reasonOf(error) ?? t("This file could not be opened."));
      }
    }
  };
  const dragOver = (event: DragEvent<HTMLDivElement>) => {
    const sheet = event.currentTarget.querySelector(".drawing-sheet")?.getBoundingClientRect();
    if (!sheet) return;
    const scale = sheet.width / blank.bounds.w;
    const point = [(event.clientX - sheet.left) / scale + blank.bounds.x, (event.clientY - sheet.top) / scale + blank.bounds.y] as const;
    const panel = panelAt(blank, point);
    const under = panel === undefined ? undefined : surfaces.find(({ id }) => id === blank.panels[panel].id);
    over.current = under && { surface: under, ...shareOn(under, point) };
    pointAt(under?.id);
  };

  const stand = useRef<Stand>(() => ({ fold: 1, orbit: front }));
  const exporter = useExport(design, output, unit, () => stand.current());
  const showsSheet = tab === "sheet";
  const { found, late, blank: laid, sheet } = useNest(blank, design, showsSheet);

  const bench: Bench = { design, change, structure, blank, surfaces, print, selection, select, surface, item, findings, unit, shown, addText, addMark, pickPicture: intake.pick, write, showSettings: () => setOpen(true) };
  const actions: FileActions = {
    fresh: () => {
      box.exchange(starter(t));
      setSelection(undefined);
      toast(t("A new box is ready."), box.canUndo || box.savedAt ? { description: t("The last one is under File, Earlier boxes.") } : undefined);
    },
    open: intake.pick,
    keep: () => void exporter.run("foldlab"),
    link: () => void copy(linkTo(design, location.origin), t("The link is copied.")),
    earlier: (index) => {
      const one = box.earlier[index];
      if (!one) return;
      box.exchange(one.design, one.at);
      setSelection(undefined);
    },
  };
  useBenchCommands({ box, bench, actions, exporter, zoom, zoomTo, openExport: () => setExporting(true), settings, onSettings: setSettings });

  return (
    <BenchProvider value={bench}>
      <div className="bench" data-side={side} data-open={open || undefined} data-sheet={showsSheet || undefined} style={{ "--share": `${share}%` } as CSSProperties}>
        <h1 className="unseen">Box editor</h1>
        <Toolbar box={box} actions={actions} exporter={exporter} onExport={() => setExporting(true)} />
        <fieldset className="sides" aria-label={t("View")}>
          <button type="button" aria-pressed={side === "pattern"} onClick={() => setSide("pattern")}>
            <PencilRuler size={18} aria-hidden="true" />
            {showsSheet ? t("Sheet") : t("Pattern")}
          </button>
          <button type="button" aria-pressed={side === "box"} onClick={() => setSide("box")}>
            <BoxIcon size={18} aria-hidden="true" />
            {t("Box")}
          </button>
        </fieldset>
        <div className="panes">
          <section className="flat-half" aria-label={showsSheet ? t("Sheet of board") : t("Pattern")} onDragOver={showsSheet ? undefined : dragOver}>
            {showsSheet ? (
              <SheetPane found={found} blank={laid} sheet={sheet} late={late} />
            ) : (
              <>
                <PatternPane zoom={zoom} onZoom={zoomTo} options={output} />
                <div className="phone-measures">
                  {(["w", "d", "h"] as const).map((measure) => (
                    <label key={measure}>
                      <span>{t(measureNames[measure])}</span>
                      <MeasureField label={t(measureNames[measure])} value={design[measure]} range={structure.range(measure, design)} unit={unit} onChange={(value) => change((now) => measured(now, measure, value), `measure-${measure}`)} />
                    </label>
                  ))}
                </div>
                <PatternFoot zoom={zoom} onZoom={zoomTo} unit={unit} onUnit={(next) => setSettings({ unit: next })} shown={shown} onShown={(next) => setSettings({ shown: next })} />
              </>
            )}
          </section>
          <Crease share={share} plain={plainSettings.share} onChange={(next) => setSettings({ share: next })} />
          <section className="box-half on-paper" aria-label={t("Folded box")}>
            <BoxPane stand={stand} />
          </section>
        </div>
        <Inspector tab={tab} onTab={setTab} open={open} onOpen={setOpen}>
          {tab === "print" && <PrintTab writing={{ wanted: writes, done: written }} />}
          {tab === "colour" && <ColourTab />}
          {tab === "board" && <BoardTab />}
          {tab === "sheet" && <SheetTab found={found} late={late} exporter={exporter} />}
        </Inspector>
        {intake.field}
        {exporting && <ExportDialog options={output} onOptions={(next) => setSettings({ output: { ...output, ...next } })} exporter={exporter} onClose={() => setExporting(false)} />}
      </div>
    </BenchProvider>
  );
}
