// What goes from one design to the other. Runs with both designs behind the real web server.
// The classic design stores the language and light or dark, and nothing else. Its box lives as long as its page.
import { expect, type Page, test } from "@playwright/test";
import { cookie, home, listen, open, press, shows, stored } from "./both/steps";
import { png } from "./samples";

/** Everything in localStorage, also the two names that both designs share. */
const kept = (page: Page): Promise<Record<string, string>> => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
/** The new editor is there, with its box. */
const stands = (page: Page) => expect(page.locator(".box-pane[data-live], .pane-note")).toHaveCount(1, { timeout: 30_000 });
/** The height on the drawing of a carton, in any language. */
const tall = (page: Page) => page.locator('.ruler[data-side="right"] input');

test("the classic design finds its language and theme again, and has stored nothing else", async ({ page }) => {
  test.setTimeout(120_000);
  const faults = listen(page);
  const html = page.locator("html");
  await open(page, "/editor/", "classic");
  // A whole box, and every setting there is.
  await page.getByRole("button", { name: "Open top" }).click();
  await page.getByRole("spinbutton", { name: "Width" }).fill("75");
  await page.getByRole("textbox", { name: "Brand" }).fill("Tea for two");
  await page.locator('input[type="file"]').setInputFiles(png(80, 60));
  await expect(page.getByRole("button", { name: "Remove logo" })).toBeVisible();
  await page.getByRole("button", { name: "Toggle theme" }).click();
  await page.locator("header .ld-lang:not(.ld-design) select").selectOption("fr");
  await expect(html).toHaveAttribute("lang", "fr");
  const left = { "loadout.language": "fr", theme: "dark" };
  await page.waitForTimeout(1200);
  expect(await kept(page)).toEqual(left);
  expect(await stored(page)).toEqual({});
  expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);

  // A box of its own in the new design. It stays there while the design changes.
  await open(page, "/editor/", "new");
  await stands(page);
  await expect(html).toHaveAttribute("lang", "fr");
  await expect(html).toHaveClass(/\bdark\b/);
  await tall(page).fill("99");
  await tall(page).press("Enter");
  await page.reload();
  await stands(page);
  await expect(tall(page)).toHaveValue("99");
  await press(page, "new");
  await expect(html).toHaveAttribute("lang", "fr");
  await expect(html).toHaveClass(/\bdark\b/);
  await expect(page.locator(".stage-label")).toBeVisible();
  expect(await kept(page)).toMatchObject(left);
  await press(page, "classic");
  await stands(page);
  await expect(tall(page)).toHaveValue("99");
  expect(faults).toEqual([]);
});

test("a link to a box opens that box for people who have never changed the design", async ({ page, context, browser }) => {
  test.setTimeout(120_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/editor/", "new");
  await stands(page);
  const field = (one: Page, name: string) => one.getByRole("textbox", { name: `${name} in millimetres` });
  await field(page, "Width").fill("75.5");
  await field(page, "Width").press("Enter");
  await page.getByRole("button", { name: "File", exact: true }).click();
  await page.getByRole("button", { name: /^Copy a link to this box/ }).click();
  await expect(page.getByText("The link is copied.")).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link).toBe(`${home}/editor/?look=new&box=carton&w=75.5&d=34&h=88`);

  // Somebody else, in a browser of their own.
  const theirs = await browser.newContext({ baseURL: home, ignoreHTTPSErrors: true });
  const other = await theirs.newPage();
  const faults = listen(other);
  await other.goto("/");
  await shows(other, "classic");
  await other.goto(link);
  await shows(other, "new");
  await stands(other);
  await expect(field(other, "Width")).toHaveValue("75.5");
  await expect(other).toHaveURL((address) => address.pathname === "/editor/" && address.search === "");
  // For this visit only: nobody has asked for the design to stay.
  expect(await cookie(theirs)).toMatchObject([{ value: "new-visit", expires: -1 }]);
  expect(faults).toEqual([]);
  await theirs.close();
});

test("a link to a box from the days when the new design stood here alone still opens that box", async ({ page, context }) => {
  test.setTimeout(120_000);
  const faults = listen(page);
  const width = page.getByRole("textbox", { name: "Width in millimetres" });
  await page.goto("/");
  await shows(page, "classic");
  await page.goto("/editor/?box=carton&w=75.5&d=34&h=88");
  await shows(page, "new");
  await stands(page);
  await expect(width).toHaveValue("75.5");
  await expect(page).toHaveURL((address) => address.pathname === "/editor/" && address.search === "");
  expect(await cookie(context)).toMatchObject([{ value: "new-visit", expires: -1 }]);
  // Whoever asks for the classic design gets it, box or not.
  await page.goto("/editor/?box=carton&w=75.5&d=34&h=88&look=classic");
  await shows(page, "classic");
  await expect(page).toHaveURL((address) => address.pathname === "/editor/" && address.search === "");
  expect(await cookie(context)).toEqual([]);
  expect(faults).toEqual([]);
});
