"use client";
// How someone likes to work: the unit, the paper, what is shown. Kept apart from the box, because it is not part of it.
import { useCallback, useEffect, useState } from "react";
import type { Unit } from "@/draw/measure-field";
import { papers } from "@/box/pages";
import { readKey, writeKey } from "@/kit";
import { type Options, paperHere, plainOptions } from "@/output/options";
import { settingsName } from "./draft-name";

export type Shown = { print: boolean; crease: boolean; glue: boolean; grid: boolean; pages: boolean };
export type Settings = { unit: Unit; shown: Shown; output: Options; /** The part of the workspace that the pattern takes, in percent. */ share: number };
export const plainSettings: Settings = { unit: "mm", shown: { print: true, crease: true, glue: true, grid: true, pages: false }, output: plainOptions, share: 54 };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
/** Takes over what is known and leaves the rest as it was. */
function read(value: unknown, base: Settings): Settings {
  if (!isRecord(value)) return base;
  const flags = <T extends Record<string, unknown>>(from: unknown, to: T): T => (isRecord(from) ? (Object.fromEntries(Object.entries(to).map(([key, now]) => [key, typeof from[key] === typeof now ? from[key] : now])) as T) : to);
  const output = flags(value.output, base.output);
  return {
    unit: value.unit === "in" ? "in" : "mm",
    shown: flags(value.shown, base.shown),
    output: { ...output, paper: Object.hasOwn(papers, output.paper) ? output.paper : base.output.paper, bleed: Math.min(5, Math.max(0, output.bleed)) },
    share: typeof value.share === "number" ? Math.min(75, Math.max(25, value.share)) : base.share,
  };
}

export function useSettings(): [Settings, (change: Partial<Settings>) => void] {
  const [settings, setSettings] = useState(plainSettings);
  useEffect(() => {
    let active = true;
    const here = { ...plainSettings, output: { ...plainOptions, paper: paperHere() } };
    readKey(settingsName)
      .then((kept) => active && setSettings(read(kept, here)))
      .catch(() => active && setSettings(here));
    return () => {
      active = false;
    };
  }, []);
  const change = useCallback((next: Partial<Settings>) => {
    setSettings((now) => {
      const after = { ...now, ...next };
      // Without storage they last as long as the page does.
      writeKey(settingsName, after).catch(() => undefined);
      return after;
    });
  }, []);
  return [settings, change];
}
