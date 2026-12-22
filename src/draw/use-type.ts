"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Blank } from "@/box/blank";
import type { Design } from "@/box/design";
import { groundsOf, type Layer, layersOf } from "@/box/print";
import { estimate, type Measure } from "@/box/type";
import { familyOf, loadType, measureWith } from "@/stage/paint";

export type Type = { measure: Measure; family: string; /** Whether the real font has been measured. */ ready: boolean };
const guess: Type = { measure: estimate, family: "Archivo, sans-serif", ready: false };

/** Measures the words of a design with the real font as soon as it has arrived. */
export function useType(areas: Design["areas"]): Type {
  const [type, setType] = useState<Type>(guess);
  const words = Object.values(areas).flatMap((area) => area.items.flatMap((item) => (item.kind === "text" ? [{ text: item.text, weight: item.weight, stretch: item.stretch }] : [])));
  const latest = useRef(words);
  latest.current = words;
  // New letters may need another part of the font; typing the same ones again does not.
  const letters = [...new Set(words.flatMap(({ text, weight }) => [...text].map((letter) => letter + weight)))].sort().join("");
  // biome-ignore lint/correctness/useExhaustiveDependencies: the letters stand for the words
  useEffect(() => {
    let active = true;
    const family = familyOf();
    loadType(latest.current, family).then(() => {
      if (active) setType({ measure: measureWith(family), family, ready: true });
    });
    return () => {
      active = false;
    };
  }, [letters]);
  return type;
}

export type PrintOf = { layers: Layer[]; grounds: ReturnType<typeof groundsOf>; type: Type };
export function usePrint(blank: Blank, design: Design): PrintOf {
  const type = useType(design.areas);
  const { areas, stock, ink, accent } = design;
  return useMemo(() => {
    const colours = { areas, stock, ink, accent };
    return { layers: layersOf(blank, colours, type.measure), grounds: groundsOf(blank, colours), type };
  }, [blank, areas, stock, ink, accent, type]);
}
