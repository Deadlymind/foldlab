"use client";
import { Pause, Play } from "lucide-react";
import type { CSSProperties, KeyboardEvent } from "react";
import type { Step } from "@/box/blank";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import type { Folding } from "./use-folding";

const steps: Record<string, number> = { ArrowRight: 0.04, ArrowUp: 0.04, ArrowLeft: -0.04, ArrowDown: -0.04, PageUp: 0.2, PageDown: -0.2 };
/** Which instruction belongs to a moment of the folding. */
export const stepAt = (list: readonly Step[], fold: number): number => Math.max(0, list.findIndex(({ until }) => fold <= until + 1e-6));

/** Folds and unfolds. The line is a crease; its marks are the moments where one step ends and the next begins. */
export function FoldSlider({ folding, moments, invite }: { folding: Folding; moments: readonly Step[]; /** Stands in place of the instruction while nothing has been folded. */ invite?: string }) {
  useLocale();
  const { fold, goal, playing, goTo, toggle } = folding;
  const key = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key in steps) goTo(goal.current + steps[event.key]);
    else if (event.key === "Home") goTo(0);
    else if (event.key === "End") goTo(1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const step = stepAt(moments, fold);
  return (
    <div className="fold-control">
      <button type="button" className="icon-button solid" aria-label={playing ? t("Stop folding") : fold > 0.98 ? t("Unfold the box") : t("Fold the box")} onClick={toggle}>
        {playing ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
      </button>
      <label>
        <span>Fold</span>
        <input type="range" className="crease-range" min={0} max={100} step={1} value={Math.round(fold * 100)} aria-valuetext={t("{percent} % folded", { percent: Math.round(fold * 100) })} onKeyDown={key} onChange={(event) => goTo(event.currentTarget.valueAsNumber / 100)} style={{ "--done": `${fold * 100}%` } as CSSProperties} />
      </label>
      <p className="fold-step">{invite ?? t(moments[step].text)}</p>
    </div>
  );
}
