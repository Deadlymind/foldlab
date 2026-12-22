// A box as a file of its own, with everything that is printed on it.
import { type Design, readDesign } from "@/box/design";

export const ending = "foldlab";
const version = 1;

export const boxFile = (design: Design): Blob => new Blob([JSON.stringify({ app: "FoldLab", version, design })], { type: "application/json" });

/** The box in a file, or nothing if there is none in it. */
export function readBoxFile(text: string): Design | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return readDesign(typeof value === "object" && value !== null && "design" in value ? value.design : value);
  } catch {
    return undefined;
  }
}
export const isBoxFile = ({ name, type }: Pick<File, "name" | "type">): boolean => /\.(foldlab|json)$/i.test(name) || type === "application/json";
