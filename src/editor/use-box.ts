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
  const { value: design, set, reset } = history;
  /** Until something is changed, the box is only a sample. It is made again when the language changes, and not stored. */
  const [own, setOwn] = useState(false);
  const isOwn = useRef(false);
  const make = useRef<(say: Say) => Design>((say) => starter(say));
  const asked = useRef(false);
  const latest = useRef(design);
  latest.current = design;
  const [earlier, setEarlier] = useState<readonly Earlier[]>([]);

  const claim = useCallback(() => {
    isOwn.current = true;
    setOwn(true);
  }, []);

  useEffect(() => {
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

  const change = useCallback<Change>(
    (next, label) => {
      const after = typeof next === "function" ? next(latest.current) : next;
      if (after === latest.current) return;
      claim();
      // Two changes in one go build on each other, not on what was drawn last.
      latest.current = after;
      set(after, label);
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

  const draft = useDraft<Design>(draftName, own ? design : null, (value) => {
    const kept = readDesign(value);
    if (!kept) return;
    if ((asked.current || isOwn.current) && !same(kept, latest.current)) {
      // A link brought another box along. The stored one moves over, but it is not lost.
      keep(kept);
      toast(t("Your last box, {name}, is still here.", { name: titleOf(kept) }), { id: "last-box", duration: 15_000, action: { label: t("Go back to it"), onClick: () => exchange(kept) } });
      return;
    }
    claim();
    reset(kept);
  });

  const waiting = useRef<(() => void)[]>([]);
  const { ready } = draft;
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

  const { undo, redo, canUndo, canRedo } = history;
  return { design, change, undo, redo, canUndo, canRedo, exchange, whenReady, savedAt: draft.savedAt, refused: draft.refused, earlier };
}
