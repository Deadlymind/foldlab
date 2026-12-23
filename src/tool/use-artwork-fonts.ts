import { useEffect, useState } from "react";
import type { Pack } from "./box";

// An SVG loaded as an image cannot use the page's web fonts. Embed only
// scripts that are actually in the artwork, including user-entered labels.
const scripts = [
  { name: "arabic", match: /\p{Script=Arabic}/u },
  { name: "bengali", match: /\p{Script=Bengali}/u },
  { name: "devanagari", match: /\p{Script=Devanagari}/u },
];
const cache = new Map<string, Promise<string>>();

async function loadFont(name: string) {
  const response = await fetch(
    `/locale-fonts/noto-sans-${name}-${name}-wght-normal.woff2`,
  );
  if (!response.ok) return "";
  const bytes = new Uint8Array(await response.arrayBuffer());
  let raw = "";
  for (let i = 0; i < bytes.length; i += 8192)
    raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `@font-face{font-family:Fold-${name};font-weight:100 900;src:url(data:font/woff2;base64,${btoa(raw)}) format("woff2")}`;
}

function fontRule(name: string) {
  const known = cache.get(name);
  if (known) return known;
  const request = loadFont(name).catch(() => "");
  cache.set(name, request);
  return request;
}

export function useArtworkFonts(p: Pack) {
  const text =
    p.title + p.detail + (p.customBack ? p.backTitle + p.backDetail : "");
  const key = scripts
    .filter((s) => s.match.test(text))
    .map((s) => s.name)
    .join(",");
  const [loaded, setLoaded] = useState({ key: "", css: "" });
  useEffect(() => {
    if (!key) return;
    let active = true;
    Promise.all(key.split(",").map(fontRule)).then((rules) => {
      if (active) setLoaded({ key, css: rules.join("") });
    });
    return () => {
      active = false;
    };
  }, [key]);
  if (!key) return "";
  return loaded.key === key ? loaded.css : null;
}
