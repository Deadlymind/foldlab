import type { Metadata } from "next";

export const site = {
  name: "FoldLab",
  url: "https://foldlab.deadlymind.com",
  source: "https://github.com/Deadlymind/foldlab",
  title: "FoldLab: design a box and print the pattern",
  description: "Draw a box from three measurements, watch it fold in 3D, put your artwork on its panels and print the pattern at actual size. Free, and nothing is uploaded.",
} as const;

/** Title, description, address and card of one page. */
export function metaOf(path: string, title?: string, description: string = site.description): Metadata {
  const full = title ? `${title} | ${site.name}` : site.title;
  const card = { url: "/social/en.png", width: 1200, height: 630, alt: `${site.name}: a flat piece of kraft board next to the box it folds into` };
  return {
    title: full,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", siteName: site.name, url: path, title: full, description, images: [card] },
    twitter: { card: "summary_large_image", title: full, description, images: [card] },
  };
}
