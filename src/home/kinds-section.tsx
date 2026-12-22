"use client";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { during } from "@/box/blank";
import { solid } from "@/box/solid";
import { type Structure, structures } from "@/box/structures";
import { solidShapes } from "@/draw/solid-picture";

const board = 0.5;
/** How far each one folds while it is looked at: far enough to see how it will close, not so far that it hides it. */
const rise: Record<Structure["id"], number> = { carton: 0.36, mailer: 0.34, tray: 0.3, pillow: 0.5, gable: 0.42, open: 0.5, sleeve: 0.55 };
/** Only the light is taken from the drawing. The colour of the board comes from the style sheet: it is white where the ground is kraft. */
const plain = { stock: "#ffffff", inside: "#ffffff" };

/** Where there is nothing to point with, the one in the middle of the screen folds. The same words are in home.css. */
const byHand = "(max-width: 700px), (hover: none)";

function Kind({ structure }: { structure: Structure }) {
  const blank = useMemo(() => structure.build({ ...structure.sample, board }), [structure]);
  const [lift, setLift] = useState(0);
  const place = useRef<HTMLLIElement>(null);
  const motion = useRef({ now: 0, goal: 0, frame: 0 });
  const go = useCallback((goal: number) => {
    const state = motion.current;
    state.goal = goal;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      state.now = goal;
      setLift(goal);
      return;
    }
    if (state.frame) return;
    let before = performance.now();
    const step = (time: number) => {
      const passed = Math.min(0.05, (time - before) / 1000);
      before = time;
      state.now += (state.goal - state.now) * (1 - Math.exp(-passed * 9));
      if (Math.abs(state.goal - state.now) < 0.002) state.now = state.goal;
      setLift(state.now);
      state.frame = state.now === state.goal ? 0 : requestAnimationFrame(step);
    };
    state.frame = requestAnimationFrame(step);
  }, []);
  useEffect(() => () => cancelAnimationFrame(motion.current.frame), []);
  useEffect(() => {
    const query = window.matchMedia(byHand);
    let watch: IntersectionObserver | undefined;
    const begin = () => {
      watch?.disconnect();
      watch = undefined;
      go(0);
      if (!query.matches || !place.current) return;
      // In one row the middle from left to right counts, in several the middle from top to bottom.
      const row = window.matchMedia("(max-width: 700px)").matches;
      watch = new IntersectionObserver((entries) => go(entries.at(-1)?.isIntersecting ? 1 : 0), { rootMargin: row ? "-12% -46% -12% -46%" : "-38% 0px -38% 0px" });
      watch.observe(place.current);
    };
    begin();
    query.addEventListener("change", begin);
    return () => {
      query.removeEventListener("change", begin);
      watch?.disconnect();
    };
  }, [go]);
  const point = (goal: number) => () => {
    if (!window.matchMedia(byHand).matches) go(goal);
  };

  const { w, h } = blank.bounds;
  const t = lift * rise[structure.id];
  const share = during(lift, 0, 1);
  const drawing = solid(blank, blank.pose(t), { yaw: blank.view.yaw * share, pitch: blank.view.pitch * share * 1.2 });
  return (
    <li ref={place} style={{ "--w": w, "--h": h } as CSSProperties}>
      <a href={`/editor/?box=${structure.id}`} onPointerEnter={point(1)} onPointerLeave={point(0)} onFocus={point(1)} onBlur={point(0)}>
        <svg className="kind-picture" viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} aria-hidden="true">
          {solidShapes(drawing, plain, { x: 0, y: 0 }, 1).map(({ d, print, light, cuts, creases }, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the pieces are in drawing order and have no other name
            <g key={index}>
              <path d={d} className={print ? "kind-print" : "kind-inside"} style={{ "--light": `${Math.min(100, light * 100).toFixed(1)}%`, "--bright": `${Math.max(0, light * 100 - 100).toFixed(1)}%` } as CSSProperties} fillRule="evenodd" />
              <path d={creases} className="solid-crease" />
              <path d={cuts} className="solid-cut" />
            </g>
          ))}
        </svg>
        <strong>{structure.name}</strong>
        <span>{structure.does}</span>
      </a>
    </li>
  );
}

export function KindsSection() {
  return (
    <section className="kinds on-ink turns" aria-labelledby="kinds-title">
      <h2 id="kinds-title">Choose how it closes</h2>
      <p className="by-mouse">Seven patterns at one scale. Point at one and it starts to fold.</p>
      <p className="by-hand">Seven patterns at one scale. The one in front of you starts to fold.</p>
      <ul>
        {structures.map((structure) => (
          <Kind key={structure.id} structure={structure} />
        ))}
      </ul>
    </section>
  );
}
