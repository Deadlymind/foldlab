// An SVG that leaves this page takes its fonts along, or the type would change.
const covers = (range: string, letters: readonly number[]): boolean => {
  if (!range) return true;
  return range.split(",").some((part) => {
    const match = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(part.trim());
    if (!match) return false;
    const from = Number.parseInt(match[1].replaceAll("?", "0"), 16);
    const to = Number.parseInt(match[2] ?? match[1].replaceAll("?", "F"), 16);
    return letters.some((letter) => letter >= from && letter <= to);
  });
};

async function asData(address: string): Promise<string> {
  const response = await fetch(address).catch(() => undefined);
  if (!response?.ok) throw new Error("A font did not load. Check your connection and try again.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let raw = "";
  for (let index = 0; index < bytes.length; index += 8192) raw += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return `data:font/woff2;base64,${btoa(raw)}`;
}

/** The @font-face rules that some words need, with the fonts inside them. */
export async function fontsFor(words: string, family: string): Promise<string> {
  const letters = [...new Set([...words].map((letter) => letter.codePointAt(0) ?? 32))];
  const wanted = family.split(",").map((name) => name.trim().replace(/^["']|["']$/g, ""));
  const rules: Promise<string>[] = [];
  for (const sheet of document.styleSheets) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of list) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const get = (name: string) => rule.style.getPropertyValue(name).trim();
      const name = get("font-family").replace(/^["']|["']$/g, "");
      const source = /url\(["']?([^"')]+)["']?\)/.exec(get("src"))?.[1];
      if (!source || !wanted.includes(name) || !covers(get("unicode-range"), letters)) continue;
      const address = new URL(source, sheet.href ?? location.href).href;
      rules.push(asData(address).then((data) => `@font-face{font-family:"${name}";font-weight:${get("font-weight") || "100 900"};${get("font-stretch") ? `font-stretch:${get("font-stretch")};` : ""}src:url(${data}) format("woff2")}`));
    }
  }
  return (await Promise.all(rules)).join("");
}
