import type { ReactNode } from "react";

/** A whole sentence with one of its figures set large. The words around it stay one text, so every language can put the figure where it belongs. */
export function Figured({ sentence, figure }: { sentence: string; figure: string | number }): ReactNode {
  const size = String(figure).length;
  let at = sentence.indexOf(String(figure));
  // The 1 of "1 box from one sheet of 1000 × 700 mm" is not the one in 1000, wherever a language puts them.
  while (at >= 0 && /\d/.test(sentence.charAt(at - 1) + sentence.charAt(at + size))) at = sentence.indexOf(String(figure), at + 1);
  if (at < 0) return sentence;
  return (
    <>
      {sentence.slice(0, at)}
      <strong>{figure}</strong>
      {sentence.slice(at + size)}
    </>
  );
}
