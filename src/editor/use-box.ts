"use client";
// The box in the workspace: where it comes from, every change to it, and how it is kept.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Design } from "@/box/design";
import { readDesign } from "@/box/design";
import { type Say, starter } from "@/box/starter";
import { titleOf } from "@/box/title";
import { t } from "@/i18n";
import { toast, useDraft, useHistory } from "@/kit";
import { useLocale } from "@/use-locale";
import { askedIn } from "./address";
import { draftName } from "./draft-name";
import { clearLeft, leaveBehind, leftBehind } from "./last-words";
import { type Earlier, readShelf, shelve } from "./shelf";

export type Change = (next: Design | ((now: Design) => Design), label?: string) => void;
export type Box = {
  design: Design;
  change: Change;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  /** Puts another box on the table. The one that lay there goes on the shelf, and undo brings it back. */
  exchange: (next: Design, taken?: number) => void;
  /** Runs once the stored box is back, so that nothing gets lost in between. */
  whenReady: (run: () => void) => void;
  savedAt: number | null;
  refused: boolean;
  earlier: readonly Earlier[];
};

const same = (a: Design, b: Design): boolean => JSON.stringify(a) === JSON.stringify(b);

export function useBox(): Box {
  const language = useLocale();
  const history = useHistory<Design>(() => starter());
  const { set, reset } = history;
  /** What a hand is changing right now. It becomes a step in the history when the hand lets go. */
  const [live, setLive] = useState<Design>();
  const design = live ?? history.value;
  /** Until something is changed, the box is only a sample. It is made again when the language changes, and not stored. */
  const [own, setOwn] = useState(false);
  const isOwn = useRef(false);
  const make = useRef<(say: Say) => Design>((say) => starter(say));
  const asked = useRef(false);
  const latest = useRef(design);
  latest.current = design;
  /** When the box was last changed in this visit, and when the store last got it. */
  const changedAt = useRef(0);
  const storedAt = useRef(0);
  const openedAt = useRef(0);
  const [earlier, setEarlier] = useState<readonly Earlier[]>([]);

  const claim = useCallback(() => {
    isOwn.current = true;
    setOwn(true);
  }, []);

  useEffect(() => {
    openedAt.current = Date.now();
    const wanted = askedIn(location.search);
    if (wanted) {
      make.current = wanted;
      asked.current = true;
      const address = new URL(location.href);
      for (const name of ["page", "box", "w", "d", "h", "board"]) address.searchParams.delete(name);
      window.history.replaceState(window.history.state, "", address);
    }
    readShelf()
      .then(setEarlier)
      .catch(() => undefined);
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words on the sample change with the language
  useEffect(() => {
    if (!isOwn.current) reset(make.current(t));
  }, [language, reset]);

  const keep = useCallback((one: Design, taken?: number) => {
    shelve(one, taken)
      .then(setEarlier)
      .catch(() => undefined);
  }, []);

  // While a button or a finger is down, everything that changes is one step,
  // however long the hand takes and however often it rests on the way.
  const pressed = useRef(false);
  const held = useRef<Design>(undefined);
  const letGo = useCallback(() => {
    pressed.current = false;
    if (!held.current) return;
    set(held.current);
    held.current = undefined;
    setLive(undefined);
  }, [set]);
  useEffect(() => {
    const press = () => {
      letGo();
      pressed.current = true;
    };
    // The button may have been let go outside of the window.
    const move = (event: PointerEvent) => {
      if (pressed.current && event.pointerType === "mouse" && !event.buttons) letGo();
    };
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", letGo);
    window.addEventListener("pointercancel", letGo);
    window.addEventListener("blur", letGo);
    return () => {
      window.removeEventListener("pointerdown", press, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", letGo);
      window.removeEventListener("pointercancel", letGo);
      window.removeEventListener("blur", letGo);
    };
  }, [letGo]);

  const change = useCallback<Change>(
    (next, label) => {
      const after = typeof next === "function" ? next(latest.current) : next;
      if (after === latest.current) return;
      claim();
      changedAt.current = Date.now();
      // Two changes in one go build on each other, not on what was drawn last.
      latest.current = after;
      if (pressed.current) {
        held.current = after;
        setLive(after);
      } else set(after, label);
    },
    [claim, set],
  );
  const exchange = useCallback(
    (next: Design, taken?: number) => {
      if (isOwn.current && !same(next, latest.current)) keep(latest.current, taken);
      change(next);
    },
    [change, keep],
  );

  const bringBack = (kept: Design) => {
    if ((asked.current || isOwn.current) && !same(kept, latest.current)) {
      // A link brought another box along. The stored one moves over, but it is not lost.
      keep(kept);
      toast(t("Your last box, {name}, is still here.", { name: titleOf(kept) }), { id: "last-box", duration: 15_000, action: { label: t("Go back to it"), onClick: () => exchange(kept) } });
      return;
    }
    claim();
    reset(kept);
  };
  const restored = useRef(false);
  /** What was left behind is newer than what is stored, because every later saving clears it. */
  const restore = (stored: unknown) => {
    if (restored.current) return;
    restored.current = true;
    const left = leftBehind();
    const kept = left?.design ?? readDesign(stored);
    if (kept) bringBack(kept);
    // Until it is stored again, it has to be left behind again.
    if (left && !asked.current) changedAt.current = Date.now();
  };
  const draft = useDraft<Design>(draftName, own ? design : null, restore);
  const { savedAt, ready } = draft;
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, when it is clear that nothing was stored
  useEffect(() => {
    if (ready) restore(undefined);
  }, [ready]);
  useEffect(() => {
    if (!savedAt) return;
    storedAt.current = savedAt;
    // At first this is the time of an earlier visit, and what was left behind after it is still needed.
    if (savedAt >= openedAt.current) clearLeft();
  }, [savedAt]);
  useEffect(() => {
    const leave = () => {
      // The store gets what was last drawn, which can be a moment older than the last change.
      if (changedAt.current && changedAt.current > storedAt.current - 100) leaveBehind(latest.current);
    };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      // Another page of the site is opened without the browser leaving this one.
      leave();
    };
  }, []);

  const waiting = useRef<(() => void)[]>([]);
  const isReady = useRef(ready);
  isReady.current = ready;
  const whenReady = useCallback((run: () => void) => {
    if (isReady.current) run();
    else waiting.current.push(run);
  }, []);
  useEffect(() => {
    if (!ready) return;
    for (const run of waiting.current.splice(0)) run();
  }, [ready]);

  const { redo, canUndo, canRedo } = history;
  /** In the middle of a pull, undo takes back the pull. */
  const undo = () => {
    if (!held.current) history.undo();
    held.current = undefined;
    setLive(undefined);
  };
  return { design, change, undo, redo, canUndo: canUndo || live !== undefined, canRedo: canRedo && live === undefined, exchange, whenReady, savedAt, refused: draft.refused, earlier };
}
