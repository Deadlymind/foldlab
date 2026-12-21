import { describe, it, expect } from "vitest";
import { base, carton, previewFaces } from "./box";
import { net, project, tiles } from "./paper";
describe("carton geometry", () => {
  it("flat polygons match their positions on paper", () => {
    for (const f of carton(base, 0))
      f.poly.forEach(([x, y], i) => {
        expect(f.world[i][0]).toBeCloseTo(x);
        expect(f.world[i][1]).toBeCloseTo(y);
        expect(f.world[i][2]).toBeCloseTo(0);
      });
  });
  it("the back closes against the left edge", () => {
    const faces = carton(base);
    const back = faces.find((f) => f.id === "back")!;
    expect(back.world[1][0]).toBeCloseTo(0);
    expect(back.world[1][2]).toBeCloseTo(-base.d);
  });
  it("sleeves have no lid and escape user text", () => {
    const f = carton({ ...base, shape: "sleeve", title: "<script>" });
    expect(f).toHaveLength(5);
    expect(net(f).svg).not.toContain("<script>");
  });
  it("supports tiled output and orthographic views", () => {
    expect(tiles(320, 102, "a4").cols).toBeGreaterThan(1);
    expect(project(previewFaces(base, 100), 90, 30)).not.toMatch(
      /NaN|Infinity/,
    );
  });
});
