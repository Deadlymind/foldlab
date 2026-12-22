"use client";
import { type ReactNode, type ToggleEvent, useCallback, useId, useRef, useState } from "react";

const gap = 6;

/** A flap that hangs from its button: a menu or a few settings. On a phone it comes up from the lower edge. */
export function Flap({ label, face, className = "", kind = "", above = false, children }: { label: string; /** What stands on the button. Without words on it, the label is read out. */ face: ReactNode; className?: string; kind?: string; /** For buttons at the foot: the flap stands on the button instead of hanging from it. */ above?: boolean; children: (close: () => void) => ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const flap = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => flap.current?.hidePopover(), []);

  /** Puts it at its button before it shows, and moves it back into the window once its size is known. */
  const place = (measured: boolean) => {
    const from = button.current?.getBoundingClientRect();
    const sheet = flap.current;
    if (!from || !sheet) return;
    const { innerWidth, innerHeight } = window;
    const rtl = getComputedStyle(document.documentElement).direction === "rtl";
    const start = rtl ? innerWidth - from.right : from.left;
    const inside = measured ? Math.max(8, Math.min(start, innerWidth - sheet.offsetWidth - 8)) : start;
    sheet.style.inset = "auto";
    sheet.style.setProperty("inset-inline-start", `${inside}px`);
    if (above) {
      sheet.style.bottom = `${innerHeight - from.top + gap}px`;
      sheet.style.maxHeight = `${from.top - gap - 8}px`;
    } else {
      sheet.style.top = `${from.bottom + gap}px`;
      sheet.style.maxHeight = `${innerHeight - from.bottom - gap - 8}px`;
    }
  };
  const change = (event: ToggleEvent<HTMLDivElement>, measured: boolean) => {
    const opens = event.newState === "open";
    // What is inside is only there while one can see it.
    if (opens || measured) setOpen(opens);
    if (opens) place(measured);
  };
  return (
    <>
      <button ref={button} type="button" className={className} popoverTarget={id} aria-label={label} title={label}>
        {face}
      </button>
      <div ref={flap} id={id} popover="auto" className={`flap ${above ? "flap-above" : ""} ${kind}`} aria-label={label} role="dialog" onBeforeToggle={(event) => change(event, false)} onToggle={(event) => change(event, true)}>
        {open ? children(close) : null}
      </div>
    </>
  );
}
