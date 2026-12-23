import { describe, expect, it } from "vitest";
import { apply, join } from "@/box/matrix";
import { type Format, pageBlanks } from "./page-box";
import { viewOver } from "./view-over";

describe.each(["wide", "tall"] as const satisfies readonly Format[])("the sheet on the first page, %s", (format) => {
  const blank = pageBlanks[format];
  const half = blank.board / 2;
  const seen = (fold: number, side: 1 | -1) => {
    const pose = blank.pose(fold);
    const view = viewOver(blank, fold, pose, { yaw: 0, pitch: 0 });
    return blank.facets.flatMap((facet, index) => facet.outline.map(([x, y]) => ({ x, y, at: apply(join(view, pose[index]), [x, -y, side * half]) })));
  };
  it("starts exactly where the page has printed it, level with the page", () => {
    const { x: left, y: top, w, h } = blank.panels[0].face;
    for (const { x, y, at } of seen(0, 1)) {
      expect(at[2]).toBeCloseTo(0, 6);
      expect(at[0]).toBeCloseTo(x - left - w / 2, 6);
      expect(at[1]).toBeCloseTo(top + h / 2 - y, 6);
    }
  });
  it("never dips below the page while it folds", () => {
    for (let step = 0; step <= 40; step += 1) {
      const lowest = Math.min(...seen(step / 40, -1).map(({ at }) => at[2]));
      expect(lowest, `at ${step / 40}`).toBeGreaterThan(-blank.board - 1e-6);
    }
  });
});
