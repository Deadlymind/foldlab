"use client";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { type PointerEvent as Press, type RefObject, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type Blank, during } from "@/box/blank";
import { fibresIn } from "@/box/colour";
import type { Design } from "@/box/design";
import { itemAt } from "@/box/hits";
import { applyTurn } from "@/box/matrix";
import { groundsOf } from "@/box/print";
import { facing, solid } from "@/box/solid";
import { FoldSlider } from "@/draw/fold-slider";
import { solidShapes } from "@/draw/solid-picture";
import { useFolding } from "@/draw/use-folding";
import { t } from "@/i18n";
import { useCommands } from "@/kit";
import { angleAt, cameraFor, farAway, frameAt, front, lowest, type Orbit } from "@/stage/camera";
import { Sharpness } from "@/stage/sharpness";
import { usePrintOn } from "@/stage/use-print-on";
import { useStage } from "@/stage/use-stage";
import { useLocale } from "@/use-locale";
import { useBench } from "./bench";
import { onPointed, pointAt, pointedNow } from "./pointed";
import type { Stand } from "./use-export";
import { useOrbit } from "./use-orbit";

/** The box is shown nearly closed: one sees that it is a box, and that it was a sheet. */
const start = 0.7;
const glowing = 1000;

/** The box as plain shapes: until the 3D view has started, and in browsers that have none. */
function StillBox({ blank, design, fold, orbit }: { blank: Blank; design: Design; fold: number; orbit: Orbit }) {
  const drawing = solid(blank, blank.pose(fold), angleAt(blank, fold, orbit), farAway);
  const frame = frameAt(blank, fold);
  const [w, h] = [frame.across / orbit.zoom, frame.tall / orbit.zoom];
  const panels = new Map(groundsOf(blank, design).map(({ panel, colour }) => [panel, colour]));
  return (
    <svg className="still-box" viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} aria-hidden="true">
      {solidShapes(drawing, { stock: design.stock, inside: design.inside, panels }, { x: 0, y: 0 }, 1).map(({ d, colour, cuts, creases }, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are in drawing order and have no other name
        <g key={index}>
          <path d={d} fill={colour} stroke={colour} strokeWidth=".3" fillRule="evenodd" />
          <path d={creases} className="solid-crease" />
          <path d={cuts} className="still-cut" />
        </g>
      ))}
    </svg>
  );
}

