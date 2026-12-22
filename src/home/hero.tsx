"use client";
import { type CSSProperties, type PointerEvent as Press, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { during } from "@/box/blank";
import { FoldSlider, stepAt } from "@/draw/fold-slider";
import { Pattern } from "@/draw/pattern";
import { useFolding } from "@/draw/use-folding";
import { usePrint } from "@/draw/use-type";
import { t } from "@/i18n";
import { isWriting } from "@/kit";
import { tile } from "@/stage/flecks";
import { loadPictures, paintPattern, textureScale } from "@/stage/paint";
import { useStage } from "@/stage/use-stage";
import { useLocale } from "@/use-locale";
import { type Format, pageBlanks, pageBox } from "./page-box";
import { SpareBox } from "./spare-box";
import { viewOver } from "./view-over";

/** Below this width the board is printed in three lines, and the words stand under it. The same number is in home.css. */
const narrow = "(max-width: 1000px)";
const distance = 1150;

/** The size of both sheets, for the style sheet: it shows the right one before any script has run. */
const geometry = Object.fromEntries(
  Object.entries(pageBlanks).flatMap(([format, { bounds, panels }]) => {
    const front = panels[0].face;
    return [
      [`--${format}-w`, bounds.w],
      [`--${format}-h`, bounds.h],
      [`--${format}-left`, front.x - bounds.x],
      [`--${format}-front`, front.w],
      [`--${format}-above`, front.y - bounds.y],
      [`--${format}-walls`, front.h],
    ].map(([name, value]) => [name, typeof value === "number" ? Number(value.toFixed(3)) : value]);
  }),
) as CSSProperties;

export function Hero() {
  const language = useLocale();
  const [format, setFormat] = useState<Format>("wide");
  const blank = pageBlanks[format];
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words change with the language
  const designs = useMemo(() => ({ wide: pageBox("wide", t), tall: pageBox("tall", t) }), [language]);
  const design = designs[format];
  const prints = { wide: usePrint(pageBlanks.wide, designs.wide), tall: usePrint(pageBlanks.tall, designs.tall) };
  const print = prints[format];

  const section = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [awake, setAwake] = useState(false);
  const { stage, turn } = useStage(canvas, awake);
  const [printed, setPrinted] = useState(false);
  const place = useRef({ x: 0, y: 0, scale: 1 });
  const turned = useRef({ yaw: 0, pitch: 0 });
  /** Set by the first touch, drag or key. After that the page no longer moves by itself. */
  const taken = useRef(false);
  const [held, setHeld] = useState(false);

  const draw = () => {
    if (!stage) return;
    const now = folding.now.current;
    const pose = blank.pose(now);
    const { x, y, scale } = place.current;
    const ratio = stage.canvas.width / Math.max(1, stage.canvas.clientWidth);
    const front = blank.panels[0].face;
    stage.draw({
      pose,
      camera: { view: viewOver(blank, now, pose, turned.current), scale: scale * ratio, centre: [(x + (front.x + front.w / 2 - blank.bounds.x) * scale) * ratio, (y + (front.y + front.h / 2 - blank.bounds.y) * scale) * ratio], distance },
      ground: { kind: "page", depth: -0.6 },
      shadow: 0.5 * during(now, 0, 0.12),
    });
  };
  const paint = useRef(draw);
  const folding = useFolding(() => paint.current());
  paint.current = draw;
  const { fold, goal, goTo } = folding;

  // The page is ready first; the stage follows as soon as the browser has a moment.
  useEffect(() => {
    const query = window.matchMedia(narrow);
    const choose = () => setFormat(query.matches ? "tall" : "wide");
    choose();
    query.addEventListener("change", choose);
    const wake = () => setAwake(true);
    const idle = "requestIdleCallback" in window ? window.requestIdleCallback(wake, { timeout: 1200 }) : undefined;
    const timer = idle === undefined ? window.setTimeout(wake, 400) : undefined;
    return () => {
      query.removeEventListener("change", choose);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      clearTimeout(timer);
    };
  }, []);

  const move = useCallback(
    (next: number) => {
      taken.current = true;
      setAwake(true);
      goTo(next);
    },
    [goTo],
  );

  // The canvas is larger than the sheet, so that a flap can reach over its edge.
  useEffect(() => {
    const element = canvas.current;
    const holder = sheet.current;
    if (!element || !holder || !stage) return;
    const measure = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1, 2800 / Math.max(1, element.clientWidth));
      const width = Math.max(1, Math.round(element.clientWidth * ratio));
      const height = Math.max(1, Math.round(element.clientHeight * ratio));
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      const outer = element.getBoundingClientRect();
      const inner = holder.getBoundingClientRect();
      const scale = inner.width / blank.bounds.w;
      place.current = { x: inner.left - outer.left, y: inner.top - outer.top, scale };
      // The fibres run on from the page into the board.
      const page = holder.closest(".frame")?.getBoundingClientRect() ?? outer;
      stage.setMaterial({ stock: design.stock, inside: design.inside, fibre: { x: blank.bounds.x - (inner.left - page.left) / scale, y: blank.bounds.y - (inner.top - page.top) / scale, size: tile / scale, strength: 1 } });
      paint.current();
    };
    stage.setBlank(blank, { stock: design.stock, inside: design.inside, board: design.board, fibre: { x: 0, y: 0, size: 80, strength: 1 } });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    watch.observe(holder);
    return () => watch.disconnect();
  }, [stage, blank, design]);

  useEffect(() => {
    if (!stage || !print.type.ready) return;
    let active = true;
    loadPictures(print.layers).then((images) => {
      if (!active) return;
      const texture = document.createElement("canvas");
      const sharp = place.current.scale * Math.min(2, window.devicePixelRatio || 1);
      paintPattern(texture, blank.bounds, textureScale(blank.bounds, Math.max(sharp, 4)), { blank, layers: print.layers, grounds: print.grounds, family: print.type.family, images });
      stage.setPrint(texture, blank.bounds);
      setPrinted(true);
      paint.current();
    });
    return () => {
      active = false;
    };
  }, [stage, print, blank]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: turn counts what has arrived since
  useEffect(() => paint.current(), [turn]);

  // The free end lifts a little, once, to show that this is board and not a picture.
  useEffect(() => {
    if (!printed || taken.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers = [0.1, 0].map((to, index) =>
      window.setTimeout(() => {
        if (!taken.current) goTo(to);
      }, 700 + index * 800),
    );
    return () => {
      timers.forEach(clearTimeout);
      // Never stay half way when the page is taken over in between.
      if (!taken.current) goTo(0);
    };
  }, [printed, goTo]);

  // Where the words stand under the board, reading on folds it.
  useEffect(() => {
    let before = window.scrollY;
    const scrolled = () => {
      const now = window.scrollY;
      const moved = now - before;
      before = now;
      if (!window.matchMedia(narrow).matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const room = (section.current?.offsetHeight ?? 0) - (sheet.current?.offsetHeight ?? 0);
      if (room > 40 && now <= room + 400) move(goal.current + moved / (room * 0.8));
    };
    window.addEventListener("scroll", scrolled, { passive: true });
    return () => window.removeEventListener("scroll", scrolled);
  }, [move, goal]);

  // Left and right fold from anywhere on the first screen, as long as nothing else wants the keys.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || (event.key !== "ArrowRight" && event.key !== "ArrowLeft")) return;
      if (isWriting(event.target) || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || document.querySelector("dialog[open]")) return;
      if (window.scrollY > (section.current?.offsetHeight ?? 0) * 0.6) return;
      event.preventDefault();
      move(goal.current + (event.key === "ArrowRight" ? 0.06 : -0.06));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [move, goal]);

  const drag = useRef<{ x: number; y: number; from: number; way: 1 | -1 | 0; spin: boolean; yaw: number; pitch: number } | null>(null);
  const press = (event: Press<HTMLDivElement>) => {
    if (event.button) return;
    taken.current = true;
    setAwake(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, from: goal.current, way: 0, spin: goal.current > 0.995, ...turned.current };
    setHeld(true);
  };
  const pull = (event: Press<HTMLDivElement>) => {
    const from = drag.current;
    if (!from) return;
    const dx = event.clientX - from.x;
    if (from.spin) {
      turned.current = { yaw: from.yaw + dx * 0.4, pitch: Math.max(-60, Math.min(60, from.pitch + (event.clientY - from.y) * 0.3)) };
      paint.current();
      return;
    }
    // A flat board folds whichever way it is pulled. Later, right folds on and left unfolds.
    if (!from.way && Math.abs(dx) > 3) from.way = from.from > 0.02 || dx > 0 ? 1 : -1;
    if (from.way) move(from.from + (from.way * dx) / ((sheet.current?.clientWidth ?? 800) * 0.62));
  };
  const release = () => {
    drag.current = null;
    setHeld(false);
  };

  const lifted = fold > 0 && (printed || stage === null);
  const closed = fold > 0.9;
  const { steps } = blank;
  const now = stepAt(steps, fold);
  return (
    <section ref={section} className="hero" data-lifted={lifted || undefined} data-closed={closed || undefined} data-held={held || undefined} style={geometry}>
      <h1 className="unseen">This page folds into a box</h1>
      <div className="hero-stage">
        <div className="hero-board">
          <div ref={sheet} className="hero-sheet">
            {(["wide", "tall"] as const).map((one) => (
              <div key={one} className={`hero-flat only-${one}`}>
                <Pattern blank={pageBlanks[one]} stock={designs[one].stock} print={prints[one]} name={`page-${one}`} />
              </div>
            ))}
            {stage === null && fold > 0 && <SpareBox blank={blank} design={design} fold={fold} />}
          </div>
          <div className="hero-inside" inert={!closed}>
            <p>One sheet, one cut, no lid to lose. Now it is yours.</p>
            <a className="button white" href={`/editor/?page=${format}`}>
              Open this box in the editor
            </a>
          </div>
          <canvas ref={canvas} className="hero-canvas" aria-hidden="true" />
          <div className="hero-grip" onPointerDown={press} onPointerMove={pull} onPointerUp={release} onPointerCancel={release} aria-hidden="true" />
        </div>
        <div className="hero-fold">
          <FoldSlider folding={{ ...folding, goTo: move, toggle: () => { taken.current = true; setAwake(true); folding.toggle(); } }} moments={steps}>
            {t("Drag the board, or use the arrow keys.")}
          </FoldSlider>
        </div>
        <div className="hero-words">
          <p>Draw a box from three measurements, put your artwork on its panels and print the pattern at actual size.</p>
          <a className="button ink" href="/editor/">
            Design your own box
          </a>
        </div>
        <ol className="hero-steps">
          {steps.map(({ text }, index) => (
            <li key={text} data-now={(fold > 0.004 && index === now) || undefined}>
              {text}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
