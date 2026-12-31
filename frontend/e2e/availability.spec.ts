import type { Page } from "@playwright/test";
import { AVAILABILITY_PAGE, BACKOFFICE, day, expect, test } from "./property-data";

// The first search is always today for 3 nights and 2 guests, so the last night is day(2).
const card = (page: Page, name: string) => page.getByRole("article").filter({ hasText: name });
const form = (page: Page) => page.getByRole("form", { name: "Block dates" });
const saveBlock = (page: Page) => form(page).getByRole("button", { name: "Save block" });
const rows = (page: Page) => page.locator("tbody tr");

async function openForm(page: Page, unitName: string, note: string) {
  await page.goto(AVAILABILITY_PAGE);
  await form(page).getByText(unitName, { exact: true }).click();
  await form(page).getByLabel("Note (optional)").fill(note);
}

test("block a unit, see it blocked, delete the block, see it available", async ({ page, data }) => {
  const type = await data.addRoomType();
  const unit = await data.addUnit(type.id);
  await openForm(page, unit.name, data.tag);
  await expect(card(page, unit.name)).toContainText("Available");
  await saveBlock(page).click();
  await expect(page.getByText("Block created for 1 unit").first()).toBeVisible();
  await expect(card(page, unit.name)).toContainText("Blocked");

  await page.reload();
  await expect(card(page, unit.name)).toContainText("Blocked");
  await page.getByRole("tab", { name: "Date blocks" }).click();
  const row = rows(page).filter({ hasText: unit.name });
  await expect(row).toContainText(data.tag);
  await row.getByRole("button", { name: /Delete/ }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).last().click();
  await expect(row).toHaveCount(0);
  await page.getByRole("tab", { name: "Check availability" }).click();
  await expect(card(page, unit.name)).toContainText("Available");

  await page.reload();
  await expect(card(page, unit.name)).toContainText("Available");
});

test("only the nights of the stay count", async ({ page, data }) => {
  const type = await data.addRoomType();
  const lastNight = await data.addUnit(type.id, { name: `${data.tag} last night` });
  const departure = await data.addUnit(type.id, { name: `${data.tag} departure day` });
  await data.addBlock(lastNight.id, day(2), day(2));
  await data.addBlock(departure.id, day(3), day(4));
  await page.goto(AVAILABILITY_PAGE);
  await expect(card(page, lastNight.name)).toContainText("Blocked");
  await expect(card(page, departure.name)).toContainText("Available");

  // Leaving a day later adds the night of day(3).
  await page.locator("#search-departure").click();
  const target = page.locator(`[data-day="${day(4)}"] button`).first();
  if (!(await target.isVisible())) await page.getByRole("button", { name: /next month/i }).click();
  await target.click();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(card(page, departure.name)).toContainText("Blocked");
});

test("search by guests and room type; inactive units are left out", async ({ page, data }) => {
  const type = await data.addRoomType();
  const small = await data.addUnit(type.id, { name: `${data.tag} small`, maxGuests: 2 });
  const large = await data.addUnit(type.id, { name: `${data.tag} large`, maxGuests: 4 });
  const inactive = await data.addUnit(type.id, { name: `${data.tag} inactive`, isActive: false });
  await page.goto(AVAILABILITY_PAGE);
  await expect(card(page, small.name)).toContainText("Available");
  await page.getByLabel("Number of guests").selectOption("3");
  await page.getByRole("form", { name: "Check availability" }).getByText(type.name, { exact: true }).click();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText(/^1 of 2 units available/)).toBeVisible();
  await expect(card(page, small.name)).toContainText("Capacity too small");
  await expect(card(page, large.name)).toContainText("Available");
  await expect(card(page, inactive.name)).toHaveCount(0);
});

test("dates that are already blocked can't be saved", async ({ page, data }) => {
  const type = await data.addRoomType();
  const unit = await data.addUnit(type.id);
  // The form starts on today to day(2); this overlaps by one day.
  await data.addBlock(unit.id, day(2), day(5));
  await openForm(page, unit.name, data.tag);
  await expect(form(page).getByRole("heading", { name: "1 conflict found" })).toBeVisible();
  await expect(saveBlock(page)).toBeDisabled();
});

test("two people saving the same dates: only one succeeds", async ({ page, context, data }) => {
  const type = await data.addRoomType();
  const unit = await data.addUnit(type.id);
  const other = await context.newPage();
  const windows = [page, other];
  for (const window of windows) await openForm(window, unit.name, data.tag);
  for (const window of windows) await expect(saveBlock(window)).toBeEnabled();
  await Promise.all(windows.map((window) => saveBlock(window).click()));

  const saved = await Promise.all(
    windows.map(async (window) => {
      const success = window.getByText("Block created for 1 unit").first();
      await expect(success.or(form(window).getByRole("alert")).first()).toBeVisible();
      return success.isVisible();
    }),
  );
  expect(saved.filter(Boolean)).toHaveLength(1);

  await page.goto(`${AVAILABILITY_PAGE}/${unit.id}`);
  await expect(rows(page)).toHaveCount(1);
});

test("the unit in the address filters the blocks", async ({ page, data }) => {
  const type = await data.addRoomType();
  const first = await data.addUnit(type.id, { name: `${data.tag} first` });
  const second = await data.addUnit(type.id, { name: `${data.tag} second` });
  await data.addBlock(first.id, day(0), day(1));
  await data.addBlock(second.id, day(0), day(1));

  await page.goto(`${AVAILABILITY_PAGE}/${first.id}`);
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText(first.name);
  await page.getByLabel("Unit", { exact: true }).selectOption(second.id);
  await expect(page).toHaveURL(`${AVAILABILITY_PAGE}/${second.id}`);
  await expect(rows(page)).toContainText(second.name);

  await rows(page).getByRole("link", { name: second.name }).click();
  await expect(page).toHaveURL(/\/availability\/blocks\//);
  await expect(page.getByRole("link", { name: `All blocks for ${second.name}` })).toBeVisible();
  await page.goto(`${AVAILABILITY_PAGE}/${first.id}?from=${day(30)}`);
  await expect(page.getByText("No date blocks match these filters")).toBeVisible();
});

test("Front Desk can check availability but not block dates", async ({ page, context, data }) => {
  const type = await data.addRoomType();
  const unit = await data.addUnit(type.id);
  await context.addCookies([{ name: "sanchara_staff_view", value: "front-desk", url: BACKOFFICE }]);
  await page.goto(AVAILABILITY_PAGE);
  await expect(card(page, unit.name)).toContainText("Available");
  await expect(form(page)).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Date blocks" })).toHaveCount(0);
});
