// All requests are confined to a disposable loopback instance. A real QR code
// from the registration screen supplies the frames for a simulated camera.
import { chromium, expect } from "@playwright/test";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createApp } from "../server.mjs";
const { db, server } = createApp(":memory:");
db.exec(
  "INSERT INTO registrations(id,event_id,name,email) VALUES(99,1,'Previous attendee','old@example.org')",
);
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
const errors = [];
const pages = [];
async function open(width, height) {
  const p = await browser.newPage({
    viewport: { width, height },
    timezoneId: "Asia/Kolkata",
  });
  pages.push(p);
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  return p;
}
async function shot(page, name) {
  if (process.env.ES_SHOTS)
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  if (process.env.ES_SHOTS)
    await page.screenshot({
      path: join(process.env.ES_SHOTS, name + ".png"),
      fullPage: true,
    });
}
async function checkWidth(p) {
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
const feedCamera = (page, svg) =>
  page.addInitScript((source) => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 404;
        const img = new Image();
        img.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(source);
        await img.decode();
        const ctx = canvas.getContext("2d");
        const stream = canvas.captureStream(6);
        const timer = setInterval(() => {
          if (stream.active) ctx.drawImage(img, 0, 0, 404, 404);
          else clearInterval(timer);
        }, 120);
        return stream;
      },
    });
  }, svg);
