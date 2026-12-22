// A stand-in for languages with longer words than English, and for one that runs
// from right to left. It shows whether the layout holds before any translation exists.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

/** Every English text in the source. Some of what this finds is no text at all, which does no harm. */
function texts(folder = "src"): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const place = path.join(folder, entry.name);
    if (entry.isDirectory()) return entry.name === "kit" ? [] : texts(place);
    if (!/\.tsx?$/.test(entry.name) || entry.name.endsWith(".test.ts")) return [];
    const code = readFileSync(place, "utf8");
    return [...code.matchAll(/"((?:[^"\\\n]|\\.){3,})"/g), ...code.matchAll(/>([^<>{}]*\p{L}[^<>{}]*)</gu)]
      .map(([, text]) => text.replace(/\\"/g, '"').replace(/\\n|\s+/g, " ").trim())
      .filter((text) => /^[\p{Lu}{\d]|\s/u.test(text) && /\p{Ll}/u.test(text));
  });
}
const longer = (word: string): string => word + word.slice(0, Math.ceil(word.length * 0.4)).toLowerCase();
const letters = "ابتثجحخدذرزسشصضطظعغفقكلمنهويأ";
const arabic = (word: string): string => [...longer(word).toLowerCase()].map((letter) => letters[letter.charCodeAt(0) - 97] ?? letter).join("");
/** Names of formats and what stands in brackets are left as they are. */
const each = (text: string, change: (word: string) => string): string => text.replace(/\{\w+\}|\p{L}{3,}/gu, (word) => (word.startsWith("{") || word === word.toUpperCase() || word === "FoldLab" ? word : change(word)));

export async function inLongWords(page: Page): Promise<void> {
  const known = [...new Set(texts())];
  for (const [language, change] of [["de", longer], ["ar", arabic]] as const) {
    const words = Object.fromEntries(known.map((text) => [text, each(text, change)]));
    await page.route(`**/locales/${language}.json*`, (route) => (route.request().url().includes("/kit/") ? route.fallback() : route.fulfill({ json: words })));
  }
}

/** Words that are broken in the middle, because there is no room for them on a line. */
export async function broken(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>();
    for (const element of document.querySelectorAll<HTMLElement>(":is(main, dialog[open]) :is(h1, h2, h3, a, button, label, legend, dt, strong, summary)")) {
      if (element.closest(".unseen, [inert], [data-kit], [data-user-content], [translate=no]") || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const texts = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let text = texts.nextNode(); text; text = texts.nextNode()) {
        for (const match of (text.nodeValue ?? "").matchAll(/[\p{L}\p{N}]{2,}/gu)) {
          const range = document.createRange();
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const parts = [...range.getClientRects()].filter(({ width }) => width > 0);
          if (parts.some(({ top }) => Math.abs(top - parts[0].top) > parts[0].height / 2)) found.add(`${element.tagName.toLowerCase()} "${match[0]}"`);
        }
      }
    }
    return [...found].slice(0, 14);
  });
}

/** Words that stick out of their own box or are cut off by it, and fields that are too narrow for their number. */
export async function cramped(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>();
    for (const element of document.querySelectorAll<HTMLElement>("main :is(a, button, label, legend, h2, h3, p, li, dt, dd, strong, small, summary, figcaption), .top a, .bottom a, dialog[open] :is(button, label, legend, h2, p)")) {
      const style = getComputedStyle(element);
      if (style.display === "inline" || style.position === "absolute" || !element.clientWidth || /auto|scroll/.test(style.overflowX) || element.closest(".unseen, [inert], [data-kit]") || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      if (element.scrollWidth > element.clientWidth + 2) found.add(`${element.tagName.toLowerCase()}.${element.className} "${(element.textContent ?? "").trim().slice(0, 50)}" needs ${element.scrollWidth}, has ${element.clientWidth}`);
    }
    for (const field of document.querySelectorAll<HTMLInputElement>(":is(main, dialog[open]) input[type=text]")) {
      if (field.checkVisibility({ visibilityProperty: true }) && field.scrollWidth > field.clientWidth + 1) found.add(`the field "${field.getAttribute("aria-label") ?? ""}" cuts "${field.value}"`);
    }
    return [...found].slice(0, 14);
  });
}
