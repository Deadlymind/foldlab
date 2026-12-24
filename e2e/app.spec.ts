// What people do with this app, done by a browser: folding the page, drawing a
// box, putting print on it, and taking the files away.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream } from "pdf-lib";
import { linesOf } from "../src/box/lines";
import { nest } from "../src/box/nest";
import { joinsOf, pagesOf } from "../src/box/pages";
import { boundsOf, contains, type Point } from "../src/box/shapes";
import { fitted, structureOf } from "../src/box/structures";
import { broken, cramped, inLongWords } from "./long-words";
import { png } from "./samples";
import { covered, overflow, settle, shoot, sizes, watch } from "./site";

/** The same box and the same sum as in the app, worked out by the engine alone. */
function carton(size: { w: number; d: number; h: number }, quantity: number) {
  const blank = structureOf("carton").build({ ...size, board: 0.5 });
  return { blank, found: nest(blank, linesOf(blank), { width: 1000, height: 700, margin: 10, gap: 5, quantity }, 350) };
}

/**
 * Opens the home page. On arrival it folds itself into a box once, and lies down again. On a busy machine that can be
 * over before a test looks, so the page itself notes how far it came. With few pictures a second it turns back half way.
 */
async function arrive(page: Page, name?: string): Promise<void> {
  await page.addInitScript(() => {
    const seen = window as unknown as { folded?: number };
    const note = () => {
      seen.folded = Math.max(seen.folded ?? 0, Number(document.querySelector<HTMLInputElement>("input[type=range]")?.value ?? 0));
      requestAnimationFrame(note);
    };
    requestAnimationFrame(note);
  });
  await page.goto("/");
  await expect.poll(() => page.evaluate(() => (window as unknown as { folded?: number }).folded ?? 0), { timeout: 20_000, intervals: [150] }).toBeGreaterThan(20);
  if (name) await shoot(page, name);
  await expect(page.getByRole("slider", { name: "Fold" })).toHaveValue("0", { timeout: 20_000 });
}

test.describe("the page that folds", () => {
  test("folds with the arrow keys from flat to closed", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    const problems = watch(page);
    await arrive(page, "app-home-opening");
    const fold = page.getByRole("slider", { name: "Fold" });
    for (const [presses, name] of [[3, "app-home-1"], [4, "app-home-2"], [4, "app-home-3"], [9, "app-home-4"]] as const) {
      for (let index = 0; index < presses; index += 1) await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(900);
      await shoot(page, name);
    }
    await expect(fold).toHaveValue("100");
    await expect(page.getByRole("link", { name: "Open this box in the editor" }).first()).toBeVisible();
    for (let index = 0; index < 20; index += 1) await page.keyboard.press("ArrowLeft");
    await expect(fold).toHaveValue("0");
    expect(problems).toEqual([]);
  });

  test("folds under a finger while the page is read", async ({ browser }) => {
    const context = await browser.newContext({ viewport: sizes.phone, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await arrive(page);
    // The board that folds never lies over a button, a link or a field.
    expect(await covered(page)).toEqual([]);
    for (const [index, y] of [180, 380, 640].entries()) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(900);
      await shoot(page, `app-home-phone-${index + 1}`);
    }
    // Where nothing can be pointed at, the pattern in the middle folds.
    await page.getByRole("heading", { name: "Choose how it closes" }).evaluate((element) => window.scrollBy({ top: element.getBoundingClientRect().top - 90, behavior: "instant" }));
    await expect(page.getByText("The one in front of you starts to fold")).toBeVisible();
    await page.locator(".kinds ul").evaluate((list) => list.scrollTo({ left: 260, behavior: "instant" }));
    await page.waitForTimeout(1200);
    await shoot(page, "app-home-phone-kinds");
    await context.close();
  });

  test("shows its sections", async ({ page }) => {
    await page.goto("/");
    await settle(page, 1500);
    for (const name of ["Set three measurements", "Choose how it closes", "Print it at home or send it to the cutter"]) {
      const title = page.getByRole("heading", { name });
      await title.scrollIntoViewIfNeeded();
      await title.evaluate((element) => window.scrollBy({ top: element.getBoundingClientRect().top - 60, behavior: "instant" }));
      await page.waitForTimeout(500);
      if (name.startsWith("Choose")) {
        await page.getByRole("link", { name: /Mailer/ }).hover();
        await page.waitForTimeout(900);
      }
      await shoot(page, `app-home-${name.split(" ")[0].toLowerCase()}`);
    }
  });
});

/** Opens the editor and waits until the box stands there. */
async function openEditor(page: Page, address = "/editor/"): Promise<void> {
  await page.goto(address);
  await settle(page, 300);
  await expect(page.locator(".box-pane[data-live], .pane-note")).toHaveCount(1, { timeout: 20_000 });
}
const panel = (page: Page, name: string) => page.locator(".panel-list").getByRole("button", { name: new RegExp(`^${name}`) }).first();
const itemRow = (page: Page, name: string) => page.locator(".item-list").getByRole("button", { name });
const hold = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name });
const printed = (page: Page, words: string) => page.locator(".pattern-pane .print").filter({ hasText: words });

