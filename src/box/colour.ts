// Small sums with colours written as #rrggbb.
export type Rgb = [number, number, number];
export const parts = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
};
export const toHex = (rgb: readonly number[]): string => `#${rgb.map((part) => Math.round(Math.min(255, Math.max(0, part))).toString(16).padStart(2, "0")).join("")}`;
/** Lighter above 1, darker below it. Shade on board is warm: blue goes first, red last. The 3D stage does the same. */
const fall = [0.8, 1, 1.18];
export const shade = (hex: string, light: number): string => toHex(parts(hex).map((part, index) => part * (light < 1 ? 1 - (1 - light) * fall[index] : light)));

const linear = (part: number): number => (part <= 10 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4);
export const luminance = (hex: string): number => {
  const [r, g, b] = parts(hex).map(linear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (one: string, two: string): number => {
  const [a, b] = [luminance(one), luminance(two)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/** How strongly fibres show in the board: fully in brown kraft, faintly in coloured and white board. */
export function fibresIn(hex: string): number {
  const [r, g, b] = parts(hex);
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const brown = r === high && b === low && high - low > 40 && high - low < 170 && (g - low) / Math.max(1, high - low) > 0.3 && (g - low) / Math.max(1, high - low) < 0.75;
  return brown && high > 90 ? 1 : 0.25;
}
