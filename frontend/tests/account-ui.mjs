// Synthetic users only. The test server and data exist in memory for this run.
import { chromium, expect } from "@playwright/test";
import { once } from "node:events";
import { join } from "node:path";
import { createApp } from "../server.mjs";
const { db, server } = createApp(":memory:");
db.exec(
  "INSERT INTO registrations(id,event_id,name,email) VALUES(88,1,'Existing guest','existing@example.org');INSERT INTO es_passes VALUES(88,hex(randomblob(8))); INSERT INTO es_attendance VALUES(88,1234,'volunteer');",
);
db.prepare("UPDATE es_events SET starts=?,deadline=?").run(
  Date.now() + 86400000,
  Date.now() + 3000000,
);
const pass = db.prepare("SELECT code FROM es_passes").get().code;
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
const errors = [];
const pages = [];
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  headless: true,
});
async function open(width) {
  const p = await browser.newPage({
    viewport: { width, height: 850 },
    timezoneId: "Asia/Kolkata",
    isMobile: width < 600,
    hasTouch: width < 600,
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(6000);
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  pages.push(p);
  return p;
}
async function width(p) {
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(1);
}
const shot = async (p, file) => {
  if (process.env.ES_SHOTS)
    await p.screenshot({
      path: join(process.env.ES_SHOTS, file + ".png"),
      fullPage: true,
    });
};
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const fields = async (p, data) => {
  for (const [k, v] of Object.entries(data))
    await p.locator('[name="' + k + '"]').fill(v);
};
const password = "Autumn winds over test campus";
const passwords = { password, confirm: password };
try {
  const a = await open(1160),
    v = await open(360),
    member = await open(390);
  await a.goto(origin + "/admin");
  await a.getByRole("heading", { name: "Set up administrator" }).waitFor();
  await shot(a, "setup");
  await fields(a, {
    code: db.prepare("SELECT owner_code FROM es_account_settings").get()
      .owner_code,
    username: "campus.owner",
    name: "Site Owner",
    ...passwords,
  });
  await click(a, "Set up administrator");
  await expect(a.locator(".metrics b")).toHaveText(["1", "22", "1", "1"]);
  await click(a, "Invite user");
  await fields(a, { name: "Kay R", username: "desk.volunteer" });
  await click(a, "Create invitation");
  const code = await a.locator("dialog .key-value").innerText();
  await click(a, "Done");
  await a.getByRole("button", { name: "Manage desk.volunteer" }).waitFor();
  await v.goto(origin + "/account?mode=accept");
  await fields(v, { username: "desk.volunteer", code, ...passwords });
  await click(v, "Accept invitation");
  await expect(v.locator(".scanner")).toBeVisible();
  await width(v);
  await v.goto(origin + "/admin");
  await expect(
    v.getByRole("heading", { name: "Administrator access required" }),
  ).toBeVisible();
  await member.goto(origin + "/account?mode=join");
  await fields(member, {
    username: "new.guest",
    name: "Existing guest",
    ...passwords,
  });
  await click(member, "Create account");
  await expect(
    member.getByRole("heading", { name: "My account" }),
  ).toBeVisible();
  await width(member);
  await member.goto(origin + "/passes");
  await click(member, "Link existing pass");
  await fields(member, { id: pass, email: "existing@example.org" });
  await click(member, "Link pass");
  await expect(member.locator(".pass-list")).toContainText("Checked in");
  await member.locator(".pass-list button").first().click();
  await expect(member.locator(".pass code")).toHaveText(pass);
  await member.goto(origin + "/register/2");
  await expect(member.locator("input[name=account]")).toBeChecked();
  await expect(member.locator("input[name=store]")).not.toBeChecked();
  await fields(member, {
    email: "existing@example.org",
    name: "Existing guest",
  });
  await click(member, "Register");
  await expect(member.locator(".pass code")).toBeVisible();
  await member.goto(
    origin + "/sample/ethical-hacking-and-cybersecurity/register",
  );
  await expect(member.locator("input[name=account]")).toBeChecked();
  await fields(member, { email: "existing@example.org" });
  await click(member, "Register");
  await expect(member.locator(".pass")).toContainText("ENTRY PASS");
  const practiceCode = await member.locator(".pass code").innerText();
  await member.goto(origin + "/account");
  await click(member, "Change password");
  const next = "Next password for the test user";
  await fields(member, { current: password, password: next, confirm: next });
  await click(member, "Change password");
  await expect(member.locator(".verified")).toContainText("Password changed");
  await click(member, "Sign out");
  await expect(member.locator("input[name=username]")).toBeVisible();
  await member.goto(origin + "/passes");
  await expect(member.locator(".pass-list button")).toHaveCount(0);
  const other = await open(320);
  await other.goto(origin + "/account");
  await shot(other, "signin");
  await fields(other, { username: "new.guest", password: next });
  await click(other, "Sign in");
  await expect(
    other.getByRole("heading", { name: "My account" }),
  ).toBeVisible();
  await other.goto(origin + "/passes");
  await expect(other.locator(".pass-list button")).toHaveCount(3);
  await other
    .locator(".pass-list button")
    .filter({ hasText: "Ethical Hacking & Cybersecurity" })
    .click();
  await expect(other.locator(".pass code")).toHaveText(practiceCode);
  await expect(other.locator(".pass")).toContainText("Date to be announced");
  await expect(other.locator(".pass")).not.toContainText("1970");
  await width(other);
  await click(a, "Refresh");
  await expect(a.locator(".metrics b")).toHaveText(["3", "22", "3", "1"]);
  await shot(a, "directory");
  await click(a, "Manage desk.volunteer");
  await a.getByLabel("Account role").selectOption("organiser");
  await click(a, "Save changes");
  await expect(a.locator(".member").filter({ hasText: "Kay R" })).toContainText(
    "Organiser",
  );
  await v.goto(origin + "/account");
  await fields(v, { username: "desk.volunteer", password });
  await click(v, "Sign in");
  await expect(v.locator(".roster")).toBeVisible();
  await click(a, "Manage desk.volunteer");
  await a.getByLabel("Account enabled").uncheck();
  await click(a, "Save changes");
  await expect(a.locator(".member").filter({ hasText: "Kay R" })).toContainText(
    "Disabled",
  );
  await click(v, "Refresh");
  await expect(
    v.getByText("Session expired. Please sign in again."),
  ).toBeVisible();
  await click(a, "Events");
  await expect(a.locator(".event-line")).toHaveCount(22);
  await expect(
    a
      .locator(".event-line")
      .filter({ hasText: "Ethical Hacking & Cybersecurity" }),
  ).toContainText("1 / 100 seats");
  await expect(a.locator(".metrics b")).toHaveText(["3", "22", "3", "1"]);
  await expect(a.getByRole("button", { name: "Samples" })).toHaveCount(0);
  await shot(a, "overview");
  await a.locator(".event-line").nth(1).click();
  await expect(a.locator(".choose select")).toHaveValue("2");
  await expect(a.locator(".roster")).toContainText("existing@example.org");
  await a.goto(origin + "/admin");
  await a.setViewportSize({ width: 360, height: 780 });
  await expect(a.locator(".member")).toHaveCount(3);
  await width(a);
  await shot(a, "mobile");
  await click(a, "Invite user");
  await width(a);
  await shot(a, "invite");
  await click(a, "Cancel");
  await click(a, "Access");
  await click(a, "Retire shared keys");
  await a.locator("dialog input").check();
  await click(a, "Retire keys");
  await expect(
    a.getByText("Shared keys are retired.", { exact: false }),
  ).toBeVisible();
  await click(a, "Sign out");
  await a.goto(origin + "/admin");
  await fields(a, { username: "campus.owner", password });
  await click(a, "Sign in");
  await expect(a.locator(".member")).toHaveCount(3);
  expect(
    db.prepare("SELECT code FROM es_passes WHERE registration_id=88").get()
      .code,
  ).toBe(pass);
  expect(
    db.prepare("SELECT stamp FROM es_attendance WHERE registration_id=88").get()
      .stamp,
  ).toBe(1234);
  expect(errors).toEqual([]);
  console.log(
    "PASS: private admin setup and login, invites, role and status, public signup, password change, linked old QR and attendance, new account pass, second device, dashboards and shared key retirement.",
  );
} catch (err) {
  console.log("Browser errors:", errors);
  if (process.env.ES_SHOTS)
    for (const [i, p] of pages.entries())
      await shot(p, "account-error" + i).catch(() => {});
  throw err;
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
  db.close();
}
