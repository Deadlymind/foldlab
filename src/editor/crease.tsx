"use client";
import { type PointerEvent as Press, useRef } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

export const narrowest = 25;
export const widest = 75;
const keep = (share: number): number => Math.min(widest, Math.max(narrowest, share));

/** The crease between the two halves of the workspace. Pull it to give one of them more room. */
export function Crease({ share, plain, onChange }: { share: number; /** Where a double click puts it back. */ plain: number; onChange: (share: number) => void }) {
  useLocale();
  const held = useRef(false);
  const pull = (event: Press<HTMLDivElement>) => {
    const box = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!held.current || !box) return;
    // The drawing is always on the left, in every language.
    onChange(keep(Math.round(((event.clientX - box.left) / box.width) * 1000) / 10));
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a rule across the page cannot be moved
    <div
      role="separator"
      className="crease"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t("Room for the pattern")}
      aria-valuenow={Math.round(share)}
      aria-valuemin={narrowest}
      aria-valuemax={widest}
      onPointerDown={(event) => {
        if (event.button) return;
        held.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={pull}
      onPointerUp={() => (held.current = false)}
      onPointerCancel={() => (held.current = false)}
      onDoubleClick={() => onChange(plain)}
      onKeyDown={(event) => {
        const by = event.key === "ArrowLeft" ? -2 : event.key === "ArrowRight" ? 2 : 0;
        if (!by) return;
        event.preventDefault();
        onChange(keep(share + by));
      }}
    />
  );
}
