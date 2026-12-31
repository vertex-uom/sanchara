import type { Page } from "@playwright/test";
import { BACKOFFICE, ROOMS_PAGE, day, expect, test } from "./property-data";

const panelSubmit = (page: Page, name: string) => page.locator("button[form]").filter({ hasText: name });
const unitCard = (page: Page, name: string) => page.locator("[data-unit-id]").filter({ hasText: name });
const confirmDelete = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true });

test("add a room type and a unit, then edit the unit", async ({ page, data }) => {
  await page.goto(ROOMS_PAGE);
  await page.getByRole("button", { name: "Add room type", exact: true }).first().click();
  await page.getByLabel("Room type name").fill(`${data.tag} type`);
  await page.getByLabel("Description (optional)").fill("Made by a test");
  await panelSubmit(page, "Save").click();
  await expect(page.getByText("Room type added").first()).toBeVisible();

  await page.getByRole("button", { name: "Add unit", exact: true }).first().click();
  await page.getByLabel("Unit name").fill(`${data.tag} unit`);
  await page.locator("#unit-room-type").selectOption({ label: `${data.tag} type` });
  await panelSubmit(page, "Add unit").click();
  await expect(page.getByText("Unit added").first()).toBeVisible();

  await page.reload();
  await expect(unitCard(page, `${data.tag} unit`)).toContainText("Max 2 guests");
  await unitCard(page, `${data.tag} unit`).click();
  await page.getByLabel("Unit name").fill(`${data.tag} renamed`);
  await page.getByRole("button", { name: "Increase maximum guests" }).click();
  await panelSubmit(page, "Save changes").click();
  await expect(page.getByText("Unit updated").first()).toBeVisible();

  await page.reload();
  await expect(unitCard(page, `${data.tag} renamed`)).toContainText("Max 3 guests");
});

test("refuses a unit name that is already used", async ({ page, data }) => {
  const type = await data.addRoomType();
  await data.addUnit(type.id);
  await page.goto(ROOMS_PAGE);
  await expect(unitCard(page, `${data.tag} unit`)).toBeVisible();
  await page.getByRole("button", { name: "Add unit", exact: true }).click();
  await page.getByLabel("Unit name").fill(`${data.tag} UNIT`);
  await expect(page.getByText("Another unit in this property already has this name.")).toBeVisible();
  await expect(panelSubmit(page, "Add unit")).toBeDisabled();
});

test("search and status filter narrow the units", async ({ page, data }) => {
  const type = await data.addRoomType();
  await data.addUnit(type.id, { name: `${data.tag} room open` });
  await data.addUnit(type.id, { name: `${data.tag} room closed`, isActive: false });
  await data.addUnit(type.id, { name: `${data.tag} villa` });
  await page.goto(ROOMS_PAGE);
  // Typing before the page is ready would be lost.
  await expect(unitCard(page, `${data.tag} villa`)).toBeVisible();
  await page.getByLabel("Search room types or units").fill(`${data.tag} room`);
  await expect(page.locator("[data-unit-id]")).toHaveCount(2);
  await expect(unitCard(page, `${data.tag} villa`)).toHaveCount(0);
  await page.getByRole("button", { name: /^Inactive \(/ }).click();
  await expect(page.locator("[data-unit-id]")).toHaveCount(1);
  await expect(unitCard(page, `${data.tag} room closed`)).toBeVisible();
});

test("delete a unit with its blocks, then its empty room type", async ({ page, data }) => {
  const type = await data.addRoomType();
  const other = await data.addRoomType(`${data.tag} stays`);
  const unit = await data.addUnit(type.id);
  await data.addBlock(unit.id, day(0), day(2));
  await page.goto(ROOMS_PAGE);

  // A room type that still has units can't be deleted.
  const deleteType = page.getByRole("button", { name: `Delete ${data.tag} type room type` });
  await deleteType.click();
  await expect(page.getByText(/still has 1 unit\./)).toBeVisible();
  await expect(confirmDelete(page)).toBeDisabled();
  await page.keyboard.press("Escape");

  await unitCard(page, `${data.tag} unit`).click();
  await page.getByRole("button", { name: "Delete unit" }).click();
  await confirmDelete(page).click();
  await expect(page.getByText("Unit deleted").first()).toBeVisible();
  const blocks = await data.list<{ unitId: string }>("blocks");
  expect(blocks.filter((block) => block.unitId === unit.id)).toHaveLength(0);

  await deleteType.click();
  await confirmDelete(page).click();
  await expect(page.getByText("Room type deleted").first()).toBeVisible();
  await page.reload();
  // The other room type shows that the list has loaded.
  await expect(page.getByRole("heading", { name: other.name, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: type.name, exact: true })).toHaveCount(0);
  await expect(unitCard(page, unit.name)).toHaveCount(0);
});

test("Front Desk can look but not change anything", async ({ page, context, data }) => {
  const type = await data.addRoomType();
  await data.addUnit(type.id);
  await context.addCookies([{ name: "sanchara_staff_view", value: "front-desk", url: BACKOFFICE }]);
  await page.goto(ROOMS_PAGE);
  await expect(page.getByText(`${data.tag} unit`)).toBeVisible();
  await expect(page.getByRole("button", { name: /Add unit|Add room type|^Edit|^Delete/ })).toHaveCount(0);
});

test("the server refuses a change from Front Desk", async ({ page, context, data }) => {
  const type = await data.addRoomType();
  await page.goto(ROOMS_PAGE);
  await expect(page.getByRole("heading", { name: type.name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Add unit", exact: true }).first().click();
  await page.getByLabel("Unit name").fill(`${data.tag} unit`);
  // The form is already open when the role changes, so only the server can stop the save.
  await context.addCookies([{ name: "sanchara_staff_view", value: "front-desk", url: BACKOFFICE }]);
  await panelSubmit(page, "Add unit").click();
  await expect(page.getByText("Could not add unit").first()).toBeVisible();
  const units = await data.list("units");
  expect(units.filter((unit) => unit.name.startsWith(data.tag))).toHaveLength(0);
});