async function saved(page: Page, act: () => Promise<unknown>): Promise<{ name: string; bytes: Buffer }> {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 40_000 }), act()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}
/** Controls that stand partly outside of their part of the workspace, where nobody can see or press them. */
async function cutOff(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>();
    for (const part of document.querySelectorAll(".flat-half, .box-half, .bench-bar, .tabs, .export footer, .export header")) {
      const room = part.getBoundingClientRect();
      if (!room.width) continue;
      const low = Math.min(room.bottom, window.innerHeight);
      for (const control of part.querySelectorAll("button:not(.hold), label, .crease-range, .measure-field, .ruler-grip")) {
        const box = control.getBoundingClientRect();
        if (!box.width || control.closest(".flap") || !control.checkVisibility({ visibilityProperty: true })) continue;
        if (box.left < room.left - 1 || box.right > room.right + 1 || box.top < room.top - 1 || box.bottom > low + 1) found.add(`${part.className}: ${control.getAttribute("aria-label") ?? control.textContent} ${[box.left, box.top, box.right, box.bottom].map(Math.round)} in ${[room.left, room.top, room.right, low].map(Math.round)}`);
      }
    }
    return [...found].slice(0, 12);
  });
}
/** What a screen reader or a keyboard would stumble over. */
async function flaws(page: Page, part: string): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).include(part).analyze();
  return violations.filter(({ impact }) => impact === "serious" || impact === "critical").flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target.join(" ")} ${node.any[0]?.message ?? ""}`));
}

test.describe("the workspace", () => {
  test("writes on a panel, takes it back and does it again", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    const problems = watch(page);
    await openEditor(page);
    await shoot(page, "app-editor");
    await panel(page, "Front").click();
    await page.waitForTimeout(400);
    await shoot(page, "app-editor-panel");
    await itemRow(page, "Spare time").click();
    await page.getByLabel("Words").fill("Slow tea");
    await expect(printed(page, "Slow tea")).toHaveCount(1);
    await page.waitForTimeout(900);
    await shoot(page, "app-editor-text");
    expect(await flaws(page, ".bench")).toEqual([]);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(printed(page, "Slow tea")).toHaveCount(0);
    await expect(printed(page, "Spare time")).toHaveCount(1);
    await page.getByRole("button", { name: "Redo" }).click();
    await expect(printed(page, "Slow tea")).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test("moves, sizes and turns print by hand", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const onFront = hold(page, "Spare time on Front");
    const from = await onFront.boundingBox();
    const side = await page.locator('.panel-holds [data-panel="left"]').boundingBox();
    if (!from || !side) throw new Error("The pattern is not there.");
    const [x, y] = [from.x + from.width / 2, from.y + from.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 20, y - 6, { steps: 4 });
    await page.mouse.move(side.x + side.width / 2 + 20, y - 30, { steps: 4 });
    // The hand may rest on the way: it is still one drag.
    await page.waitForTimeout(1200);
    await page.mouse.move(side.x + side.width / 2 + 2, y - 30, { steps: 4 });
    await page.waitForTimeout(200);
    await shoot(page, "app-editor-carry");
    await page.mouse.up();
    const onSide = hold(page, "Spare time on Left side");
    await expect(onSide).toHaveCount(1);
    await expect(onFront).toHaveCount(0);
    // One drag is one step back.
    await page.keyboard.press("ControlOrMeta+z");
    await expect(onFront).toHaveCount(1);
    const sun = hold(page, "Sun on Front");
    await sun.click();
    const before = await sun.boundingBox();
    const corner = await page.locator('.hold-size[data-corner="se"]').boundingBox();
    if (!before || !corner) throw new Error("The mark has no handles.");
    await page.mouse.move(corner.x + 7, corner.y + 7);
    await page.mouse.down();
    await page.mouse.move(corner.x - 25, corner.y - 25, { steps: 6 });
    await page.mouse.up();
    const after = await sun.boundingBox();
    expect(after?.width).toBeLessThan(before.width - 20);
    const knob = await page.locator(".hold-turn").boundingBox();
    if (!knob || !after) throw new Error("The mark cannot be turned.");
    await page.mouse.move(knob.x + 7, knob.y + 7);
    await page.mouse.down();
    // The knob of a mark near the upper edge hangs below it, clear of the ruler. A quarter turn to the right brings it to the left.
    await page.mouse.move(after.x - 60, after.y + after.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByRole("textbox", { name: "Turn", exact: true })).toHaveValue("90");
  });

  test("draws the box to new measures", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const width = page.getByRole("textbox", { name: "Width in millimetres" });
    await expect(width).toHaveValue("62");
    await width.fill("120");
    await width.press("Enter");
    const wide = structureOf("carton").build({ w: 120, d: 34, h: 88, board: 0.5 }).bounds.w;
    await expect.poll(async () => Number((await page.locator(".pattern-pane .pattern").getAttribute("viewBox"))?.split(" ")[2])).toBeCloseTo(wide, 1);
    // Too much is said at once, and corrected when one leaves the field.
    await width.fill("9000");
    await expect(page.getByText("15 to 600 mm")).toBeVisible();
    await width.press("Enter");
    await expect(width).toHaveValue("600");
    await page.keyboard.press("ControlOrMeta+z");
    const grip = await page.locator('.ruler[data-side="right"] .ruler-grip').boundingBox();
    if (!grip) throw new Error("The height has no handle.");
    await page.mouse.move(grip.x + 7, grip.y + 7);
    await page.mouse.down();
    await page.mouse.move(grip.x + 7, grip.y + 67, { steps: 6 });
    await page.mouse.up();
    expect(Number(await page.getByRole("textbox", { name: "Height in millimetres" }).inputValue())).toBeGreaterThan(95);
    // A number may name its unit, whatever the field shows.
    const depth = page.getByRole("textbox", { name: "Depth in millimetres" });
    await depth.fill("4,5 cm");
    await depth.press("Enter");
    await expect(depth).toHaveValue("45");
    await depth.fill("wide");
    await expect(depth).toHaveAttribute("aria-invalid", "true");
    await depth.press("Enter");
    await expect(depth).toHaveValue("45");
    await page.getByRole("radio", { name: "in", exact: true }).check();
    const inches = page.getByRole("textbox", { name: "Width in inches" });
    await inches.fill("2 1/2");
    await inches.press("Enter");
    await expect(inches).toHaveValue("2.5");
    // The arrows go from mark to mark of the ruler: sixteen steps are one inch, and sixteen back are none.
    for (let index = 0; index < 16; index += 1) await inches.press("ArrowUp");
    await expect(inches).toHaveValue("3.5");
    for (let index = 0; index < 16; index += 1) await inches.press("ArrowDown");
    await expect(inches).toHaveValue("2.5");
    // A hand that only trembles on the handle leaves the size as it is.
    await page.getByRole("radio", { name: "mm", exact: true }).check();
    const height = page.getByRole("textbox", { name: "Height in millimetres" });
    await height.fill("88.4");
    await height.press("Enter");
    const steady = await page.locator('.ruler[data-side="right"] .ruler-grip').boundingBox();
    if (!steady) throw new Error("The height has no handle.");
    await page.mouse.move(steady.x + 7, steady.y + 7);
    await page.mouse.down();
    await page.mouse.move(steady.x + 7, steady.y + 9, { steps: 2 });
    await page.mouse.up();
    await expect(height).toHaveValue("88.4");
  });

  test("says so when a box cannot be built the way it was asked for", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    const problems = watch(page);
    const field = (name: string) => page.getByRole("textbox", { name: `${name} in millimetres` });
    const notice = page.locator(".k-toast").last();
    // The two round ends of this pillow box would meet in the middle of its width.
    await openEditor(page, "/editor/?box=pillow&w=60&d=40&h=100&board=0.5");
    const pillow = fitted("pillow", { w: 60, d: 40, h: 100, board: 0.5 });
    await expect(notice).toContainText(`The box measures ${pillow.w} × 40 × 100 mm now.`);
    await expect(notice).toContainText("The link asks for 60 × 40 × 100 mm, and that cannot be built.");
    await expect(field("Width")).toHaveValue(String(pillow.w));
    await page.waitForTimeout(500);
    await shoot(page, "app-editor-refused");

    // A size that somebody has typed, and a structure that needs more of it.
    await openEditor(page);
    await field("Width").fill("40");
    await field("Width").press("Enter");
    await page.getByRole("button", { name: /^Structure:/ }).click();
    await page.getByRole("dialog", { name: /^Structure:/ }).getByRole("button", { name: /^Mailer/ }).click();
    await expect(notice).toContainText("This structure cannot be built in 40 × 34 × 88 mm.");
    const size = await Promise.all(["Width", "Depth", "Height"].map((name) => field(name).inputValue()));
    expect(Number(size[0])).toBeGreaterThan(40);
    await expect(notice).toContainText(`The box measures ${size.join(" × ")} mm now.`);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(field("Width")).toHaveValue("40");

    // The smallest box. Board that is too thick for it cannot be chosen, and none that can be changes its size.
    await openEditor(page, "/editor/?box=carton&w=15&d=15&h=15");
    await tab(page, "Board").click();
    const corrugated = page.getByRole("button", { name: /^Corrugated/ });
    await expect(corrugated).toBeDisabled();
    await expect(corrugated).toContainText("Too thick for this size");
    await expect(page.getByText(/^A box of this size takes board of up to [\d.]+ mm\.$/)).toBeVisible();
    await page.locator(".boards button:enabled").last().click();
    const thickness = page.getByRole("textbox", { name: "Thickness" });
    await thickness.fill("5");
    await thickness.press("Enter");
    await page.waitForTimeout(700);
    await shoot(page, "app-editor-smallest");
    for (const name of ["Width", "Depth", "Height"]) await expect(field(name)).toHaveValue("15");
    expect(await flaws(page, ".inspector")).toEqual([]);
    expect(problems).toEqual([]);
  });

  test("changes the box into every other structure", async ({ page }) => {
    test.slow();
    await page.setViewportSize(sizes.desktop);
    const problems = watch(page);
    await openEditor(page);
    for (const [index, name] of ["Mailer", "Tray with lid", "Pillow box", "Gable box", "Open box", "Sleeve"].entries()) {
      await page.getByRole("button", { name: /^Structure:/ }).click();
      const choice = page.getByRole("dialog", { name: /^Structure:/ });
      if (!index) {
        await page.waitForTimeout(300);
        await shoot(page, "app-editor-structures");
      }
      await choice.getByRole("button", { name: new RegExp(`^${name}`) }).click();
      await expect(page.getByRole("button", { name: `Structure: ${name}` })).toBeVisible();
      await page.waitForTimeout(1100);
      await shoot(page, `app-editor-${name.split(" ")[0].toLowerCase()}`);
      const fold = page.getByRole("slider", { name: "Fold" });
      await fold.focus();
      await page.keyboard.press("End");
      await expect(fold).toHaveValue("100");
    }
    expect(problems).toEqual([]);
  });

  test("lights up the same panel on both sides and in the list", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await page.locator('.panel-holds [data-panel="back"]').hover({ position: { x: 20, y: 20 } });
    await expect(page.locator(".mark-over")).toHaveCount(1);
    const stage = await page.locator(".box-stage").boundingBox();
    if (!stage) throw new Error("There is no box.");
    await page.mouse.click(stage.x + stage.width / 2, stage.y + stage.height / 2);
    await expect(page.locator(".mark-chosen")).toHaveCount(1);
    await expect(page.locator(".settings h2")).not.toHaveText("What goes where");
    await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
    await page.mouse.down();
    await page.mouse.move(stage.x + stage.width / 2 + 160, stage.y + stage.height / 2 + 30, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    await shoot(page, "app-editor-turned");
  });

  test("gives either half more room when the crease is pulled", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const crease = page.getByRole("separator", { name: "Room for the pattern" });
    const width = async () => Math.round((await page.locator(".flat-half").boundingBox())?.width ?? 0);
    const before = await width();
    const line = await crease.boundingBox();
    if (!line) throw new Error("There is no crease.");
    await page.mouse.move(line.x + line.width / 2, line.y + 300);
    await page.mouse.down();
    await page.mouse.move(20, line.y + 300, { steps: 6 });
    await page.mouse.up();
    expect(await width()).toBeLessThan(before * 0.6);
    await page.waitForTimeout(700);
    await shoot(page, "app-editor-narrow-pattern");
    expect([...(await cutOff(page)), ...(await cramped(page))]).toEqual([]);
    await crease.focus();
    for (let index = 0; index < 26; index += 1) await page.keyboard.press("ArrowRight");
    expect(await width()).toBeGreaterThan(before * 1.3);
    await page.waitForTimeout(700);
    await shoot(page, "app-editor-narrow-box");
    expect([...(await cutOff(page)), ...(await cramped(page))]).toEqual([]);
    await crease.dblclick();
    expect(await width()).toBe(before);
  });

  test("colours the box and chooses its board", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await tab(page, "Colour").click();
    await page.getByRole("button", { name: "Moss" }).click();
    await expect(page.locator(".pattern-pane .pattern-stock")).toHaveAttribute("fill", "#173e33");
    await page.waitForTimeout(900);
    await shoot(page, "app-editor-colour");
    expect(await flaws(page, ".inspector")).toEqual([]);
    const board = page.getByRole("textbox", { name: "Board as a number, such as #cfa173", exact: true });
    await board.fill("ff");
    await expect(board).toHaveAttribute("aria-invalid", "true");
    await board.fill("#ffcc00");
    await expect(page.locator(".pattern-pane .pattern-stock")).toHaveAttribute("fill", "#ffcc00");
    await tab(page, "Board").click();
    await page.getByRole("button", { name: /^Corrugated/ }).click();
    await expect(page.getByRole("textbox", { name: "Thickness" })).toHaveValue("3");
    // Two walls of 3 mm, two walls and a tab with 0.5 mm of air, and two covers at both ends.
    await expect(page.getByText("56 × 24.5 × 76 mm")).toBeVisible();
    await page.waitForTimeout(900);
    await shoot(page, "app-editor-board");
    expect(await flaws(page, ".inspector")).toEqual([]);
    // Over a tray of 200 × 150 × 50 mm in 2 mm board the lid stands out by its walls and the air, and by its top.
    await openEditor(page, "/editor/?box=tray&w=200&d=150&h=50&board=2");
    await tab(page, "Board").click();
    await expect(page.locator(".facts > div").filter({ hasText: "Outside, with the lid on" })).toContainText("205.4 × 159.4 × 52 mm");
  });

  test("works out sheets, waste and the way of the knife", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await tab(page, "Sheet").click();
    const amount = page.getByRole("textbox", { name: "Boxes to make" });
    await amount.fill("1,000");
    const { blank, found } = carton({ w: 62, d: 34, h: 88 }, 1000);
    await expect(page.locator(".first-fact strong")).toHaveText(String(found.sheets));
    await expect(page.locator(".sheet-picture use")).toHaveCount(found.each);
    await page.waitForTimeout(400);
    await shoot(page, "app-editor-sheet");
    expect(await flaws(page, ".bench")).toEqual([]);
    const { name, bytes } = await saved(page, () => page.getByRole("button", { name: "Download this sheet as DXF" }).click());
    expect(name).toBe("Spare time, full sheet.dxf");
    const lines = bytes.toString().split("\r\n");
    // Every box has one glue flap, and each of them is one line on its layer.
    expect(lines.filter((line, index) => line === "POLYLINE" && lines[index + 2] === "GLUE")).toHaveLength(found.each);
    expect(blank.panels.filter(({ kind }) => kind === "glue")).toHaveLength(1);
    await page.locator("#sheet-size").selectOption("A4");
    await tab(page, "Print").click();
    await page.getByRole("textbox", { name: "Width in millimetres" }).fill("300");
    await tab(page, "Sheet").click();
    await expect(page.getByText(/This box does not fit on the sheet/)).toBeVisible();
    await page.waitForTimeout(300);
    await shoot(page, "app-editor-sheet-small");
    await page.getByRole("button", { name: /^Use / }).click();
    await expect(page.getByText(/This box does not fit on the sheet/)).toBeHidden();
  });

  test("goes without a mouse", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const line = hold(page, "About 30 minutes on Front");
    await line.focus();
    await page.keyboard.press("Enter");
    await expect(line).toHaveAttribute("aria-pressed", "true");
    const before = await line.boundingBox();
    for (let index = 0; index < 3; index += 1) await page.keyboard.press("Shift+ArrowUp");
    const after = await line.boundingBox();
    expect(after?.y).toBeLessThan((before?.y ?? 0) - 10);
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Words")).toBeFocused();
    await page.keyboard.type("Half an hour");
    await expect(printed(page, "Half an hour")).toHaveCount(1);
    await hold(page, "Half an hour on Front").focus();
    await page.keyboard.press("Delete");
    await expect(printed(page, "Half an hour")).toHaveCount(0);
    await page.keyboard.press("ControlOrMeta+z");
    await expect(printed(page, "Half an hour")).toHaveCount(1);
    await page.locator(".box-stage").focus();
    for (let index = 0; index < 4; index += 1) await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Space");
    await expect.poll(async () => Number(await page.getByRole("slider", { name: "Fold" }).inputValue()), { timeout: 15_000 }).toBe(100);
    await page.waitForTimeout(400);
    await shoot(page, "app-editor-keys");
  });

  test("takes clumsy hands, and every step back", async ({ page }) => {
    // 180 steps there, back and there again: 84 seconds on a quick machine, more than 270 on the slowest one so far.
    test.setTimeout(480_000);
    await page.setViewportSize(sizes.desktop);
    const problems = watch(page);
    await openEditor(page);
    // What is drawn, however it was written down: the server and the browser put attributes in a different order.
    const drawing = () =>
      page.locator(".pattern-pane .pattern").evaluate((pattern) =>
        [...pattern.querySelectorAll<SVGElement>("*")]
          .map((one) => {
            const attributes = [...one.attributes].filter(({ name }) => name !== "style").map(({ name, value }) => `${name}=${value}`);
            return [one.localName, one.style.cssText, ...attributes.sort(), one.children.length ? "" : one.textContent].join(" ");
          })
          .join("\n"),
      );
    const [undo, redo] = [page.getByRole("button", { name: "Undo" }), page.getByRole("button", { name: "Redo" })];
    // The same clumsy hands every time.
    let seed = 20;
    const one = <T>(list: readonly T[]): T => {
      seed = (seed * 48_271) % 2_147_483_647;
      return list[seed % list.length];
    };
    const numbers = ["", "0", "-5", "1e9", "wide", "99999", "62,5", "2 1/2 in", " ", "1.2.3", "٤٤", "88"];
    const words = ["", "Donaudampfschifffahrtsgesellschaft", "one\ntwo\n\n\nthree\n", "\u{1f4e6} شاي 茶", "   ", "W".repeat(260), "<b>&amp;</b>"];
    for (let round = 0; round < 3; round += 1) {
      const before = await drawing();
      let done = 0;
      for (let step = 0; step < 60; step += 1) {
        const kind = await page.evaluate((pick) => {
          document.querySelector("[data-clumsy]")?.removeAttribute("data-clumsy");
          const all = [...document.querySelectorAll<HTMLElement>(".bench :is(button, input, select, textarea)")].filter((element) => {
            const name = `${element.getAttribute("aria-label") ?? ""} ${element.textContent}`;
            return !element.matches(":disabled, [type=file]") && element.checkVisibility({ visibilityProperty: true }) && !/Download|Send to|File|files|Picture|Undo|Redo/.test(name);
          });
          const found = all[pick % all.length];
          found.setAttribute("data-clumsy", "");
          return found instanceof HTMLInputElement ? found.type : found.localName;
        }, one([...Array(997).keys()]));
        const target = page.locator("[data-clumsy]");
        const act = async () => {
          if (kind === "textarea") return target.fill(one(words), { timeout: 1500 });
          if (kind === "select") return target.selectOption({ index: one([1, 2, 3]) }, { timeout: 1500 });
          if (kind === "color") return target.fill(one(["#12ab9f", "#ffffff", "#000000"]), { timeout: 1500 });
          if (kind === "text") {
            await target.fill(one(numbers), { timeout: 1500 });
            return page.keyboard.press(one(["Enter", "Tab", "Escape", "ArrowUp"]));
          }
          if (kind === "range") {
            await target.focus({ timeout: 1500 });
            return page.keyboard.press(one(["End", "Home", "PageUp", "ArrowRight", "ArrowLeft"]));
          }
          return target.click({ timeout: 1500, force: true });
        };
        // What has gone away or lies under something else is missed, as it is by a hand.
        done += await act().then(() => 1, () => 0);
        if (step % 9 === 8) await page.keyboard.press(one(["ControlOrMeta+z", "ControlOrMeta+Shift+z", "Escape", "Delete"]));
      }
      expect(done).toBeGreaterThan(40);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      if (!round) await shoot(page, "app-editor-clumsy");
      if (await page.locator(".flat-half .sheet-pane").count()) await tab(page, "Print").click();
      const after = await drawing();
      for (let count = 0; count < 90 && (await undo.isEnabled()); count += 1) await undo.click();
      await expect(undo).toBeDisabled();
      expect(await drawing()).toBe(before);
      for (let count = 0; count < 90 && (await redo.isEnabled()); count += 1) await redo.click();
      expect(await drawing()).toBe(after);
      for (let count = 0; count < 90 && (await undo.isEnabled()); count += 1) await undo.click();
    }
    expect(problems).toEqual([]);
  });

  test("shows box and page without help from the graphics card", async ({ page }) => {
    await page.addInitScript(() => {
      const plain = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
        return kind === "webgl2" ? null : Reflect.apply(plain, this, [kind, ...rest]);
      } as typeof plain;
    });
    await page.setViewportSize(sizes.desktop);
    const problems = watch(page);
    await openEditor(page);
    await expect(page.getByText(/This browser cannot show the print on the folded box/)).toBeVisible();
    await shoot(page, "app-editor-plain");
    await page.goto("/");
    await settle(page, 1500);
    for (let index = 0; index < 11; index += 1) await page.keyboard.press("ArrowRight");
    await expect(page.locator(".spare-box")).toHaveCount(1);
    await page.waitForTimeout(700);
    await shoot(page, "app-home-plain");
    expect(problems).toEqual([]);
  });
});

test.describe("files", () => {
  test("come out as PDF, SVG, DXF and PNG", async ({ page }) => {
    test.slow();
    await page.setViewportSize(sizes.desktop);
    const problems = watch(page);
    await openEditor(page);
    const { blank } = carton({ w: 62, d: 34, h: 88 }, 1);
    const pdf = await saved(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    expect(pdf.name).toBe("Spare time.pdf");
    const file = await PDFDocument.load(pdf.bytes);
    // The pattern on Letter paper, and one page that shows how to fold it.
    expect(file.getPageCount()).toBe(pagesOf(blank, "letter", 2).pages.length + 1);
    for (const sheet of file.getPages()) expect([sheet.getWidth(), sheet.getHeight()].map(Math.round).sort((a, b) => a - b)).toEqual([612, 792]);
    expect(file.getTitle()).toBe("Spare time");

    await page.getByRole("button", { name: "Other files and options" }).click();
    const dialog = page.getByRole("dialog", { name: "Take it with you" });
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(400);
    await shoot(page, "app-export-pdf");
    expect(await flaws(page, ".export")).toEqual([]);
    const kind = (name: string) => dialog.getByRole("radio", { name: new RegExp(`^${name}`) });

    await kind("SVG").check();
    const svg = await saved(page, () => dialog.getByRole("button", { name: "Download SVG" }).click());
    const drawing = svg.bytes.toString();
    expect(svg.name).toBe("Spare time.svg");
    expect(drawing).toContain(`width="${Math.round((blank.bounds.w + 6) * 1000) / 1000}mm"`);
    for (const words of ["Spare time", "Contents: nothing", 'id="cut"', 'id="crease"']) expect(drawing).toContain(words);
    expect(await page.evaluate((text) => new DOMParser().parseFromString(text, "image/svg+xml").querySelector("parsererror") === null, drawing)).toBe(true);

    await kind("DXF For").check();
    const dxf = (await saved(page, () => dialog.getByRole("button", { name: "Download DXF" }).click())).bytes.toString().split("\r\n");
    expect(dxf.at(-2)).toBe("EOF");
    const right = dxf.indexOf("$EXTMAX");
    expect(Number(dxf[right + 2])).toBeCloseTo(blank.bounds.w, 3);
    for (const layer of ["CUT", "CREASE", "GLUE"]) expect(dxf).toContain(layer);

    await kind("PNG").check();
    await expect(dialog.getByRole("img", { name: "The folded box as it will be saved" })).toBeVisible({ timeout: 20_000 });
    await shoot(page, "app-export-png");
    const picture = await saved(page, () => dialog.getByRole("button", { name: "Download PNG" }).click());
    // The notice comes to the window in front, and leaves its buttons free.
    const notice = dialog.locator(".k-toast").last();
    await expect(notice).toContainText("Saved Spare time.png");
    await page.waitForTimeout(400);
    await shoot(page, "app-export-saved");
    const [message, foot] = [await notice.boundingBox(), await dialog.locator("footer").boundingBox()];
    expect((message?.y ?? 0) + (message?.height ?? 0)).toBeLessThanOrEqual(foot?.y ?? 0);
    await notice.getByRole("button", { name: "Close" }).click();
    await expect(notice).toHaveCount(0);
    expect(picture.bytes.subarray(1, 4).toString()).toBe("PNG");
    expect([picture.bytes.readUInt32BE(16), picture.bytes.readUInt32BE(20)]).toEqual([2000, 2000]);
    expect(picture.bytes.length).toBeGreaterThan(60_000);
    expect(problems).toEqual([]);
  });

  test("print past the cut, and nowhere else", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    // A red picture, larger than the lid it lies on.
    await panel(page, "Lid").click();
    await page.locator('input[type="file"]').setInputFiles(png(60, 60, () => [255, 0, 0, 255]));
    await expect(hold(page, "picture on Lid")).toHaveCount(1);
    const wide = page.getByRole("textbox", { name: "Width", exact: true });
    await wide.fill("150");
    await wide.press("Enter");
    await page.waitForTimeout(700);
    await shoot(page, "app-editor-bleed");
    const { blank } = carton({ w: 62, d: 34, h: 88 }, 1);
    const lid = boundsOf(blank.panels.find(({ id }) => id === "lid")?.outline ?? []);
    const level = lid.y + lid.h * 0.4;
    /** On the lid, one millimetre past its two cuts, and then on its neighbours: the back below the crease, and the small flap beside it. */
    const spots: Record<string, Point> = { lid: [lid.x + 1, level], left: [lid.x - 1, level], right: [lid.x + lid.w + 1, level], back: [lid.x + lid.w / 2, lid.y + lid.h + 1], flap: [lid.x - 3, level] };
    const under = (spot: Point) => blank.panels.find(({ outline }) => contains(outline, spot))?.id;
    expect(Object.values(spots).map(under)).toEqual(["lid", undefined, undefined, "back", "top-right"]);
    const inks = async (inkAt: (spot: Point) => Promise<number[]> | number[]) => {
      const found: string[] = [];
      for (const spot of Object.values(spots)) {
        const [red, green, blue] = await inkAt(spot);
        found.push(red > 250 && green < 5 && blue < 5 ? "red" : red > green + 20 && green > blue + 20 ? "brown" : `${red} ${green} ${blue}`);
      }
      return found;
    };
    const wanted = ["red", "red", "red", "brown", "brown"];

    await page.getByRole("button", { name: "Other files and options" }).click();
    const dialog = page.getByRole("dialog", { name: "Take it with you" });
    await dialog.getByRole("radio", { name: /^SVG/ }).check();
    const svg = await saved(page, () => dialog.getByRole("button", { name: "Download SVG" }).click());
    // The browser draws the file itself, ten pixels to the millimetre.
    const inSvg = ([x, y]: Point) =>
      page.evaluate(
        async ([text, across, down]) => {
          const image = new Image();
          image.src = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
          await image.decode();
          const [left, top, width, height] = new DOMParser().parseFromString(text, "image/svg+xml").documentElement.getAttribute("viewBox")?.split(" ").map(Number) ?? [];
          const canvas = document.createElement("canvas");
          [canvas.width, canvas.height] = [Math.round(width * 10), Math.round(height * 10)];
          const context = canvas.getContext("2d");
          context?.drawImage(image, 0, 0, canvas.width, canvas.height);
          return [...(context?.getImageData(Math.round((across - left) * 10), Math.round((down - top) * 10), 1, 1).data ?? [])];
        },
        [svg.bytes.toString(), x, y] as const,
      );
    expect(await inks(inSvg)).toEqual(wanted);

    await dialog.getByRole("radio", { name: /^PDF/ }).check();
    const pdf = await PDFDocument.load((await saved(page, () => dialog.getByRole("button", { name: "Download PDF" }).click())).bytes);
    const { pages } = pagesOf(blank, "letter", 2);
    // The print is the largest picture on a page, with 300 dots per inch.
    const inPdf = ([x, y]: Point) => {
      const index = pages.findIndex(({ part }) => x > part.x && x < part.x + part.w && y > part.y && y < part.y + part.h);
      const pictures = (pdf.getPage(index).node.Resources()?.lookup(PDFName.of("XObject"), PDFDict).values() ?? []).map((one) => {
        const stream = pdf.context.lookup(one, PDFStream);
        const [width, height] = ["Width", "Height"].map((name) => stream.dict.lookup(PDFName.of(name), PDFNumber).asNumber());
        return { width, height, stream };
      });
      const [{ width, stream }] = pictures.sort((a, b) => b.width * b.height - a.width * a.height);
      const [across, down] = [x - pages[index].part.x, y - pages[index].part.y].map((long) => Math.floor((long * 300) / 25.4));
      const place = 3 * (down * width + across);
      return [...inflateSync(stream.getContents()).subarray(place, place + 3)];
    };
    expect(await inks(inPdf)).toEqual(wanted);
  });

  test("show how the pages of a large box go together", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page, "/editor/?box=mailer&w=210&d=140&h=50&board=1.5");
    await page.getByRole("button", { name: "Other files and options" }).click();
    const dialog = page.getByRole("dialog", { name: "Take it with you" });
    const all = pagesOf(structureOf("mailer").build({ w: 210, d: 140, h: 50, board: 1.5 }), "letter", 2);
    expect(all.pages.length).toBeGreaterThan(2);
    const picture = dialog.getByRole("img", { name: "The pattern on its pages" });
    await expect(picture.locator(".page-paper")).toHaveCount(all.pages.length);
    // Every page has the lines and marks that the file will have.
    const marks = await picture.locator(".page-mark").evaluateAll((list) => list.map((one) => (one.getAttribute("d")?.match(/M/g) ?? []).length));
    expect(marks).toEqual(all.pages.map((one) => joinsOf(all, one).marks.length));
    await page.waitForTimeout(400);
    await shoot(page, "app-export-pages");
    const pdf = await PDFDocument.load((await saved(page, () => dialog.getByRole("button", { name: "Download PDF" }).click())).bytes);
    expect(pdf.getPageCount()).toBe(all.pages.length + 1);
  });

  test("go out as a FoldLab file and come back whole", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await panel(page, "Front").click();
    await itemRow(page, "Spare time").click();
    await page.getByLabel("Words").fill("Night shift");
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.waitForTimeout(250);
    await shoot(page, "app-editor-file");
    const kept = await saved(page, () => page.getByRole("button", { name: /^Save as a FoldLab file/ }).click());
    expect(kept.name).toBe("Night shift.foldlab");
    expect(JSON.parse(kept.bytes.toString())).toMatchObject({ app: "FoldLab", version: 1, design: { structure: "carton", w: 62 } });

    // Another box takes its place; the one before is on the shelf.
    await page.getByRole("button", { name: "File", exact: true }).click();
    await page.getByRole("button", { name: /^New box/ }).click();
    await expect(printed(page, "Night shift")).toHaveCount(0);
    await page.getByRole("button", { name: "File", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Earlier boxes" })).toBeVisible();
    await page.waitForTimeout(250);
    await shoot(page, "app-editor-earlier");
    await page.getByRole("button", { name: /^Night shift/ }).click();
    await expect(printed(page, "Night shift")).toHaveCount(1);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(printed(page, "Night shift")).toHaveCount(0);
    await page.locator('input[type="file"]').setInputFiles({ name: kept.name, mimeType: "", buffer: kept.bytes });
    await expect(printed(page, "Night shift")).toHaveCount(1);
  });

  test("bring a picture onto the box, and say so when they cannot", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    const input = page.locator('input[type="file"]');
    await panel(page, "Back").click();
    await input.setInputFiles(png(160, 100));
    await expect(hold(page, "picture on Back")).toHaveCount(1);
    await expect(page.getByText(/dots per inch and will look soft/).first()).toBeVisible();
    await page.waitForTimeout(900);
    await shoot(page, "app-editor-picture");
    await input.setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a picture") });
    await expect(page.getByText(/broken.png could not be read/)).toBeVisible();
    // Notices leave the control for folding free, once they have risen to their place.
    await page.waitForTimeout(400);
    const [notice, control] = [await page.locator(".k-toast").last().boundingBox(), await page.locator(".box-fold").boundingBox()];
    expect((notice?.y ?? 0) + (notice?.height ?? 0)).toBeLessThanOrEqual(control?.y ?? 0);
    await input.setInputFiles({ name: "order.json", mimeType: "application/json", buffer: Buffer.from('{"id": 7}') });
    await expect(page.getByText("There is no box in order.json.")).toBeVisible();
    await shoot(page, "app-editor-errors");
    await input.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("Milk, eggs") });
    await expect(page.getByText("notes.txt is not a file this app can open.")).toBeVisible();
    await expect(hold(page, "picture on Back")).toHaveCount(1);
  });
});

test.describe("what stays", () => {
  test("the box is still there after a reload", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await openEditor(page);
    await page.getByRole("textbox", { name: "Depth in millimetres" }).fill("51");
    await panel(page, "Front").click();
    await itemRow(page, "Spare time").click();
    await page.getByLabel("Words").fill("Low tide");
    // At once, before anything had the time to be stored, and again as soon as it is back.
    await page.reload();
    await expect(printed(page, "Low tide")).toHaveCount(1);
    await page.reload();
    await expect(printed(page, "Low tide")).toHaveCount(1);
    await expect(page.getByRole("textbox", { name: "Depth in millimetres" })).toHaveValue("51");
    // The same when another page of the site is opened, and when there is time to store it.
    await page.getByRole("textbox", { name: "Depth in millimetres" }).fill("48");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "How it works" }).click();
    await page.waitForURL("**/guide/**");
    await openEditor(page);
    await expect(page.getByRole("textbox", { name: "Depth in millimetres" })).toHaveValue("48");
    await page.waitForTimeout(1500);
    await openEditor(page);
    await expect(page.getByRole("textbox", { name: "Depth in millimetres" })).toHaveValue("48");

    // A link to another box opens that one and leaves the stored one alone.
    await openEditor(page, "/editor/?box=mailer&w=210&d=140&h=50");
    await expect(page.getByRole("button", { name: "Structure: Mailer" })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Width in millimetres" })).toHaveValue("210");
    expect(new URL(page.url()).search).toBe("");
    await page.getByRole("button", { name: "Go back to it" }).click();
    await expect(printed(page, "Low tide")).toHaveCount(1);

    await page.goto("/privacy/");
    await expect(page.getByText(/^Low tide, /)).toBeVisible();
    await page.getByRole("button", { name: "Clear saved work" }).click();
    await expect(page.getByText("Nothing is saved, so there is nothing to clear.")).toBeVisible();
    await openEditor(page);
    await expect(printed(page, "Low tide")).toHaveCount(0);
  });

  test("two tabs with different boxes both keep theirs", async ({ page, context }) => {
    await page.setViewportSize(sizes.desktop);
    const depth = (one: Page) => one.getByRole("textbox", { name: "Depth in millimetres" });
    const type = async (one: Page, size: string) => {
      await one.waitForTimeout(1200);
      await depth(one).fill(size);
      await depth(one).press("Enter");
      await one.waitForTimeout(1500);
    };
    await openEditor(page);
    await type(page, "51");
    const second = await context.newPage();
    await second.setViewportSize(sizes.desktop);
    await openEditor(second);
    await expect(depth(second)).toHaveValue("51");
    await type(second, "44");
    await second.close();
    await type(page, "57");
    await openEditor(page);
    await expect(depth(page)).toHaveValue("57");
    await page.getByRole("button", { name: "Show the other one" }).click();
    await expect(depth(page)).toHaveValue("44");
    await shoot(page, "app-editor-other-tab");
    // Undo knows the way back as well.
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(depth(page)).toHaveValue("57");
    await page.getByRole("button", { name: "Redo" }).click();
    await page.getByRole("button", { name: "Switch back" }).click();
    await expect(depth(page)).toHaveValue("57");
    await page.goto("/privacy/");
    await expect(page.getByText("The box from another tab")).toBeVisible();
    await page.getByRole("button", { name: "Clear saved work" }).click();
    await expect(page.getByText("Nothing is saved, so there is nothing to clear.")).toBeVisible();
    await expect(page.getByText("The box from another tab")).toHaveCount(0);
  });

  test("the page that folds opens as a box in the editor", async ({ page }) => {
    await page.setViewportSize(sizes.desktop);
    await arrive(page);
    await page.getByRole("slider", { name: "Fold" }).focus();
    await page.keyboard.press("End");
    await page.getByRole("link", { name: "Open this box in the editor" }).first().click();
    await page.waitForURL("**/editor/**");
    await expect(page.locator(".box-pane[data-live]")).toHaveCount(1, { timeout: 20_000 });
    await expect(printed(page, "FoldLab").first()).toBeVisible();
    await page.waitForTimeout(800);
    await shoot(page, "app-editor-page");
  });
});

test.describe("in one hand", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });
  test("measures, folds, writes and saves", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/editor/");
    await settle(page, 1200);
    await shoot(page, "app-phone-pattern");
    // The pages hang from the header in large letters, and below them the change to the other design.
    await page.getByRole("button", { name: "Menu", exact: true }).tap();
    const rows = page.getByRole("navigation", { name: "Pages" }).getByRole("link");
    await expect(rows).toHaveText(["Editor", "How it works", "FAQ", "Privacy", "Classic design"]);
    expect(await rows.evaluateAll((all) => all.slice(0, 4).map((row) => Number.parseFloat(getComputedStyle(row).fontSize)))).toEqual([24, 24, 24, 24]);
    await page.waitForTimeout(300);
    await shoot(page, "app-phone-menu");
    await page.keyboard.press("Escape");
    await expect(rows).toHaveCount(0);
    await page.getByRole("textbox", { name: "Width", exact: true }).fill("80");
    await page.getByRole("button", { name: "Box", exact: true }).tap();
    await expect(page.locator(".box-pane[data-live]")).toHaveCount(1, { timeout: 20_000 });
    await page.getByRole("slider", { name: "Fold" }).focus();
    await page.keyboard.press("End");
    await page.waitForTimeout(900);
    await shoot(page, "app-phone-box");
    await page.getByRole("button", { name: "Pattern", exact: true }).tap();
    await hold(page, "Spare time on Front").tap();
    await page.getByLabel("Words").fill("In one hand");
    await expect(printed(page, "In one hand")).toHaveCount(1);
    await page.waitForTimeout(400);
    await shoot(page, "app-phone-text");
    expect(await flaws(page, ".bench")).toEqual([]);
    await page.getByRole("button", { name: "Close the settings" }).tap();
    await tab(page, "Colour").tap();
    await page.waitForTimeout(300);
    await shoot(page, "app-phone-colour");
    await tab(page, "Sheet").tap();
    await page.waitForTimeout(500);
    await shoot(page, "app-phone-sheet");
    await tab(page, "Sheet").tap();
    await page.getByRole("button", { name: /^Structure:/ }).tap();
    await page.waitForTimeout(300);
    await shoot(page, "app-phone-structures");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Other files and options" }).tap();
    await page.waitForTimeout(500);
    await shoot(page, "app-phone-export");
    expect(await flaws(page, ".export")).toEqual([]);
    const pdf = await saved(page, () => page.getByRole("dialog", { name: "Take it with you" }).getByRole("button", { name: "Download PDF" }).tap());
    expect(pdf.bytes.subarray(0, 5).toString()).toBe("%PDF-");
    await expect(page.locator(".export .k-toast")).toContainText("Saved In one hand.pdf");
    await page.waitForTimeout(400);
    await shoot(page, "app-phone-export-saved");
    const [message, foot] = [await page.locator(".export .k-toast").boundingBox(), await page.locator(".export footer").boundingBox()];
    expect((message?.y ?? 0) + (message?.height ?? 0)).toBeLessThanOrEqual(foot?.y ?? 0);
    expect(problems).toEqual([]);
  });
});

test("works on a phone that is held sideways", async ({ browser }) => {
  test.slow();
  for (const [width, height] of [[844, 390], [667, 375]] as const) {
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
    const page = await context.newPage();
    const problems = watch(page);
    const name = `app-sideways-${width}`;
    await openEditor(page);
    await page.waitForTimeout(500);
    await shoot(page, name);
    expect([...(await cutOff(page)), ...(await cramped(page)), ...(await overflow(page))]).toEqual([]);
    await hold(page, "Spare time on Front").tap();
    await page.getByLabel("Words").fill("Sideways");
    await expect(printed(page, "Sideways")).toHaveCount(1);
    await page.waitForTimeout(400);
    expect([...(await cramped(page)), ...(await broken(page))]).toEqual([]);
    await shoot(page, `${name}-text`);
    expect(await cutOff(page)).toEqual([]);
    await page.getByRole("button", { name: "Close the settings" }).tap();
    await tab(page, "Sheet").tap();
    await page.waitForTimeout(500);
    await shoot(page, `${name}-sheet`);
    await page.getByRole("button", { name: "Other files and options" }).tap();
    await page.waitForTimeout(500);
    await shoot(page, `${name}-export`);
    expect([...(await cutOff(page)), ...(await cramped(page))]).toEqual([]);
    expect(problems).toEqual([]);
    await context.close();
  }
});

test("holds in windows of other sizes", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [[360, 740], [768, 1024], [844, 390], [1024, 768], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settle(page, 900);
    await shoot(page, `app-size-${width}-home`);
    const flawless = async () => expect([...(await overflow(page)), ...(await cramped(page)), ...(await broken(page))], `at ${width} px`).toEqual([]);
    await flawless();
    await openEditor(page);
    await page.waitForTimeout(500);
    await shoot(page, `app-size-${width}-editor`);
    await flawless();
    // Inches with three decimals are the longest numbers.
    await page.getByRole("radio", { name: "in", exact: true }).check();
    await hold(page, "Spare time on Front").click();
    await page.waitForTimeout(400);
    await shoot(page, `app-size-${width}-item`);
    await flawless();
    await tab(page, "Sheet").click();
    await page.waitForTimeout(400);
    await flawless();
  }
});

for (const size of ["desktop", "phone"] as const) {
  test(`has room for words that are much longer on a ${size}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await inLongWords(page);
    const tight: string[] = [];
    const look = async (name: string) => {
      await page.waitForTimeout(350);
      await shoot(page, `app-long-${name}`);
      for (const one of [...(await overflow(page)), ...(await cramped(page))]) tight.push(`${name}: ${one}`);
    };
    await page.setViewportSize(sizes[size]);
    for (const language of ["de", "ar"]) {
      const go = async (address: string) => {
        await page.goto(`${address}?lang=${language}`);
        await page.waitForFunction((wanted) => document.documentElement.lang === wanted, language);
        await settle(page, 700);
      };
      await go("/");
      await look(`${size}-${language}-home`);
      await page.locator(".measure").evaluate((element) => element.scrollIntoView({ block: "start", behavior: "instant" }));
      await look(`${size}-${language}-measure`);
      await go("/editor/");
      await look(`${size}-${language}-editor`);
      for (const [index, tabName] of ["print", "colour", "board", "sheet"].entries()) {
        await page.getByRole("tab").nth(index).click();
        await look(`${size}-${language}-${tabName}`);
      }
      await page.locator(".export-more").click();
      await look(`${size}-${language}-export`);
      for (const route of ["guide", "faq", "privacy"]) {
        await go(`/${route}/`);
        await look(`${size}-${language}-${route}`);
      }
    }
    expect(tight).toEqual([]);
  });
}

test("reads from right to left and in long words", async ({ page }) => {
  test.slow();
  await page.setViewportSize(sizes.desktop);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const language of ["ar", "de", "ja"]) {
    await page.goto(`/?lang=${language}`);
    await settle(page, 1200);
    await shoot(page, `app-home-${language}`);
    expect(await overflow(page)).toEqual([]);
  }
  for (const language of ["ar", "de"]) {
    await openEditor(page, `/editor/?lang=${language}`);
    await page.waitForTimeout(700);
    await page.locator(".panel-list button").nth(1).click();
    await page.waitForTimeout(500);
    await shoot(page, `app-editor-${language}`);
    expect(await overflow(page)).toEqual([]);
  }
});
