import { describe, it, expect } from "vitest";
import { base, carton, previewFaces, displayLength, readLength } from "./box";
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
  it("keeps fractional dimensions, clamps invalid lengths and converts inches", () => {
    expect(readLength("2.125", "in", 20)).toBe(53.98);
    expect(displayLength(53.98, "in")).toBe(2.125);
    expect(readLength("0", "mm", 62)).toBe(20);
    expect(readLength("9", "in", 62)).toBe(180);
    expect(readLength("", "mm", 62.35)).toBe(62.35);
    expect(readLength("NaN", "mm", 62.35)).toBe(62.35);
  });
  it("preserves each 5 mm margin and avoids phantom pages at exact fits", () => {
    const n = net(carton({ ...base, w: 95.25, d: 35.75, h: 20 }));
    expect([n.w, n.h]).toEqual([283, 111.5]);
    expect(tiles(n.w, n.h, "a4")).toMatchObject({
      cols: 1,
      rows: 1,
      width: 297,
    });
    expect(tiles(n.w + 0.02, n.h, "a4").cols).toBe(2);
    expect(tiles(201.9, 259.4, "letter")).toMatchObject({ cols: 1, rows: 1 });
    expect(tiles(245.48, 399.23, "custom")).toMatchObject({ cols: 1, rows: 1 });
  });
  it("scores every shared hinge exactly once for all structures", () => {
    for (const shape of ["carton", "open", "sleeve"] as const) {
      const panels = carton({ ...base, shape, w: 22.46, d: 64.95, h: 24.91 });
      const n = net(panels);
      expect(n.scores.split("M").length - 1).toBe(panels.length - 1);
      expect(n.cuts.split("M").length - 1).toBe(panels.length * 2 + 2);
      expect(net(panels, false, false).svg).not.toMatch(
        /polygon|text|score|image|ellipse/,
      );
      expect(net(panels, false, false).cuts).toBe(n.cuts);
    }
  });
  it("keeps custom back artwork separate and produces encodable XML", () => {
    const faces = carton({
      ...base,
      customBack: true,
      backTitle: "A & B",
      backDetail: "☀️\ud800🥕<>",
    });
    const back = faces.find((f) => f.id === "back")!;
    expect(back.art).toContain("A &#38; B");
    expect(back.art).toContain("☀️🥕&#60;&#62;");
    expect(back.art).not.toContain("MONO");
    expect(faces[0].art).toContain("MONO");
    expect(() => encodeURIComponent(net(faces).svg)).not.toThrow();
  });
  it("sizes rotated side labels to their available height", () => {
    const side = carton({
      ...base,
      d: 180,
      h: 20,
      detail: "W".repeat(40),
    }).find((f) => f.id === "right")!;
    const size = Number(/font-size="([^"]+)"/.exec(side.art!)?.[1]);
    expect(size * 40).toBeLessThan(20);
  });
});
