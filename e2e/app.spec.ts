// What people do with this app, done by a browser: folding the page, drawing a
// box, putting print on it, and taking the files away.
import { expect, test } from "@playwright/test";
import { settle, shoot, sizes, watch } from "./site";

test.describe("the page that folds", () => {
  test("folds with the arrow keys from flat to closed", async ({ page }) => {
    const problems = watch(page);
    await page.goto("/");
    await settle(page, 2600);
    const fold = page.getByRole("slider", { name: "Fold" });
    await expect(fold).toHaveValue("0");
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
    await page.goto("/");
    await settle(page, 2600);
    for (const [index, y] of [180, 380, 640].entries()) {
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(900);
      await shoot(page, `app-home-phone-${index + 1}`);
    }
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