async function signIn(page, role, key) {
  await page.locator("select[name=role]").selectOption(role);
  await page.getByLabel("Access key").fill(key);
  await click(page, "Sign in");
  await page.locator(".choose select").waitFor();
}
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/lib/chromium/chromium")
        ? "/usr/bin/chromium"
        : undefined),
    headless: true,
  });
  const admin = await open(1200, 880),
    phone = await open(360, 800),
    staff = await open(390, 844);
  await admin.goto(origin + "/staff");
  await admin
    .getByLabel("Activation code")
    .fill(db.prepare("SELECT setup_code FROM es_auth").get().setup_code);
  await click(admin, "Activate staff access");
  const keys = admin.locator(".key textarea");
  await expect(keys).toHaveCount(2);
  const [org, vol] = await Promise.all([
    keys.first().inputValue(),
    keys.last().inputValue(),
  ]);
  await click(admin, "I saved both keys");
  await signIn(admin, "organiser", org);
  await admin.locator(".choose select").selectOption("1");
  await expect(admin.locator("tbody")).toContainText("Previous attendee");
  await click(admin, "View pass");
  await expect(admin.locator("dialog .pass svg").first()).toBeVisible();
  await click(admin, "Close");
  await click(admin, "Create event");
  const time = (h) =>
    new Date(Date.now() + h * 3600000).toISOString().slice(0, 16);
  for (const [key, value] of Object.entries({
    title: "Campus robotics",
    capacity: "2",
    starts: time(48),
    deadline: time(24),
    description: "Build a classroom robot.",
  })) {
    await admin.locator("form [name=" + key + "]").fill(value);
  }
  await expect(admin.locator("form select[name=location] option")).toHaveText([
    "Choose a campus venue",
    "Outdoor Ground",
    "Indoor Auditorium 1",
    "Indoor Auditorium 2",
  ]);
  await admin
    .locator("form [name=location]")
    .selectOption("Indoor Auditorium 1");
  await click(admin, "Save draft");
  await admin.getByRole("button", { name: "Publish draft" }).waitFor();
  const id = await admin.locator(".choose select").inputValue();
  await phone.goto(origin + "/event/" + id);
  await expect(
    phone.getByRole("heading", { name: "Event not available" }),
  ).toBeVisible();
  await click(admin, "Publish draft");
  await admin.getByRole("button", { name: "Open check-in" }).waitFor();
  await phone.goto(origin);
  await expect(
    phone.locator(".event-card").filter({ hasText: "Campus robotics" }),
  ).toBeVisible();
  await shot(phone, "phonehome");
  await checkWidth(phone);
  await phone.getByLabel("Search events").fill("robotics");
  await expect(phone.getByLabel("Filter category")).toHaveCount(0);
  await expect(phone.locator(".event-card")).toHaveCount(1);
  await phone.getByRole("link", { name: "View Event" }).click();
  await phone.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await click(phone, "Copy event link");
  await expect(
    phone.getByRole("button", { name: "Link copied" }),
  ).toBeVisible();
  expect(await phone.evaluate(() => navigator.clipboard.readText())).toBe(
    origin + "/event/" + id,
  );
  await phone.getByRole("link", { name: "Register for Event" }).click();
  await phone.getByLabel("Name", { exact: true }).fill("Demo attendee");
  await phone.getByLabel("Email", { exact: true }).fill("demo@example.org");
  await click(phone, "Register");
  const code = await phone.locator(".pass code").textContent();
  expect(code).toMatch(/^[A-F0-9]{16}$/);
  await shot(phone, "pass");
  await checkWidth(phone);
  const svg = await phone
    .locator(".pass svg")
    .first()
    .evaluate((el) => new XMLSerializer().serializeToString(el));
  await phone.emulateMedia({ media: "print" });
  await expect(phone.locator(".masthead")).toBeHidden();
  await expect(phone.locator(".site-footer")).toBeHidden();
  await expect(phone.locator(".pass svg").first()).toBeVisible();
  await expect(phone.locator(".pass code")).toHaveText(code);
  const pdf = await phone.pdf({
    format: "A4",
    path: process.env.ES_SHOTS
      ? join(process.env.ES_SHOTS, "synthetic-pass.pdf")
      : undefined,
  });
  await phone.emulateMedia({ media: "screen" });
  expect(pdf.byteLength).toBeGreaterThan(5000);
  await phone.goto(origin + "/passes");
  await phone.reload();
  await phone.locator(".pass-list button").first().click();
  await expect(phone.locator(".pass code")).toHaveText(code);
  await feedCamera(staff, svg);
  await staff.goto(origin + "/staff");
  await signIn(staff, "volunteer", vol);
  await expect(staff.locator(".roster")).toHaveCount(0);
  await staff.locator(".choose select").selectOption(id);
  await expect(staff.locator(".scanner")).toContainText("Campus robotics");
  await click(staff, "Scan QR code");
  await expect(staff.locator(".verified")).toContainText("Demo attendee");
  await expect(staff.getByLabel("Registration ID")).toHaveValue(code);
  expect(db.prepare("select count(*) n from es_attendance").get().n).toBe(0);
  await shot(staff, "scanner");
  await checkWidth(staff);
  await click(staff, "Confirm check-in");
  await expect(staff.getByRole("status")).toContainText("Checked in");
  await staff.evaluate(() =>
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      value: async () => {
        throw new DOMException("Camera denied", "NotAllowedError");
      },
    }),
  );
  await click(staff, "Scan QR code");
  await expect(staff.getByRole("alert")).toContainText("Camera unavailable");
  await staff.getByLabel("Registration ID").fill(code.toLowerCase());
  await click(staff, "Verify pass");
  await expect(staff.getByRole("alert")).toContainText("Already checked in");
  await expect(
    staff.getByRole("button", { name: "Confirm check-in" }),
  ).toHaveCount(0);
  await click(admin, "Refresh");
  await expect(admin.locator(".metrics b")).toHaveText(["2", "1", "1", "1"]);
  await expect(admin.locator("tbody .stamp")).toContainText("IST");
  await shot(admin, "dashboard");
  await admin.getByLabel("Search participants").fill("other");
  await expect(admin.locator("tbody")).toContainText("No matching");
  const start = admin.waitForEvent("download");
  await admin.getByRole("link", { name: "Export CSV" }).click();
  const file = await start;
  expect(readFileSync(await file.path(), "utf8")).toContain(
    '"demo@example.org","' + code + '","Present"',
  );
  await admin.getByLabel("Search participants").fill(code);
  await click(admin, "View pass");
  await expect(admin.locator("dialog .pass code")).toHaveText(code);
  await click(admin, "Close");
  await staff.locator(".choose select").selectOption("1");
  await expect(staff.locator(".scanner")).toContainText(
    "Tech Innovation Summit",
  );
  await staff.getByLabel("Registration ID").fill(code);
  await click(staff, "Verify pass");
  await expect(staff.getByRole("alert")).toContainText(
    "Pass not found for this event",
  );
  await click(staff, "Sign out");
  await expect(staff.getByLabel("Access key")).toBeVisible();
  await staff.reload();
  await expect(staff.getByLabel("Access key")).toBeVisible();
  expect(db.prepare("select count(*) n from es_attendance").get().n).toBe(1);
  expect(db.prepare("select count(*) n from registrations").get().n).toBe(2);
  // Use the very same guest and device for a sample. Verify the previously
  // issued pass and recorded check-in survive the complete rehearsal.
  const previous = () =>
    db
      .prepare(
        "SELECT r.*, p.code, a.stamp,a.staff FROM registrations r JOIN es_passes p ON p.registration_id=r.id LEFT JOIN es_attendance a ON a.registration_id=r.id WHERE r.event_id>0 ORDER BY r.id",
      )
      .all();
  const prior = previous();
  const guest = phone;
  await guest.goto(origin + "/sample/codestorm-24-hour-hackathon");
  await expect(guest.locator(".preview-info")).toContainText(
    "100 seats available",
  );
  await checkWidth(guest);
  await shot(guest, "practice-poster");
  await click(guest, "Copy event link");
  await expect(
    guest.getByRole("button", { name: "Link copied" }),
  ).toBeVisible();
  expect(await guest.evaluate(() => navigator.clipboard.readText())).toBe(
    origin + "/event/codestorm-24-hour-hackathon",
  );
  await guest.getByRole("link", { name: "Register for Event" }).click();
  await expect(guest.locator("h1")).toHaveText(
    "Register for CodeStorm – 24 Hour Hackathon",
  );
  await expect(guest.locator("main")).not.toContainText("1970");
  await checkWidth(guest);
  await shot(guest, "practice-form");
  await guest.getByLabel("Name", { exact: true }).fill("Practice guest");
  await guest.getByLabel("Email", { exact: true }).fill("demo@example.org");
  await click(guest, "Register");
  await expect(guest.locator(".pass")).toContainText("ENTRY PASS");
  const practiceCode = await guest.locator(".pass code").innerText();
  expect(practiceCode).toMatch(/^[A-F0-9]{16}$/);
  expect(practiceCode).not.toBe(code);
  await shot(guest, "practice-pass");
  await checkWidth(guest);
  await guest.emulateMedia({ media: "print" });
  await expect(guest.locator(".pass .section-label")).toBeVisible();
  await expect(guest.locator(".pass svg").first()).toBeVisible();
  expect((await guest.pdf({ format: "A4" })).byteLength).toBeGreaterThan(5000);
  await guest.emulateMedia({ media: "screen" });
  await guest.goto(origin + "/passes");
  await guest.reload();
  await expect(guest.locator(".pass-list button")).toHaveCount(2);
  await guest
    .locator(".pass-list button")
    .filter({ hasText: "Campus robotics" })
    .click();
  await expect(guest.locator(".pass code")).toHaveText(code);
  await click(guest, "All passes");
  await guest
    .locator(".pass-list button")
    .filter({ hasText: "CodeStorm – 24 Hour Hackathon" })
    .click();
  await expect(guest.locator(".pass code")).toHaveText(practiceCode);
  const practiceSvg = await guest
    .locator(".pass svg")
    .first()
    .evaluate((el) => new XMLSerializer().serializeToString(el));
  const volunteer = await open(390, 844);
  await feedCamera(volunteer, practiceSvg);
  await volunteer.goto(origin + "/staff?role=volunteer&event=-307");
  await expect(volunteer.locator("select[name=role]")).toHaveValue("volunteer");
  await volunteer.getByLabel("Access key").fill(vol);
  await click(volunteer, "Sign in");
  await expect(volunteer.locator(".choose select")).toHaveValue("-307");
  await expect(volunteer.locator(".scanner")).toContainText(
    "CodeStorm – 24 Hour Hackathon",
  );
  await expect(volunteer.locator("main")).not.toContainText("1970");
  await expect(volunteer.locator(".roster")).toHaveCount(0);
  await expect(volunteer.locator(".metrics b")).toHaveText([
    "100",
    "1",
    "99",
    "0",
  ]);
  await volunteer.getByLabel("Registration ID").fill(code);
  await click(volunteer, "Verify pass");
  await expect(volunteer.getByRole("alert")).toContainText(
    "Pass not found for this event",
  );
  await admin.goto(origin + "/staff?event=-307");
  await expect(admin.locator(".choose select")).toHaveValue("-307");
  await expect(admin.locator("tbody")).toContainText("Practice guest");
  await click(volunteer, "Scan QR code");
  await expect(volunteer.locator(".verified")).toContainText("Practice guest");
  await expect(volunteer.getByLabel("Registration ID")).toHaveValue(
    practiceCode,
  );
  expect(db.prepare("SELECT count(*) n FROM es_attendance").get().n).toBe(1);
  await shot(volunteer, "practice-scanner");
  await checkWidth(volunteer);
  await click(volunteer, "Confirm check-in");
  await expect(volunteer.getByRole("status")).toContainText("Checked in");
  await expect(volunteer.locator(".metrics b")).toHaveText([
    "100",
    "1",
    "99",
    "1",
  ]);
  await click(volunteer, "Scan QR code");
  await expect(volunteer.getByRole("alert")).toContainText(
    "Already checked in",
  );
  await expect(
    volunteer.getByRole("button", { name: "Confirm check-in" }),
  ).toHaveCount(0);
  await click(admin, "Refresh");
  await expect(admin.locator(".metrics b")).toHaveText(["100", "1", "99", "1"]);
  await expect(admin.locator("tbody .stamp")).toContainText("IST");
  await shot(admin, "practice-roster");
  await click(admin, "View pass");
  await expect(admin.locator("dialog .pass code")).toHaveText(practiceCode);
  await expect(admin.locator("dialog .pass")).toContainText("ENTRY PASS");
  await click(admin, "Close");
  const practiceExport = admin.waitForEvent("download");
  await admin.getByRole("link", { name: "Export CSV" }).click();
  const exported = await practiceExport;
  expect(exported.suggestedFilename()).toBe(
    "attendance-codestorm-24-hour-hackathon.csv",
  );
  const practiceCsv = readFileSync(await exported.path(), "utf8");
  expect(practiceCsv).toContain(
    '"demo@example.org","' + practiceCode + '","Present"',
  );
  expect(practiceCsv).not.toContain(code);
  expect(db.prepare("SELECT count(*) n FROM es_attendance").get().n).toBe(2);
  expect(previous()).toEqual(prior);
  console.log(
    "PASS: campus guest registration, same-device old pass, printable QR, simulated mobile camera, wrong event rejection, manual verification, single check-in, event roster and CSV, unchanged original data.",
  );
  expect(errors).toEqual([]);
  console.log(
    "PASS: legacy pass, activate, draft, publish, search, register, QR, print, browser storage, simulated camera, attendance, manual duplicate, dashboard, CSV and logout.",
  );
} catch (e) {
  if (process.env.ES_SHOTS)
    for (const [i, page] of pages.entries())
      await shot(page, "failed" + i).catch(() => {});
  console.error("Browser errors", errors);
  throw e;
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  db.close();
}
