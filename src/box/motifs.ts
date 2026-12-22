// Marks to print on a panel. Each is one path in a square from -50 to 50.
const round = (value: number): number => Math.round(value * 100) / 100;
const at = (radius: number, degrees: number): string => {
  const angle = ((degrees - 90) * Math.PI) / 180;
  return `${round(radius * Math.cos(angle))} ${round(radius * Math.sin(angle))}`;
};
const circle = (x: number, y: number, r: number): string => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const around = (count: number, draw: (degrees: number) => string): string => Array.from({ length: count }, (_, index) => draw((360 / count) * index)).join("");

/** Six petals around a hole. */
const flower = `${around(6, (d) => `M${at(13, d - 24)}C${at(34, d - 40)} ${at(49, d - 26)} ${at(49, d)}C${at(49, d + 26)} ${at(34, d + 40)} ${at(13, d + 24)}Z`)}${circle(0, 0, 8.5)}`;
const sun = `${circle(0, 0, 21)}${around(12, (d) => `M${at(27, d - 5)}L${at(49, d - 3.4)}L${at(49, d + 3.4)}L${at(27, d + 5)}Z`)}`;
const star = `M${Array.from({ length: 16 }, (_, index) => at(index % 2 ? 21 : 49, 22.5 * index)).join("L")}Z`;
const leaf = "M0 49C-31 28 -36 -14 0 -49C36 -14 31 28 0 49ZM-1.6 40L1.6 40L1.6 21L16 8L13.6 5.4L1.6 16L1.6 -4L13 -15L10.6 -17.4L1.6 -8.6L1.6 -30L-1.6 -30L-1.6 -8.6L-10.6 -17.4L-13 -15L-1.6 -4L-1.6 16L-13.6 5.4L-16 8L-1.6 21Z";
const drop = "M0 -49C17 -23 33 -4 33 15.5A33 33 0 0 1 -33 15.5C-33 -4 -17 -23 0 -49ZM-20 14A20.5 20.5 0 0 0 -2 35.5L-1.4 30A15 15 0 0 1 -14.6 14Z";
const waves = [-33, -11, 11, 33].map((y) => `M-49 ${y - 5}C-37 ${y - 16} -25 ${y - 16} -12.5 ${y - 5}S12 ${y + 6} 24.5 ${y - 5}S42 ${y - 13} 49 ${y - 8}L49 ${y + 1}C42 ${y - 4} 37 ${y - 6} 24.5 ${y + 4}S0 ${y + 15} -12.5 ${y + 4}S-37 ${y - 7} -49 ${y + 4}Z`).join("");
const dots = Array.from({ length: 25 }, (_, index) => circle(((index % 5) - 2) * 21, (Math.floor(index / 5) - 2) * 21, 6)).join("");

// Handling marks as on shipping boxes: this way up, handle with care, keep dry.
const up = "M-40 44L40 44L40 49L-40 49ZM-31 38L-31 -14L-44 -14L-24.5 -46L-5 -14L-18 -14L-18 38ZM18 38L18 -14L5 -14L24.5 -46L44 -14L31 -14L31 38Z";
const fragile = "M-26 -49L26 -49C27 -20 22 1 5 7L5 36C7 41 13 43 21 44L21 49L-21 49L-21 44C-13 43 -7 41 -5 36L-5 7C-22 1 -27 -20 -26 -49ZM3 -49L-6 -31L4 -26L-3 -11L13 -30L4 -35L11 -49Z";
const dry = "M-3 -38A47 40 0 0 0 -49 1C-42 -5 -32 -5 -25 1C-19 -5 -9 -5 -2.6 0L-2.6 34C-2.6 41 -13 41 -13 34L-18.5 34C-18.5 48.500 2.6 48.500 2.6 34L2.6 0C9 -5 19 -5 25 1C32 -5 42 -5 49 1A47 40 0 0 0 3 -38L3 -43L-3 -43ZM-33 -49L-29 -49L-31 -38ZM29 -49L33 -49L31 -38Z";

export const motifs = {
  flower: { name: "Flower", d: flower },
  sun: { name: "Sun", d: sun },
  star: { name: "Star", d: star },
  leaf: { name: "Leaf", d: leaf },
  drop: { name: "Drop", d: drop },
  waves: { name: "Waves", d: waves },
  dots: { name: "Dots", d: dots },
  up: { name: "This way up", d: up },
  fragile: { name: "Handle with care", d: fragile },
  dry: { name: "Keep dry", d: dry },
} as const;
export type MotifId = keyof typeof motifs;
export const isMotif = (id: unknown): id is MotifId => typeof id === "string" && Object.hasOwn(motifs, id);
