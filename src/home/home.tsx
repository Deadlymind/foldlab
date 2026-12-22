"use client";
import { useMemo, useState } from "react";
import type { Measure } from "@/box/blank";
import { starter } from "@/box/starter";
import { fitted, structureOf } from "@/box/structures";
import { usePrint } from "@/draw/use-type";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { FilesSection } from "./files-section";
import { Hero } from "./hero";
import { KindsSection } from "./kinds-section";
import { MeasureSection } from "./measure-section";
import "@/draw/draw.css";
import "./home.css";

const { w, d, h, board } = starter();

/** The first page. The box in it is a real design: what is changed here is what gets downloaded and opened. */
export function Home() {
  const language = useLocale();
  const [size, setSize] = useState({ w, d, h, board });
  // biome-ignore lint/correctness/useExhaustiveDependencies: the words change with the language
  const plain = useMemo(() => starter(t), [language]);
  const design = useMemo(() => ({ ...plain, ...size }), [plain, size]);
  const blank = useMemo(() => structureOf("carton").build(size), [size]);
  const print = usePrint(blank, design);
  const change = (measure: Measure, value: number) => setSize((now) => fitted("carton", { ...now, [measure]: value }));
  const link = `/editor/?box=carton&w=${size.w}&d=${size.d}&h=${size.h}`;
  return (
    <>
      <Hero />
      <MeasureSection design={design} blank={blank} print={print} onChange={change} link={link} />
      <KindsSection />
      <FilesSection design={design} blank={blank} print={print} link={link} />
    </>
  );
}
