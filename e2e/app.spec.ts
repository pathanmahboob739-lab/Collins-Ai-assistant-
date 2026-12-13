import { expect, test } from "@playwright/test";

test.describe("MAHBOOB AI – Real End-to-End Flows", () => {
  test("home screen loads cleanly with branding, controls, and zero 404 console errors", async ({
    page,
  }) => {
    const failedRequests: string[] = [];
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("/api/call/tts")) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Smart Calling Assistant/i })).toBeVisible();
    await expect(page.getByText(/MAHBOOB AI/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Incoming Call Test/i })).toBeVisible();
    expect(failedRequests).toEqual([]);
  });

  test("adds a phone contact, searches it, and opens permission-gated call confirmation modal", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /^Numbers$/i }).click();
    await page.getByRole("button", { name: /Add Number/i }).click();
    await page.getByPlaceholder("e.g., Delivery Desk").fill("Rahul Sharma");
    await page.getByPlaceholder("+91 98765 43210").fill("+91 98111 22233");
    await page.getByRole("button", { name: /Save Number/i }).click();

    await expect(page.getByText("Rahul Sharma")).toBeVisible();

    // Go back Home and test instant Contact Search + permission gate
    await page.getByRole("button", { name: /^Home$/i }).click();
    const searchInput = page.getByPlaceholder(/Search contact by name/i);
    await searchInput.fill("Rahul");
    const searchSection = searchInput.locator("xpath=ancestor::div[2]");
    await expect(searchSection.getByText("Rahul Sharma")).toBeVisible();
    await searchSection.getByRole("button", { name: /^Call$/i }).click();

    await expect(page.getByRole("dialog", { name: /Confirm phone call permission/i })).toBeVisible();
    await expect(page.getByRole("link", { name: /Allow & Open Android Dialer/i })).toHaveAttribute(
      "href",
      "tel:+919811122233"
    );
    await page.getByRole("button", { name: /^Cancel$/i }).click();
  });

  test("runs Hindi simulated call conversation, pauses AI takeover, and saves transcript to History", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Open Call Console/i }).click();
    await page.getByRole("button", { name: /^हिन्दी$/i }).click();
    await page.getByRole("button", { name: /^Start Call$/i }).click();

    // First assistant message must arrive (Gemini or transparent backup)
    await expect(page.getByText(/AI Assistant/i).first()).toBeVisible({ timeout: 15_000 });

    // Pause AI takeover toggle works
    await page.getByRole("button", { name: /Pause AI & Take Over Call/i }).click();
    await expect(page.getByText(/AI Paused/i)).toBeVisible();

    // End call & confirm WhatsApp report panel appears
    await page.getByRole("button", { name: /End call and prepare WhatsApp report/i }).click();
    await expect(page.getByText(/WhatsApp Report Ready/i)).toBeVisible({ timeout: 15_000 });

    // Confirm record persisted in Call History
    await page.getByRole("button", { name: /^History$/i }).click();
    await expect(page.getByText(/Unknown Caller/i).first()).toBeVisible();
  });

  test("opens Android Setup tab showing PWA vs Native matrix and downloadable Kotlin/XML kit", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: /Settings/i }).first().click();
    await page.getByRole("button", { name: /Android Setup/i }).click();
    await expect(page.getByText(/PWA vs Native Android/i)).toBeVisible();
    await expect(page.getByText(/AiCallScreeningService\.kt/i)).toBeVisible();
    await expect(page.getByText(/MahboobAiBridgeClient\.kt/i)).toBeVisible();
  });
});
