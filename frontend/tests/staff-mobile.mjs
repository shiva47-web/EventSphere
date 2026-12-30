// Verify key handling with a disposable database and synthetic keys only.
import { chromium, expect } from "@playwright/test";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createApp } from "../server.mjs";
const { db, server } = createApp(":memory:");
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/lib/chromium/chromium")
        ? "/usr/bin/chromium"
        : undefined),
    headless: true,
  });
  const p = await browser.newPage({
    viewport: { width: 360, height: 790 },
    hasTouch: true,
    isMobile: true,
  });
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  p.setDefaultTimeout(4500);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const tap = async (name) => button(name).tap();
  await p.goto(origin + "/staff");
  const activation = db
    .prepare("SELECT setup_code FROM es_auth")
    .get().setup_code;
  await p.locator("[name=setup]").fill(activation);
  await tap("Activate staff access");
  const keys = p.locator(".key textarea");
  await expect(keys).toHaveCount(2);
  const [organiser, volunteer] = await Promise.all([
    keys.first().inputValue(),
    keys.last().inputValue(),
  ]);
  expect(organiser.length).toBe(40);
  expect(volunteer.length).toBe(40);
  for (const width of [320, 360, 390, 412, 768]) {
    await p.setViewportSize({ width, height: 790 });
    const ok = await keys.evaluateAll((nodes) =>
      nodes.every(
        (e) =>
          e.scrollWidth <= e.clientWidth + 1 &&
          e.scrollHeight <= e.clientHeight + 1,
      ),
    );
    expect(ok, "full key must be visible at width " + width).toBe(true);
  }
  await p.context().grantPermissions(["clipboard-write", "clipboard-read"]);
  await tap("Copy Volunteer key");
  expect(
    (await p.evaluate(() => navigator.clipboard.readText())) === volunteer,
  ).toBe(true);
  await tap("I saved both keys");
  const role = p.locator("[name=role]");
  await expect(role).toHaveValue("");
  await p.setViewportSize({ width: 360, height: 800 });
  await p.goto(origin + "/staff?role=volunteer");
  await expect(role).toHaveValue("volunteer");
  const entry = p.locator("[name=password]");
  const hint = p.locator("#key-count");
  const review = p.locator("#staff-review");
  const error = p.getByRole("alert");
  let logins = 0;
  p.on("request", (r) => {
    if (r.url() === origin + "/api/login") logins++;
  });
  for (const [value, problem] of [
    [volunteer.slice(0, 33), "33"],
    [activation, "activation code"],
    ["O" + volunteer.slice(1), "Only 0"],
    [volunteer.slice(0, 16), "registration ID"],
  ]) {
    await entry.fill(value);
    await tap("Sign in");
    await expect(error).toContainText(problem);
  }
  expect(logins).toBe(0);
  await entry.fill(organiser);
  await tap("Sign in");
  await expect(error).toContainText("selected role");
  const typed = volunteer.toLowerCase();
  await entry.fill(typed.slice(0, 20) + " \u200b" + typed.slice(20));
  await expect(hint).toHaveText("40 / 40 characters");
  await tap("Show key");
  await expect(review).toBeVisible();
  expect((await review.innerText()) === typed).toBe(true);
  expect(await review.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(
    true,
  );
  await tap("Hide key");
  await expect(review).toHaveText("");
  await tap("Sign in");
  await expect(
    p.getByRole("heading", { name: "Volunteer check-in" }),
  ).toBeVisible();
  await expect(p.locator(".roster")).toHaveCount(0);
  await tap("Sign out");
  await p.goto(origin + "/staff?role=organiser");
  await expect(role).toHaveValue("organiser");
  await entry.fill(organiser);
  await tap("Sign in");
  await expect(
    p.getByRole("heading", { name: "Organiser dashboard" }),
  ).toBeVisible();
  expect(logins).toBe(3);
  console.log(
    "PASS: full keys at 320–768 px, clipboard, role links, local format checks, hide/show, role separation, pasted volunteer login, organiser login.",
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
  db.close();
}
