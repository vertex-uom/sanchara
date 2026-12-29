import type { Page } from "@playwright/test";
import { expect, newGuest, registerViaApi, test } from "./support";

async function openAccount(page: Page, guest: ReturnType<typeof newGuest>) {
  await page.goto("/sign-in?returnTo=%2Faccount");
  await page.getByLabel("Email address").fill(guest.email);
  await page.getByLabel("Password", { exact: true }).fill(guest.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
}

test.describe("traveller account", () => {
  test("edits name and mobile, then removes the mobile", async ({ page, request, ip }) => {
    const guest = newGuest();
    await registerViaApi(request, guest, ip);
    await openAccount(page, guest);
    const main = page.getByRole("main");
    await expect(main.getByText("Not added")).toHaveCount(2);

    const newName = `Nimal ${guest.fullName}`;
    await main.getByRole("button", { name: "Edit details" }).click();
    await main.getByLabel("Full name").fill(newName);
    await main.getByLabel("Mobile number").fill("+94 77 123 4567");
    await main.getByRole("button", { name: "Save changes" }).click();

    await expect(main.getByText("Your details have been saved.")).toBeVisible();
    await expect(main.getByRole("button", { name: "Edit details" })).toBeFocused();
    await expect(main.getByText(newName)).toBeVisible();
    await expect(main.getByText("+94771234567")).toBeVisible();
    await expect(page.getByRole("button", { name: /account menu/ })).toContainText(newName);

    await page.reload();
    await expect(main.getByText(newName)).toBeVisible();
    await main.getByRole("button", { name: "Edit details" }).click();
    await main.getByLabel("Mobile number").fill("");
    await main.getByRole("button", { name: "Save changes" }).click();
    await expect(main.getByText("Not added")).toHaveCount(2);
  });

  test("chooses a rate type and adds WhatsApp", async ({ page, request, ip }) => {
    const guest = newGuest();
    await registerViaApi(request, guest, ip);
    await openAccount(page, guest);
    const main = page.getByRole("main");

    await main.getByRole("button", { name: "Choose Rate type" }).click();
    await expect(main.getByLabel("Rate type")).toBeFocused();
    await main.getByLabel("Rate type").selectOption("resident");
    await main.getByLabel("WhatsApp number").fill("+94 71 222 3344");
    await main.getByRole("button", { name: "Save changes" }).click();

    await expect(main.getByText("Resident · LKR")).toBeVisible();
    await expect(main.getByText("+94712223344")).toBeVisible();
    await expect(main.getByText("Email + WhatsApp")).toBeVisible();
    await expect(main.getByRole("button", { name: "Change Rate type" })).toBeFocused();
  });

  test("bookings: tabs, cancellation contact and receipt", async ({ page, request, ip }) => {
    const guest = newGuest();
    await registerViaApi(request, guest, ip);
    await openAccount(page, guest);
    const main = page.getByRole("main");

    await main.getByRole("button", { name: "Request cancellation" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Request cancellation" });
    await expect(dialog.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", /wa\.me\/\d+\?text=.*SH-24081/);
    await dialog.getByRole("button", { name: "Close" }).click();

    await main.getByRole("tab", { name: "Cancelled (1)" }).click();
    await expect(main.getByRole("article")).toHaveCount(1);
    await main.getByRole("tab", { name: "Past (2)" }).click();
    await main.getByRole("link", { name: "View receipt" }).first().click();
    await expect(page.getByRole("heading", { name: "Sunrise Villa", level: 1 })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "My bookings" }).click();
    await expect(page).toHaveURL(/\/account$/);
  });

  test("invalid details are flagged and cancel keeps the saved ones", async ({ page, request, ip }) => {
    const guest = newGuest();
    await registerViaApi(request, guest, ip);
    await openAccount(page, guest);
    const main = page.getByRole("main");

    await main.getByRole("button", { name: "Edit details" }).click();
    await main.getByLabel("Full name").fill("");
    await main.getByLabel("Mobile number").fill("0771234567");
    await main.getByRole("button", { name: "Save changes" }).click();
    await expect(main.getByText("Enter your full name.")).toBeVisible();
    await expect(main.getByText(/Enter the number with country code/)).toBeVisible();
    await expect(main.getByLabel("Full name")).toBeFocused();

    await main.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(main.getByText(guest.fullName)).toBeVisible();
    await expect(main.getByText("Not added")).toHaveCount(2);
  });

  test("saving after the session ended goes to sign in", async ({ page, request, ip }) => {
    const guest = newGuest();
    await registerViaApi(request, guest, ip);
    await openAccount(page, guest);

    await page.getByRole("button", { name: "Edit details" }).click();
    await page.context().clearCookies();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Faccount$/);
  });
});
