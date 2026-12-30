// Isolated browser acceptance checks. Test only on a private in-memory copy.
import { chromium, expect } from "@playwright/test";
import { once } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { createApp } from "../server.mjs";
import { categories } from "../src/catalog.js";
import { samples } from "../src/samples.js";
const { server, db } = createApp(":memory:");
const day = 86400000;
db.prepare("UPDATE es_events SET starts=?+id*?,deadline=?").run(
  Date.now() + day * 5,
  day,
  Date.now() + day,
);
db.exec(`INSERT INTO registrations(id,event_id,name,email) VALUES(71,1,'Existing guest','example@example.org');
INSERT INTO es_passes(registration_id,code) VALUES(71,'0123456789ABCDEF');
INSERT INTO es_attendance(registration_id,stamp,staff) VALUES(71,1234,'volunteer');`);
const snapshot = () =>
  [
    "es_events",
    "registrations",
    "es_passes",
    "es_attendance",
    "es_user_passes",
  ].map((table) => db.prepare("SELECT * FROM " + table).all());
const before = snapshot();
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
  });
  const p = await browser.newPage({
    viewport: { width: 1280, height: 890 },
    timezoneId: "Asia/Kolkata",
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  const errors = [];
  p.setDefaultTimeout(7000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.route("**/*", (r) => {
    const req = r.request();
    if (new URL(req.url()).origin !== origin || req.method() !== "GET") {
      errors.push(req.method() + " " + req.url());
      return r.abort();
    }
    return r.continue();
  });
  const cards = p.locator(".sample-card"),
    real = p.locator(".event-card");
  const go = (path) => p.goto(origin + path);
  const fit = async () =>
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const link = (name) => p.getByRole("link", { name, exact: true });
  const pass = JSON.stringify([
    {
      name: "Existing guest",
      event: 1,
      id: "0123456789ABCDEF",
      location: "Chennai",
    },
    {
      name: "Existing guest",
      event: -107,
      id: "0123456789ABCDE0",
      title: "Midnight Build",
      date: "Practice check-in",
      location: "Chennai",
    },
  ]);
  await go("/");
  await p.evaluate(
    (value) => localStorage.setItem("eventsphere.passes.v1", value),
    pass,
  );
  await expect(real).toHaveCount(3);
  await expect(p.locator(".result-summary")).toContainText("Events");
  await expect(cards).toHaveCount(19);
  await expect(real).toHaveCount(3);
  await expect(real.first()).toContainText("119 seats available");
  expect(new Set(samples.map((s) => s.id)).size).toBe(19);
  expect(samples.every((s) => s.id.startsWith("sample:"))).toBeTruthy();
  const assets = new Set();
  for (const c of categories) {
    const group = samples.filter((s) => s.category === c.key);
    expect(group).toHaveLength(
      ["Hackathon", "Competition"].includes(c.key) ? 2 : 3,
    );
    await go("/" + c.slug);
    await expect(cards).toHaveCount(group.length);
    await expect(cards.locator("h3")).toHaveText(group.map((s) => s.title));
    for (const item of group) {
      const card = p.locator("#preview-" + item.slug);
      await expect(card.locator("a")).toHaveAttribute(
        "href",
        "/event/" + item.slug,
      );
      const img = await card.locator("img").evaluate(async (el) => {
        await el.decode();
        return [el.naturalWidth, el.naturalHeight, el.src];
      });
      expect(img.slice(0, 2)).toEqual([480, 600]);
      assets.add(img[2]);
    }
  }
  expect(assets.size).toBe(19);
  for (const [index, s] of samples.entries()) {
    if (index === 9) await p.setViewportSize({ width: 320, height: 740 });
    if (index === 18) await p.setViewportSize({ width: 768, height: 948 });
    await go("/sample/" + s.slug);
    await expect(p.locator("h1")).toHaveText(s.title);
    await expect(p).toHaveURL(origin + "/event/" + s.slug);
    await expect(p.locator(".preview-info")).toContainText(
      "Date to be announced",
    );
    await expect(p.locator(".event-meta")).toContainText(s.location);
    await expect(p.locator("body")).not.toContainText(
      /sample|practice|fictional event|Bangalore|Chennai|Coimbatore/i,
    );
    await expect(link("Register for Event")).toHaveAttribute(
      "href",
      "/register/" + s.slug,
    );
    await expect(p.locator(".preview-info")).toContainText(
      "100 seats available",
    );
    await expect(p.locator("form,.pass")).toHaveCount(0);
    const art = await p.locator(".sample-cover img").evaluate(async (el) => {
      await el.decode();
      return [el.naturalWidth, el.naturalHeight, el.src];
    });
    expect(art.slice(0, 2)).toEqual([880, 1100]);
    assets.add(art[2]);
    await expect(link("Download poster")).toHaveAttribute(
      "href",
      new URL(art[2]).pathname,
    );
    await fit();
  }
  expect(assets.size).toBe(38);
  await p.setViewportSize({ width: 390, height: 844 });
  await go("/hackathons");
  await expect(cards).toHaveCount(2);
  await btn("Next poster").click();
  await expect
    .poll(() => p.locator(".sample-grid").evaluate((el) => el.scrollLeft))
    .toBeGreaterThan(150);
  await p.locator("#preview-hardware-hackathon a").click();
  await expect(p.locator("h1")).toHaveText("Hardware Hackathon");
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    link("Download poster").click(),
  ]);
  expect(download.suggestedFilename()).toBe(
    "EventSphere-hardware-hackathon.jpg",
  );
  expect(
    readFileSync(await download.path()).equals(
      readFileSync("src/posters/hardware-hackathon.jpg"),
    ),
  ).toBeTruthy();
  await btn("Save Hardware Hackathon").click();
  await link("Back to events").click();
  await expect(cards).toHaveCount(2);
  await expect(btn("Unsave Hardware Hackathon")).toBeInViewport();
  await go("/saved");
  await expect(cards).toHaveCount(1);
  await expect(cards.locator("h3")).toHaveText("Hardware Hackathon");
  await go("/events?q=figma");
  await expect(cards).toHaveCount(1);
  await expect(cards.locator("h3")).toHaveText("UI/UX Design with Figma");
  await go("/events?city=Chennai");
  await expect(p).toHaveURL(origin + "/");
  await expect(cards).toHaveCount(19);
  await expect(real).toHaveCount(3);
  await go("/events?open=1");
  await expect(real).toHaveCount(3);
  await expect(cards).toHaveCount(19);
  await go("/sample/unknown/register");
  await expect(p.getByText("Event not available")).toBeVisible();
  await go("/sample/hardware-hackathon/register");
  await expect(p).toHaveURL(origin + "/register/hardware-hackathon");
  await expect(p.locator("form")).toHaveCount(1);
  await expect(p.locator("main")).toContainText("Outdoor Ground");
  await expect(p.locator("main")).not.toContainText(/Practice|Sample/i);
  for (const path of [
    "/event/midnight-build",
    "/register/-107",
    "/register/futsal-fever",
    "/sample/pixel-jam/register",
  ]) {
    await go(path);
    await expect(p.locator("main h1")).toHaveText("Registration closed");
    await expect(p.locator("form")).toHaveCount(0);
    await expect(p.locator('main a[href="/passes"]')).toHaveCount(1);
  }
  for (const path of ["/technology", "/other"]) {
    await go(path);
    await expect(p).toHaveURL(origin + "/#events");
    await expect(p.locator(".result-summary")).toContainText("22");
  }
  await go("/passes");
  await p.locator(".pass-list button").first().click();
  await expect(p.locator(".pass code")).toHaveText("0123456789ABCDEF");
  await expect(p.locator(".pass svg").first()).toBeVisible();
  await expect(p.locator(".pass")).toContainText("Outdoor Ground");
  await btn("All passes").click();
  await expect(p.locator(".pass-list")).not.toContainText("Practice");
  await p.locator(".pass-list button").nth(1).click();
  await expect(p.locator(".pass code")).toHaveText("0123456789ABCDE0");
  await expect(p.locator(".pass h2")).toHaveText("Midnight Build");
  await expect(p.locator(".pass")).toContainText("Indoor Auditorium 2");
  await expect(p.locator(".pass")).toContainText("Date to be announced");
  expect(
    await p.evaluate(() => localStorage.getItem("eventsphere.passes.v1")),
  ).toBe(pass);
  expect(snapshot()).toEqual(before);
  expect(errors).toEqual([]);
  console.log(
    "PASS: 19 events across 7 categories, all 38 poster assets, download, mobile navigation, saved events, searches, campus registration links, unchanged registrations, passes, attendance and local pass.",
  );
} finally {
  await browser?.close();
  server.close();
  db.close();
}
