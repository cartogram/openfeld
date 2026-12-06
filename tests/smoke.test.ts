import { test, expect, type Page } from "@playwright/test";

const status = (page: Page) => page.locator("#status");
const countdown = (page: Page) => page.locator("#countdown");

test.describe("home page", () => {
  test("page loads with title and status", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle(/— Tempelhof Feld$/);
    await expect(
      page.getByRole("heading", { name: "The feld is" }),
    ).toBeVisible();
  });

  test("displays open or closed status", async ({ page }) => {
    await page.goto("/");

    await expect(status(page)).toHaveText(/^(Open|Closed)$/);
  });

  test("countdown timer is visible and updating", async ({ page }) => {
    await page.goto("/");

    const countdownEl = countdown(page);
    await expect(countdownEl).toBeVisible();

    const first = await countdownEl.textContent();
    expect(first).toMatch(/\d+h \d{2}m \d{2}s/);

    // Wait and verify the timer updates
    await page.waitForTimeout(1500);
    const second = await countdownEl.textContent();
    expect(second).toMatch(/\d+h \d{2}m \d{2}s/);
    expect(second).not.toBe(first);
  });
});

test.describe("details", () => {
  test("shows today's hours, with a toggle for the full table", async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date(2026, 5, 15, 12, 0));
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Opening Hours" }),
    ).toBeVisible();
    await expect(
      page.getByRole("row", { name: "June Today 06:00 23:00" }),
    ).toBeVisible();
    await expect(page.getByRole("row", { name: /January/ })).toBeHidden();

    const toggle = page.getByRole("button", { name: "Show all" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();

    await expect(
      page.getByRole("row", { name: /May 1–15 06:00 21:30/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("row", { name: /May 16–31 06:00 22:00/ }),
    ).toBeVisible();
    await expect(page.getByRole("row", { name: /January/ })).toBeVisible();

    await page.getByRole("button", { name: "Show less" }).click();
    await expect(page.getByRole("row", { name: /January/ })).toBeHidden();

    await expect(page.getByRole("link", { name: "More info" })).toHaveAttribute(
      "href",
      "https://www.thf100.de",
    );
  });

  test("picks the right half of May", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 4, 20, 12, 0));
    await page.goto("/");

    await expect(
      page.getByRole("row", { name: "May 16–31 Today 06:00 22:00" }),
    ).toBeVisible();
    await expect(page.getByRole("row", { name: /May 1–15/ })).toBeHidden();
  });

  test("stays folded after switching language", async ({ page }) => {
    await page.clock.setFixedTime(new Date(2026, 5, 15, 12, 0));
    await page.goto("/");
    await page.getByRole("link", { name: "Deutsch" }).click();
    await expect(page).toHaveURL(/\/de\/?$/);

    await expect(
      page.getByRole("row", { name: "June Heute 06:00 23:00" }),
    ).toBeVisible();
    await expect(page.getByRole("row", { name: /January/ })).toBeHidden();
    await page.getByRole("button", { name: "Alle anzeigen" }).click();
    await expect(page.getByRole("row", { name: /January/ })).toBeVisible();
  });
});

test.describe("theme", () => {
  const colorScheme = (page: Page) =>
    page.locator("html").evaluate((el) => getComputedStyle(el).colorScheme);

  test("is light while the feld is open", async ({ page }) => {
    // Midday in June
    await page.clock.setFixedTime(new Date(2026, 5, 15, 12, 0));
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("data-status", "open");
    await expect(status(page)).toHaveText("Open");
    expect(await colorScheme(page)).toBe("light");
  });

  test("is dark while the feld is closed", async ({ page }) => {
    // Three in the morning in June
    await page.clock.setFixedTime(new Date(2026, 5, 15, 3, 0));
    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("data-status", "closed");
    await expect(status(page)).toHaveText("Closed");
    expect(await colorScheme(page)).toBe("dark");
  });
});

test.describe("i18n", () => {
  test("German page loads with translated title and status", async ({
    page,
  }) => {
    await page.goto("/de/");

    await expect(page).toHaveTitle(/— Tempelhof Feld$/);
    await expect(
      page.getByRole("heading", {
        name: "Ist das Tempelhofer Feld geöffnet?",
      }),
    ).toBeVisible();

    await expect(status(page)).toHaveText(/^(Geöffnet|Geschlossen)$/);
  });

  test("language toggle is visible and links to other locale", async ({
    page,
  }) => {
    await page.goto("/");

    const toggle = page.locator(".lang-toggle");
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveText("Deutsch");
    await expect(toggle).toHaveAttribute("href", "/de/");

    await page.goto("/de/");
    await expect(toggle).toHaveText("English");
    await expect(toggle).toHaveAttribute("href", "/");
  });

  test("clicking language toggle switches page language", async ({ page }) => {
    await page.addInitScript(() => localStorage.removeItem("preferred-locale"));
    await page.goto("/");

    // Verify English
    await expect(status(page)).toHaveText(/^(Open|Closed)$/);

    // Click toggle to switch to German
    await page.locator(".lang-toggle").click();
    await page.waitForURL(/\/de\//);
    await expect(
      page.getByRole("heading", {
        name: "Ist das Tempelhofer Feld geöffnet?",
      }),
    ).toBeVisible();
    await expect(status(page)).toHaveText(/^(Geöffnet|Geschlossen)$/);

    // Click toggle to switch back to English
    await page.locator(".lang-toggle").click();
    await page.waitForURL(/^http:\/\/[^/]+\/$/);
    await expect(status(page)).toHaveText(/^(Open|Closed)$/);
  });
});

test.describe("navigation", () => {
  test("countdown loads after navigating away and back", async ({ page }) => {
    await page.goto("/");

    // Confirm initial load completes (not stuck on "Loading…")
    await expect(status(page)).toHaveText(/^(Open|Closed)$/);
    await expect(countdown(page)).toHaveText(/\d+h \d{2}m \d{2}s/);

    // Navigate to a non-existent page, then go back
    await page.goto("/non-existent");
    await page.goBack();

    // Verify countdown re-initializes after navigation
    await expect(status(page)).not.toHaveText("Loading…");
    await expect(status(page)).toHaveText(/^(Open|Closed)$/);
    await expect(countdown(page)).toHaveText(/\d+h \d{2}m \d{2}s/);
  });

  test("countdown loads after page reload", async ({ page }) => {
    await page.goto("/");

    // Confirm initial load
    await expect(status(page)).toHaveText(/^(Open|Closed)$/);
    await expect(countdown(page)).toHaveText(/\d+h \d{2}m \d{2}s/);

    // Reload and verify it re-initializes
    await page.reload();

    await expect(status(page)).not.toHaveText("Loading…");
    await expect(status(page)).toHaveText(/^(Open|Closed)$/);
    await expect(countdown(page)).toHaveText(/\d+h \d{2}m \d{2}s/);
  });
});