export function BoxPane({ stand }: { stand: RefObject<Stand> }) {
  useLocale();
  const { blank, design, print, shown, selection, select, surfaces, showSettings } = useBench();
  const pane = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { stage, turn } = useStage(canvas);
  const [live, setLive] = useState(false);
  const [, redraw] = useState(0);
  const sharp = useRef(4);
  const sharpness = useRef<Sharpness>(undefined);
  const glow = useRef({ panel: -1, since: Number.NEGATIVE_INFINITY });

  const draw = () => {
    const element = canvas.current;
    if (!stage) {
      if (stage === null) redraw((count) => count + 1);
      return;
    }
    if (!element?.clientWidth) return;
    sharpness.current?.frame();
    const ratio = element.width / element.clientWidth;
    const now = folding.now.current;
    const pose = blank.pose(now);
    const { x, y } = orbit.current;
    const camera = cameraFor(blank, now, pose, { ...orbit.current, x: x * ratio, y: y * ratio }, element.width, element.height);
    sharp.current = (camera.scale / ratio) * (sharpness.current?.finest ?? ratio);
    const over = pointedNow();
    stage.draw({
      pose,
      camera,
      ground: { kind: "table", level: lowest(blank, pose) },
      shadow: 0.42 * during(now, 0.02, 0.3),
      hover: over === undefined ? undefined : blank.panels.findIndex(({ id }) => id === over),
      chosen: glow.current.panel,
      glow: Math.max(0, 1 - (performance.now() - glow.current.since) / glowing),
    });
  };
  const paint = useRef(draw);
  const show = useCallback(() => paint.current(), []);
  const folding = useFolding(show, start);

  const pickAt = (event: Press<HTMLElement>) => {
    const element = canvas.current;
    if (!element || !stage) return undefined;
    const box = element.getBoundingClientRect();
    const ratio = element.width / Math.max(1, box.width);
    return stage.pick((event.clientX - box.left) * ratio, (event.clientY - box.top) * ratio);
  };
  /** Panels chosen here are in view already. */
  const seen = useRef<string>(undefined);
  const { orbit, turnTo, zoomBy, dragging, hands } = useOrbit(pane, show, (event) => {
    const hit = pickAt(event);
    if (!hit) {
      select(undefined);
      return;
    }
    const area = blank.panels[hit.panel].id;
    const found = hit.front && shown.print ? itemAt(print.layers, hit.point) : undefined;
    seen.current = found?.surface.id ?? area;
    select(found ? { area: found.surface.id, item: found.placed.item.id } : { area });
    showSettings();
  });
  paint.current = draw;
  stand.current = () => ({ fold: folding.now.current, orbit: { ...orbit.current } });

  /** Prints the box once more, finer, when somebody has come closer. */
  const refine = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!canvas.current) return;
    const own = new Sharpness(canvas.current, show, () => refine.current());
    sharpness.current = own;
    return () => own.stop();
  }, [show]);
  useEffect(() => {
    const element = canvas.current;
    if (!stage || !element) return;
    const measure = () => {
      if (sharpness.current?.fit()) show();
    };
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    measure();
    return () => watch.disconnect();
  }, [stage, show]);

  const { stock, inside, board } = design;
  useEffect(() => {
    if (!stage) return;
    stage.setBlank(blank, { stock, inside, board, fibre: { x: 0, y: 0, size: 80, strength: fibresIn(stock) } });
    show();
  }, [stage, blank, stock, inside, board, show]);
  const bare = useMemo(() => (shown.print ? print : { ...print, layers: [], grounds: [] }), [print, shown.print]);
  refine.current = usePrintOn(
    stage,
    blank,
    bare,
    sharp,
    () => {
      if (stage) sharpness.current?.trial(stage);
      setLive(true);
      show();
    },
    shown.crease,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: turn counts what has arrived since
  useEffect(show, [turn, show]);
  useEffect(() => onPointed(show), [show]);

  // The chosen panel glows for a moment, and the box turns to it if it faces away.
  const area = selection?.area;
  const latest = useRef(blank);
  latest.current = blank;
  useEffect(() => {
    const own = seen.current === area;
    seen.current = undefined;
    const { panels, facets, pose, view } = latest.current;
    const index = panels.findIndex(({ id }) => id === area);
    glow.current = { panel: index, since: performance.now() };
    if (index < 0) return;
    let frame = 0;
    const fade = () => {
      show();
      frame = performance.now() - glow.current.since < glowing ? requestAnimationFrame(fade) : 0;
    };
    frame = requestAnimationFrame(fade);
    const now = folding.now.current;
    if (!own && now > 0.25 && panels[index].kind === "wall") {
      const pieces = facets.flatMap((facet, at) => (facet.panel === index ? [at] : []));
      const normal = applyTurn(pose(now)[pieces[Math.floor(pieces.length / 2)]], [0, 0, 1]);
      const angle = angleAt(latest.current, now, orbit.current);
      if (applyTurn(facing(angle), normal)[2] < 0.3) {
        const share = during(now, 0.03, 0.6);
        const level = Math.abs(normal[1]) > 0.75;
        const yaw = level ? angle.yaw : view.yaw - (Math.atan2(normal[0], normal[2]) * 180) / Math.PI;
        const pitch = level ? 52 * Math.sign(normal[1]) : view.pitch;
        turnTo({ yaw: yaw - view.yaw * share, pitch: pitch - view.pitch * share });
      }
    }
    return () => cancelAnimationFrame(frame);
  }, [area, show, turnTo, orbit, folding.now]);

  const straight = () => turnTo(front);
  useCommands([
    { id: "fold", title: folding.playing ? t("Stop folding") : folding.fold > 0.98 ? t("Unfold the box") : t("Fold the box"), group: t("View"), keys: "space", run: folding.toggle },
    { id: "flat", title: t("Lay the box flat"), group: t("View"), run: () => folding.goTo(0) },
    { id: "closed", title: t("Close the box"), group: t("View"), run: () => folding.goTo(1) },
    { id: "straight", title: t("Reset the view"), group: t("View"), run: straight },
  ]);

  const over = (event: Press<HTMLElement>) => {
    if (dragging.current || event.pointerType === "touch") return;
    const hit = pickAt(event);
    pointAt(hit && blank.panels[hit.panel].id);
    event.currentTarget.style.cursor = hit ? "pointer" : "grab";
  };
  const name = surfaces.find(({ id }) => id === area)?.name;
  return (
    <div className="box-pane" data-live={(live && stage !== null) || undefined}>
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys turn the box */}
      <div
        ref={pane}
        className="box-stage"
        role="application"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys turn the box
        tabIndex={0}
        aria-label={name ? t("The folded box, {panel} selected. Drag to turn it, or use the arrow keys.", { panel: t(name) }) : t("The folded box. Drag to turn it, or use the arrow keys.")}
        {...hands}
        onPointerMove={(event) => {
          hands.onPointerMove(event);
          over(event);
        }}
        onPointerLeave={() => pointAt(undefined)}
      >
        {!(live && stage) && <StillBox blank={blank} design={design} fold={folding.fold} orbit={orbit.current} />}
        <div className="box-canvas" aria-hidden="true">
          <canvas ref={canvas} />
        </div>
      </div>
      <div className="pane-tools">
        <button type="button" className="icon-button" aria-label={t("Zoom in")} title={t("Zoom in")} onClick={() => zoomBy(1.3)}>
          <ZoomIn size={20} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label={t("Zoom out")} title={t("Zoom out")} onClick={() => zoomBy(1 / 1.3)}>
          <ZoomOut size={20} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" aria-label={t("Reset the view")} title={t("Reset the view")} onClick={straight}>
          <RotateCcw size={20} aria-hidden="true" />
        </button>
      </div>
      <div className="box-fold">
        {stage === null && <p className="pane-note">{t("This browser cannot show the print on the folded box. The pattern shows it.")}</p>}
        <FoldSlider folding={folding} moments={blank.steps} />
      </div>
    </div>
  );
}
