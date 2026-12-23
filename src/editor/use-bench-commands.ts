"use client";
// Everything the workspace can do, for the keyboard and for the list of commands.
import type { Item } from "@/box/design";
import { structures } from "@/box/structures";
import { t } from "@/i18n";
import { useCommands } from "@/kit";
import type { Bench } from "./bench";
import { duplicate, patch, remove } from "./changes";
import { restructure } from "./restructure";
import type { FileActions } from "./toolbar";
import type { Box } from "./use-box";
import type { Exporter } from "./use-export";
import type { Settings } from "./settings";

type Reach = { box: Box; bench: Bench; actions: FileActions; exporter: Exporter; zoomTo: (zoom: number) => void; zoom: number; openExport: () => void; settings: Settings; onSettings: (next: Partial<Settings>) => void };

export function useBenchCommands({ box, bench, actions, exporter, zoomTo, zoom, openExport, settings, onSettings }: Reach): void {
  const { design, change, surface, item, selection, select } = bench;
  const here = surface && item ? { surface, item } : undefined;
  /** A step on the drawing. Panels lie turned on it, so the way is turned back first. */
  const nudge = (dx: number, dy: number) => {
    if (!here) return;
    const angle = (-here.surface.turn * Math.PI) / 180;
    const [x, y] = [Math.cos(angle) * dx - Math.sin(angle) * dy, Math.sin(angle) * dx + Math.cos(angle) * dy];
    const keep = (value: number) => Math.min(1, Math.max(0, Math.round(value * 1e5) / 1e5));
    change((now) => patch<Item>(now, here.surface.id, here.item.id, { x: keep(here.item.x + x / here.surface.w), y: keep(here.item.y + y / here.surface.h) }), `nudge-${here.item.id}`);
  };
  const steps = [
    ["left", "arrowleft", -1, 0],
    ["right", "arrowright", 1, 0],
    ["up", "arrowup", 0, -1],
    ["down", "arrowdown", 0, 1],
  ] as const;
  const names = { left: t("Move left"), right: t("Move right"), up: t("Move up"), down: t("Move down") };
  const file = t("File");
  const edit = t("Edit");
  const view = t("View");
  useCommands([
    { id: "undo", title: t("Undo"), group: edit, keys: "mod+z", run: box.undo, when: box.canUndo },
    { id: "redo", title: t("Redo"), group: edit, keys: ["mod+shift+z", "mod+y"], run: box.redo, when: box.canRedo },
    { id: "add-text", title: t("Add text"), group: edit, keys: "t", run: bench.addText, also: "words type" },
    { id: "add-picture", title: t("Add a picture"), group: edit, run: bench.pickPicture, also: "image logo photo" },
    { id: "add-mark", title: t("Add a mark"), group: edit, run: bench.addMark, also: "symbol icon" },
    {
      id: "duplicate",
      title: t("Duplicate"),
      group: edit,
      keys: "mod+d",
      when: here !== undefined,
      run: () => {
        if (!here) return;
        const next = duplicate(design, here.surface.id, here.item.id);
        change(next.design);
        select({ area: here.surface.id, item: next.id });
      },
    },
    {
      id: "delete",
      title: t("Delete"),
      group: edit,
      keys: ["delete", "backspace"],
      when: here !== undefined,
      run: () => {
        if (!here) return;
        change((now) => remove(now, here.surface.id, here.item.id));
        select({ area: here.surface.id });
      },
    },
    { id: "deselect", title: t("Select nothing"), group: edit, keys: "escape", when: selection !== undefined, run: () => select(item && selection ? { area: selection.area } : undefined), onlyKeys: true },
    ...steps.flatMap(([way, keys, dx, dy]) => [
      { id: `nudge-${way}`, title: names[way], group: edit, keys, when: here !== undefined, run: () => nudge(dx, dy), onlyKeys: true },
      { id: `nudge-${way}-far`, title: names[way], keys: `shift+${keys}`, when: here !== undefined, run: () => nudge(dx * 5, dy * 5), onlyKeys: true, group: t("In larger steps") },
    ]),
    { id: "zoom-in", title: t("Enlarge the pattern"), group: view, keys: ["plus", "="], run: () => zoomTo(zoom * 1.25) },
    { id: "zoom-out", title: t("Shrink the pattern"), group: view, keys: "-", when: zoom > 1, run: () => zoomTo(zoom / 1.25) },
    { id: "zoom-fit", title: t("Show the whole pattern"), group: view, keys: "0", when: zoom > 1, run: () => zoomTo(1) },
    { id: "unit", title: settings.unit === "mm" ? t("Measure in inches") : t("Measure in millimetres"), group: view, run: () => onSettings({ unit: settings.unit === "mm" ? "in" : "mm" }) },
    { id: "pdf", title: t("Download PDF"), group: file, keys: "mod+s", run: () => void exporter.run("pdf"), also: "print save export" },
    { id: "export", title: t("Other files and options"), group: file, keys: "mod+e", run: openExport, also: "svg dxf png export" },
    { id: "svg", title: t("Download SVG"), group: file, run: () => void exporter.run("svg") },
    { id: "dxf", title: t("Download DXF"), group: file, run: () => void exporter.run("dxf"), also: "cutter plotter" },
    { id: "png", title: t("Download PNG"), group: file, run: () => void exporter.run("png"), also: "picture" },
    { id: "open", title: t("Open a file"), group: file, keys: "mod+o", run: actions.open },
    { id: "keep", title: t("Save as a FoldLab file"), group: file, run: actions.keep },
    { id: "link", title: t("Copy a link to this box"), group: file, run: actions.link, also: "share" },
    { id: "fresh", title: t("New box"), group: file, run: actions.fresh },
    ...structures.filter(({ id }) => id !== design.structure).map(({ id, name }) => ({ id: `kind-${id}`, title: t("Change to: {name}", { name: t(name) }), group: t("Structure"), run: () => restructure(bench, id) })),
  ]);
}
