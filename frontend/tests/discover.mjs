// Browser coverage against a throwaway, local instance. No production data or network.
import { chromium, expect } from "@playwright/test";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { createApp } from "../server.mjs";
import { categories } from "../src/catalog.js";
const { server, db } = createApp(":memory:");
const day = 86400000,
  now = Date.now();
db.prepare(
  "UPDATE es_events SET starts=? + id * ?, deadline=? WHERE id<=3",
).run(now + 8 * day, day, now + 4 * day);
db.prepare("UPDATE es_events SET deadline=1 WHERE id=3").run();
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
    viewport: { width: 1440, height: 900 },
    timezoneId: "Asia/Kolkata",
    reducedMotion: "reduce",
  });
  const failures = [];
  p.on("pageerror", (e) => failures.push(e.message));
  p.on("response", (r) => {
    if (r.status() >= 400) failures.push(r.url());
  });
  p.setDefaultTimeout(6500);
  await p.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
  );
  const button = (name) => p.getByRole("button", { name, exact: true });
  const topics = p.locator(".topics");
  const navigate = (name) =>
    topics.getByRole("link", { name, exact: true }).click();
  const title = p.locator("h1");
  const cards = p.locator(".event-card");
  const fit = async () => {
    await p.evaluate(() => document.fonts.ready);
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1);
  };
  await p.goto(origin);
  await expect(title).toHaveText("Tech Innovation Summit");
  await expect(cards).toHaveCount(3);
  await button("Next featured event").click();
  await expect(title).toHaveText("Creative Design Workshop");
  await p.locator(".spotlight .like").click();
  await expect(cards.nth(1).locator(".like")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button("Previous featured event").click();
  await expect(title).toHaveText("Tech Innovation Summit");
  await p.locator('.quick-links [href="/saved"]').click();
  await p.reload();
  await expect(title).toHaveText("Saved events");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Creative Design Workshop");
  const search = p.getByLabel("Search events", { exact: true });
  await search.fill("Chennai");
  await expect(p.getByText("No events match these filters")).toBeVisible();
  expect(new URL(p.url()).pathname).toBe("/saved");
  await button("Clear search").click();
  await cards.locator(".like").click();
  await expect(p.getByText("No saved events yet")).toBeVisible();
  await navigate("Home");
  await expect(button("All locations")).toHaveCount(0);
  await expect(topics.locator('a[href="/events"]')).toHaveCount(0);
  await expect(p.locator(".result-summary")).toContainText("22");
  await expect(p.locator("body")).not.toContainText(
    /Bangalore|Chennai|Coimbatore|Sample|Practice/i,
  );
  await search.fill("Outdoor Ground");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Tech Innovation Summit");
  await p.locator(".clear").click();
  await expect(cards).toHaveCount(3);
  await button("Open for registration").click();
  await expect(cards).toHaveCount(2);
  await p.getByLabel("Sort events").selectOption("name");
  await expect(cards.first()).toContainText("Creative Design Workshop");
  const titles = await p.locator(".mixed-gallery h3").allTextContents();
  expect(titles.length).toBe(21);
  expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
  await search.fill("conference Outdoor Ground");
  await expect(cards).toHaveCount(1);
  await cards.locator("h3 a").click();
  await expect(
    p.getByRole("link", { name: "Register for Event" }),
  ).toHaveAttribute("href", "/register/1");
  await p.getByRole("link", { name: "Back to events" }).click();
  await expect(search).toHaveValue("conference Outdoor Ground");
  await button("More").click();
  await expect(p.locator('[href="/technology"],[href="/other"]')).toHaveCount(
    0,
  );
  await p.locator(".more").getByRole("link", { name: "Competitions" }).click();
  await expect(title).toHaveText("Competitions");
  await expect(p.locator(".sample-card")).toHaveCount(2);
  await expect(cards).toHaveCount(0);
  await p.goto(origin + "/seminars");
  await expect(p.locator(".sample-card")).toHaveCount(3);
  await expect(cards).toHaveCount(0);

  // Only this in-memory database has these events.
  const add = db.prepare(
    "INSERT INTO es_events(title,category,location,starts,deadline,capacity,description,published) VALUES(?,?,'Auditorium',?,?,100,'Interactive session',?)",
  );
  add.run("Guest lecture", "Seminar", now + 50 * day, now + 4 * day, 1);
  add.run("Private draft", "Seminar", now + 7 * day, now + 2 * day, 0);
  add.run("Past lecture", "Seminar", now - day, now - 2 * day, 1);
  add.run("App sprint", "Hackathon", now + 7 * day, now + day, 1);
  add.run("College quiz", "Competition", now + 65 * day, now + 4 * day, 1);
  const expected = {
    seminars: "Guest lecture",
    hackathons: "App sprint",
    competitions: "College quiz",
    workshops: "Creative Design Workshop",
    conferences: "Tech Innovation Summit",
    business: "Startup Connect 2027",
  };
  await p.setViewportSize({ width: 390, height: 844 });
  for (const { label, slug } of categories) {
    await p.goto(origin + "/" + slug);
    await expect(title).toHaveText(label);
    await expect(p.getByLabel("Filter category")).toHaveCount(0);
    await expect(button("All locations")).toHaveCount(0);
    if (expected[slug]) {
      await expect(cards).toHaveCount(1);
      await expect(cards).toContainText(expected[slug]);
    } else await expect(cards).toHaveCount(0);
    await expect(p.locator(".no-results")).toHaveCount(0);
    await expect(p.locator(".sample-card")).toHaveCount(
      ["hackathons", "competitions"].includes(slug) ? 2 : 3,
    );
    await fit();
    expect(
      await p.locator(".intro-banner img").evaluate(async (i) => {
        await i.decode();
        return i.naturalWidth > 0;
      }),
    ).toBeTruthy();
    await expect
      .poll(() =>
        topics.locator('[aria-current="page"],.selected').evaluate((el) => {
          const box = el.getBoundingClientRect(),
            bounds = el.parentElement.getBoundingClientRect();
          return box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
        }),
      )
      .toBeTruthy();
  }
  await button("Menu").click();
  await p
    .locator(".drawer")
    .getByRole("link", { name: "Seminars", exact: true })
    .click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Guest lecture");
  await navigate("Home");
  await expect(cards).toHaveCount(6);
  await p.getByLabel("Filter by month").selectOption({ index: 1 });
  await expect.poll(() => cards.count()).toBeLessThan(6);
  await p.reload();
  await expect(p.locator(".result-summary")).toBeVisible();
  expect(await cards.count()).toBeLessThan(6);
  await navigate("Home");
  for (const width of [320, 360, 390, 430, 768, 881, 900, 1024, 1440]) {
    await p.setViewportSize({ width, height: 840 });
    await fit();
    if (width <= 430) {
      await expect(search).toHaveAttribute("placeholder", /^Search events/);
      await expect
        .poll(() =>
          topics
            .locator('[href="/hackathons"]')
            .evaluate(
              (el) =>
                el.getBoundingClientRect().right <=
                el.parentElement.getBoundingClientRect().right + 1,
            ),
        )
        .toBeTruthy();
    }
    await navigate("Hackathons");
    await expect(title).toHaveText("Hackathons");
    await expect(cards).toHaveCount(1);
    await expect(cards).toContainText("App sprint");
    await fit();
    await navigate("Home");
    await expect(cards).toHaveCount(6);
  }
  expect(failures).toEqual([]);
  console.log(
    "PASS: featured events, saved list, category links, search, filters, draft and past event exclusion, navigation and layouts at 320–1440 px.",
  );
} finally {
  await browser?.close();
  server.close();
  db.close();
}
