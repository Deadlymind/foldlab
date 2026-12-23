import { afterEach, describe, expect, it } from "vitest";
import { setDictionary } from "@/i18n";
import { count, inOnePiece, inUnit, length, pulled, readLength, readNumber, sizeText, stepped, unitName } from "./numbers";

afterEach(() => setDictionary("en", {}));
const side = [15, 600] as const;
const boxes = [1, 1_000_000] as const;

describe("numbers that are shown", () => {
  it("have the signs of the language and always the same figures", () => {
    expect([count(1234.5, 1), length(1234.5), inUnit(63.5, "in")]).toEqual(["1,234.5", "1234.5", "2.5"]);
    setDictionary("de", {});
    expect([count(1234.5, 1), length(1234.5), inUnit(63.5, "in")]).toEqual(["1.234,5", "1234,5", "2,5"]);
    setDictionary("bn", {});
    expect(length(62)).toBe("62");
  });
  it("never say minus nothing", () => {
    expect([length(-0.04), count(-0), length(-1.26)]).toEqual(["0", "0", "-1.3"]);
  });
  it("keep a size on one line", () => {
    expect(sizeText([62, 34.25, 88])).toBe("62\u00a0×\u00a034.3\u00a0×\u00a088\u00a0mm");
    expect(sizeText([25.4, 63.5], "in")).toBe("1\u00a0×\u00a02.5\u00a0in");
  });
  it("name their unit in the language of the reader", () => {
    setDictionary("ru", { "{size} mm": "{size} мм" });
    expect([sizeText([62, 88.5]), unitName("mm"), unitName("in")]).toEqual(["62\u00a0×\u00a088,5\u00a0мм", "мм", "in"]);
    expect(readLength("62,5 мм", "in", side)).toBe(62.5);
    expect(readLength("62,5 mm", "in", side)).toBe(62.5);
  });
  it("stay in one piece between words that run from right to left", () => {
    setDictionary("ar", { "{size} mm": "{size} مم" });
    expect(sizeText([62, 88])).toBe("\u2068" + "62\u00a0×\u00a088\u00a0مم" + "\u2069");
    expect(readLength("62 مم", "mm", side)).toBe(62);
    // Left alone, "4.9 m²" reads "m² 4.9" in a line of Arabic.
    expect(inOnePiece("4.9 m²")).toBe("\u2068" + "4.9 m²" + "\u2069");
    setDictionary("en", {});
    expect(inOnePiece("4.9 m²")).toBe("4.9 m²");
  });
});

describe("numbers that are stepped and pulled", () => {
  it("add up in inches: sixteen steps are one inch, up and down", () => {
    let size = 25.4;
    for (let step = 0; step < 16; step += 1) size = stepped(size, 1, "in");
    expect(size).toBe(50.8);
    for (let step = 0; step < 160; step += 1) size = stepped(size, 1, "in");
    expect(size).toBe(304.8);
    for (let step = 0; step < 176; step += 1) size = stepped(size, -1, "in");
    expect(size).toBe(25.4);
    expect(stepped(25.4, 10, "in")).toBe(41.275);
  });
  it("go to the next mark of the ruler from anywhere", () => {
    // 62.6 mm are 2.465 in: between 2 7/16 and 2 1/2.
    expect([stepped(62.6, 1, "in"), stepped(62.6, -1, "in")]).toEqual([63.5, 61.9125]);
    // A length that was cut to a tenth of a millimetre does not stay where it is.
    expect(stepped(1000.1, 1, "in")).toBe(1001.7125);
  });
  it("go by whole steps in millimetres", () => {
    expect([stepped(62.5, 1, "mm"), stepped(0.35, 1, "mm", 0.05), stepped(120, -10, undefined, 10)]).toEqual([63.5, 0.4, 20]);
  });
  it("end on a mark of the ruler when a hand pulls", () => {
    expect([pulled(62.4, "mm"), pulled(62.5001, "mm")]).toEqual([62, 63]);
    expect(pulled(63, "in")).toBe(63.5);
  });
});

describe("numbers that are typed", () => {
  it("may have a point or a comma", () => {
    for (const typed of ["62.5", "62,5", " 62.5 ", "62.5 mm", "62,5mm", "+62.5"]) expect(readLength(typed, "mm", side)).toBeCloseTo(62.5, 6);
    expect(readLength(".5", "in", side)).toBeCloseTo(12.7, 6);
  });
  it("may be parted into thousands in every way that is usual", () => {
    for (const typed of ["1,000", "1.000", "1 000", "1\u00a0000", "1\u202f000", "1'000", "1’000", "1000", "1000,0"]) expect(readNumber(typed, boxes), typed).toBe(1000);
    for (const typed of ["250,000", "250.000", "2,50,000", "250,000.00", "250.000,00"]) expect(readNumber(typed, boxes), typed).toBe(250_000);
  });
  it("mean what fits the field where a sign could mean both", () => {
    expect(readLength("100.000", "mm", side)).toBe(100);
    expect(readLength("1.250", "in", side)).toBeCloseTo(31.75, 6);
    expect(readNumber("1.500", [0, 5])).toBe(1.5);
  });
  it("may name another unit than the field", () => {
    expect(readLength("5 cm", "mm", side)).toBe(50);
    expect(readLength("5cm", "in", side)).toBe(50);
    expect(readLength("2.5 in", "mm", side)).toBeCloseTo(63.5, 6);
    expect(readLength('3"', "mm", side)).toBeCloseTo(76.2, 6);
    expect(readLength("80 mm", "in", side)).toBe(80);
  });
  it("may have parts of an inch", () => {
    for (const typed of ["2 1/2", "2½", "2 ½ in", "5/2", '2 1/2"']) expect(readLength(typed, "in", side), typed).toBeCloseTo(63.5, 6);
  });
  it("may be typed in the figures of another script", () => {
    for (const typed of ["٦٢", "۶۲", "६२", "৬২", "６２"]) expect(readLength(typed, "mm", side), typed).toBe(62);
    expect(readLength("٦٢٫٥", "mm", side)).toBeCloseTo(62.5, 6);
    expect(readNumber("−90", [-180, 180], "°")).toBe(-90);
    expect(readNumber("45°", [-180, 180], "°")).toBe(45);
  });
  it("are given as they are when they are too large, so that the field can say so", () => {
    expect(readLength("9000", "mm", side)).toBe(9000);
    expect(readNumber("1/0", boxes)).toBe(Number.POSITIVE_INFINITY);
  });
  it("are not made up from something else", () => {
    for (const typed of ["", " ", "wide", "mm", "12 x 30", "2 1", "1,2,3", "1.2.3,4", "--5", "1e5", "62mmm"]) expect(readLength(typed, "mm", side), typed).toBeUndefined();
  });
});
