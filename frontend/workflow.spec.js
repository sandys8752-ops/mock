import { test, expect } from "@playwright/test";
test("registration, limits, synchronization and organizer roster", async ({
  page,
}) => {
  const events = ["Workshop", "Full class", "Closed class"].map((title, i) => ({
    id: String(i),
    title,
    organizer_id: "org",
    capacity: i === 1 ? 0 : 1,
    status: i === 2 ? "closed" : "open",
  }));
  let rows = [],
    posts = 0;
  let cancellationAttempts = 0;
  let eventReads = 0;
  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.slice(5);
    const headers = { "access-control-allow-origin": "*" };
    if (path === "events") eventReads++;
    if (req.method() === "DELETE") {
      expect(path).toBe("registrations/1");
      expect(req.postDataJSON()).toEqual({
        event_id: "0",
        user_id: rows[0].user_id,
      });
      if (++cancellationAttempts === 1)
        return route.fulfill({
          headers,
          status: 403,
          json: { error: "Supabase blocked cancellation." },
        });
      return route.fulfill({ headers, json: rows.pop() });
    }
    if (req.method() === "POST") {
      posts++;
      expect(req.headers()["content-type"]).toBe("application/json");
      expect(req.postDataJSON()).toEqual({
        user_id: "de000000-0000-4000-8000-000000000003",
        event_id: "0",
      });
      if (posts === 1)
        return route.fulfill({
          headers,
          status: 409,
          json: { error: "Already registered" },
        });
      rows = [
        { id: "1", ...req.postDataJSON(), user: { email: "demo@example.com" } },
      ];
      return route.fulfill({ headers, status: 201, json: rows[0] });
    }
    return route.fulfill({
      headers,
      json:
        path === "events"
          ? events
          : path === "events/0"
            ? events[0]
            : ["me/registrations", "events/0/registrations"].includes(path)
              ? rows
              : [],
    });
  });
  await page.goto("/");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await expect(button("Full")).toBeDisabled();
  await expect(button("Closed")).toBeDisabled();
  await button("Explore Events").last().click();
  await page.getByPlaceholder("Search events").fill("Workshop");
  await button("Details").click();
  await button("Register").click();
  await expect(page.getByRole("status")).toContainText("Already registered");
  await button("Register").click();
  await expect(button("Cancel registration")).toBeEnabled();
  await button("My Registrations").click();
  await expect(
    page.getByText("0 of 1 seats left", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Role").selectOption("Organizer");
  await button("View participants").first().click();
  await expect(page.getByText(/demo@example.com/)).toBeVisible();
  const download = page.waitForEvent("download");
  await button("Export CSV").click();
  expect((await download).suggestedFilename()).toBe("participants.csv");
  expect(posts).toBe(2);
  await page.getByLabel("Role").selectOption("Student");
  await button("My Registrations").click();
  await button("Cancel registration").click();
  await button("Keep registration").click();
  await expect(button("Cancel registration")).toBeEnabled();
  await button("Cancel registration").click();
  const readsBeforeCancel = eventReads;
  await button("Confirm cancellation").click();
  await expect(page.getByRole("alert")).toContainText("Supabase blocked");
  expect(eventReads).toBe(readsBeforeCancel);
  await button("Cancel registration").click();
  await button("Confirm cancellation").click();
  await expect(page.getByText("No events to display.")).toBeVisible();
  await button("Dashboard").click();
  const workshop = page.locator("article").filter({ hasText: "Workshop" });
  await expect(workshop).toContainText("1 of 1 seats left");
  await button("Register").click();
  await expect(workshop).toContainText("0 of 1 seats left");
  expect(posts).toBe(3);
});
test("live Render read-only smoke", async ({ page }) => {
  test.skip(!process.env.LIVE);
  test.setTimeout(120000);
  await page.setViewportSize({ width: 375, height: 810 });
  await page.goto("/organizer");
  await expect(page.locator("progress").first()).toBeVisible({
    timeout: 95000,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.getByLabel("Role").selectOption("Student");
  await page.getByRole("button", { name: "My Registrations" }).click();
  await expect(
    page.getByRole("button", { name: "Cancel registration" }).first(),
  ).toBeEnabled({ timeout: 20000 });
});

test("profile survives refocus, malformed lists recover and mismatched writes fail", async ({
  page,
}) => {
  let invalid = true;
  const id = "de000000-0000-4000-8000-000000000004";
  await page.route("**/api/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const headers = { "access-control-allow-origin": "*" };
    if (req.method() === "DELETE") {
      expect(path).toBe("registrations/1");
      expect(req.postDataJSON()).toEqual({
        event_id: "0",
        user_id: rows[0].user_id,
      });
      return route.fulfill({ headers, json: rows.pop() });
    }
    if (req.method() === "POST") {
      expect(req.postDataJSON().user_id).toBe(id);
      return route.fulfill({
        headers,
        status: 201,
        json: { id: "1", event_id: "wrong", user_id: id },
      });
    }
    return route.fulfill({
      headers,
      json:
        url.pathname === "/api/events"
          ? invalid
            ? [null]
            : [{ id: "workshop", title: "Workshop", capacity: null }]
          : [],
    });
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Invalid data");
  invalid = false;
  await page.getByText("Retry").click();
  await page.getByText("Profile", { exact: true }).click();
  const input = page.locator('input[name="student"]');
  await input.fill(id.toUpperCase());
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(input).toHaveValue(id.toUpperCase());
  await page.getByText("Use student ID").click();
  await expect(page.getByText(/Unlimited seats/)).toBeVisible();
  await page.getByRole("button", { name: "Register", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Could not verify");
});

test("student dropdown switches registrations and remembers the selection", async ({
  page,
}) => {
  const rahul = "de000000-0000-4000-8000-000000000004";
  await page.route("**/api/**", (route) => {
    const url = new URL(route.request().url());
    const json =
      url.pathname === "/api/events"
        ? [{ id: "e", title: "Workshop", capacity: 3 }]
        : url.searchParams.get("user_id") === rahul
          ? [{ id: "r", event_id: "e", user_id: rahul }]
          : [];
    return route.fulfill({
      json,
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "My Registrations" }).click();
  await expect(page.getByText("No events to display.")).toBeVisible();
  const select = page.getByLabel("Choose student");
  await select.selectOption({ label: "Rahul (demo)" });
  await expect(
    page.getByRole("button", { name: "Cancel registration", exact: true }),
  ).toBeEnabled();
  await page.reload();
  await expect(select).toHaveValue(rahul);
  await select.selectOption("manual");
  await expect(page.locator('input[name="student"]')).toHaveValue(rahul);
});
