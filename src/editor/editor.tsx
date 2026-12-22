"use client";
// Stands in until the workspace is finished: the drawing and the folded box side by side.
import { useEffect, useMemo, useRef } from "react";
import { starter } from "@/box/design";
import { structureOf } from "@/box/structures";
import { FoldSlider } from "@/draw/fold-slider";
import { Pattern } from "@/draw/pattern";
import { useFolding } from "@/draw/use-folding";
import { usePrint } from "@/draw/use-type";
import { cameraFor, front, lowest } from "@/stage/camera";
import { loadPictures, paintPattern } from "@/stage/paint";
import { useStage } from "@/stage/use-stage";
import "@/draw/draw.css";

export function Editor() {
  const design = useMemo(() => starter(), []);
  const blank = useMemo(() => structureOf(design.structure).build(design), [design]);
  const print = usePrint(blank, design);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { stage, turn } = useStage(canvas);
  const draw = () => {
    if (!stage) return;
    const pose = blank.pose(folding.now.current);
    stage.draw({ pose, camera: cameraFor(blank, folding.now.current, pose, front, 900, 900), ground: { kind: "table", level: lowest(blank, pose) }, shadow: 0.4 });
  };
  const paint = useRef(draw);
  const folding = useFolding(() => paint.current(), 0.7);
  paint.current = draw;
  useEffect(() => {
    if (!stage) return;
    stage.setBlank(blank, { stock: design.stock, inside: design.inside, board: design.board, fibre: { x: 0, y: 0, size: 80, strength: 1 } });
    loadPictures(print.layers).then((images) => {
      const texture = document.createElement("canvas");
      paintPattern(texture, blank.bounds, 8, { blank, layers: print.layers, grounds: print.grounds, family: print.type.family, images });
      stage.setPrint(texture, blank.bounds);
      paint.current();
    });
  }, [stage, blank, design, print]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: turn counts what has arrived since
  useEffect(() => paint.current(), [turn]);
  return (
    <div className="page" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 40, padding: 32 }}>
      <h1 className="unseen">Editor</h1>
      <Pattern blank={blank} stock={design.stock} print={print} name="editor" />
      <div className="on-kraft" style={{ padding: 20 }}>
        <canvas ref={canvas} width={900} height={900} style={{ width: "100%", height: "auto" }} aria-hidden="true" />
        <FoldSlider folding={folding} moments={blank.steps} />
      </div>
    </div>
  );
}
