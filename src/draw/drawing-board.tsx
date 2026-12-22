"use client";
import { type CSSProperties, type ReactNode, type Ref, useRef } from "react";
import type { Blank } from "@/box/blank";
import { roomAround } from "./rulers";

/**
 * Holds a pattern at the largest scale that fits, together with everything
 * that is written around it. `--mm` is one millimetre of board on the screen,
 * and all parts of the drawing are placed with it, so nothing has to be
 * measured before the first paint.
 */
export function DrawingBoard({ blank, children, held, zoom = 1, board, sheet: given }: { blank: Blank; children: ReactNode; /** Keeps the scale while a handle is being pulled. */ held: boolean; zoom?: number; board?: Ref<HTMLDivElement>; sheet?: Ref<HTMLDivElement> }) {
  const sheet = useRef<HTMLDivElement | null>(null);
  const kept = useRef<string>(undefined);
  if (!held) kept.current = undefined;
  else kept.current ??= sheet.current ? `${sheet.current.clientWidth / blank.bounds.w}px` : undefined;
  const room = roomAround(blank);
  const style = {
    "--w": blank.bounds.w,
    "--h": blank.bounds.h,
    "--zoom": zoom,
    "--wide-room": `${Math.round(room.left + room.right)}px`,
    "--tall-room": `${Math.round(room.top + room.bottom)}px`,
    margin: `${Math.round(room.top)}px ${Math.round(room.right)}px ${Math.round(room.bottom)}px ${Math.round(room.left)}px`,
    ...(kept.current ? { "--mm": kept.current } : {}),
  } as CSSProperties;
  return (
    <div ref={board} className="drawing-board" data-zoomed={zoom > 1 || undefined} data-ltr>
      <div
        ref={(element) => {
          sheet.current = element;
          if (typeof given === "function") given(element);
          else if (given) given.current = element;
        }}
        className="drawing-sheet"
        style={style}
      >
        {children}
      </div>
    </div>
  );
}
