// What one can choose about a file before it is made.
import type { PaperId } from "@/box/pages";

export type Options = {
  paper: PaperId;
  /** With what is printed on the panels, or the bare lines. */
  print: boolean;
  /** Print the colour of the board too. Off for board that has its colour already. */
  ground: boolean;
  bleed: number;
  /** Hatches on the glue flap. */
  marks: boolean;
  /** A page that shows how to fold the box. */
  guide: boolean;
  /** White behind the picture of the box, or nothing. */
  white: boolean;
};
export const plainOptions: Options = { paper: "a4", print: true, ground: true, bleed: 2, marks: true, guide: true, white: true };

/** Countries that print on Letter paper. Everyone else uses A4. */
const letter = /-(US|CA|MX|PH|CL|CO|VE|CR|GT|PA|DO|PR)\b/i;
export const paperHere = (): PaperId => (typeof navigator !== "undefined" && letter.test(navigator.language) ? "letter" : "a4");
