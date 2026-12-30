import { samples } from "../src/samples.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
const read = (path) => readFileSync(path, "utf8");
test("Pages Worker on local Cloudflare D1: legacy rows, migration, staff roles, QR, racing requests, CSV and logout", async (t) => {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      scriptPath: "./dist/_worker.js",
      d1Databases: ["DB"],
      compatibilityDate: "2026-06-01",
      host: "127.0.0.1",
      cf: false,
    }),
  );
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  const run = async (path) =>
    db.batch(
      read(path)
        .replace(/^--.*$/gm, "")
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s)),
    );
  const records = async () =>
    (await db.prepare("select * from registrations order by id").all()).results;
  const passes = async () =>
    (await db.prepare("select * from es_passes order by registration_id").all())
      .results;
  await run("tests/fixture.sql");
  await db
    .prepare(
      "INSERT INTO registrations(id,event_id,name,email) VALUES (12,1,'Asha','asha@example.org'), (20,2,'Sam','sam@example.org'),(81,3,'Ravi','ravi@example.org')",
    )
    .run();
  const before = await records();
  const pre = await run("safeguards/preflight.sql");
  assert.deepEqual(pre.at(-1).results[0], {
    total: 3,
    unexpected_rows: 0,
    duplicate_groups: 0,
  });
  await run("safeguards/snapshot.sql");
  assert.deepEqual((await run("safeguards/compare.sql"))[0].results[0], {
    original_count: 3,
    current_count: 3,
    missing_or_changed: 0,
  });
  await assert.rejects(run("safeguards/snapshot.sql"));
  await run("migrations/001-upgrade.sql");
  await run("migrations/002-accounts.sql");
  const originalPasses = await passes();
  const coverage = async () =>
    (await run("safeguards/coverage.sql"))[0].results[0];
  assert.deepEqual(await coverage(), {
    missing_events: 0,
    missing_passes: 0,
    orphaned_passes: 0,
  });
  assert.equal(originalPasses.length, 3);
  await run("migrations/001-upgrade.sql");
  await run("migrations/002-accounts.sql");
  assert.deepEqual(await records(), before);
  assert.deepEqual(await passes(), originalPasses);
  await db
    .prepare("UPDATE es_events SET starts=?,deadline=?")
    .bind(Date.now() + 86400000, Date.now() + 3600000)
    .run();
  const origin = "https://test.example";
  async function hit(path, body, cookie = "", expected = 200, from = origin) {
    const response = await mf.dispatchFetch(origin + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", cookie, Origin: from },
      body: body ? JSON.stringify(body) : undefined,
    });
    const content = await response.text();
    if (expected)
      assert.equal(
        response.status,
        expected,
        path + " " + content.slice(0, 150),
      );
    assert.match(response.headers.get("cache-control"), /no-store/);
    const header = response.headers.get("set-cookie") || "";
    if (path === "login" && response.status === 200)
      for (const check of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"])
        assert.ok(header.includes(check));
    return {
      status: response.status,
      body:
        content.startsWith("{") || content.startsWith("[")
          ? JSON.parse(content)
          : content,
      cookie: header.split(";")[0],
    };
  }
  assert.deepEqual(
    (await hit("availability")).body.map((e) => e.seats),
    [119, 44, 79],
  );
  const setup = (await db.prepare("SELECT setup_code FROM es_auth").first())
    .setup_code;
  await hit("activate", { setup: "fake" }, "", 403);
  const keys = (await hit("activate", { setup }, "", 200)).body;
  await hit("activate", { setup }, "", 403);
  await hit("login", { role: "organiser", password: keys.volunteer }, "", 401);
  const org = (
    await hit("login", { role: "organiser", password: keys.organiser })
  ).cookie;
  const vol = (
    await hit("login", { role: "volunteer", password: keys.volunteer })
  ).cookie;
  await hit("roster?event=1", null, "", 401);
  await hit("roster?event=1", null, vol, 403);
  await hit("export?event=1", null, vol, 403);
  assert.equal(
    (await hit("events")).body.find((e) => e.id === 1).category,
    "Conference",
  );
  assert.equal(
    (await db.prepare("SELECT category FROM es_events WHERE id=1").first())
      .category,
    "Technology",
  );
  for (const category of ["Technology", "Other"])
    await hit(
      "create",
      {
        title: "Retired",
        category,
        starts: Date.now() + 500000,
        deadline: Date.now() + 300000,
        capacity: 10,
        location: "Indoor Auditorium 1",
        description: "Inactive test",
      },
      org,
      400,
    );
  const old = (await hit("roster?event=1", null, org)).body[0];
  assert.equal(old.id, originalPasses[0].code);
  assert.equal(old.name, "Asha");
  const oldSignup = { name: "Test", eventId: 1, email: " ASHA@EXAMPLE.ORG " };
  const duplicate = await hit("registrations", oldSignup, "", 409);
  assert.ok(!JSON.stringify(duplicate.body).includes(old.id));
  const secretEvent = {
    title: "Robotics lab",
    category: "Workshop",
    location: "Indoor Auditorium 2",
    capacity: 2,
    description: "Try things",
    starts: Date.now() + 86400000,
    deadline: Date.now() + 3600000,
    publish: false,
  };
  await hit("create", secretEvent, vol, 403);
  await hit("create", { ...secretEvent, location: "Bangalore" }, org, 400);
  assert.deepEqual(
    (await hit("events")).body.map((e) => e.location),
    ["Outdoor Ground", "Indoor Auditorium 1", "Indoor Auditorium 2"],
  );
  await hit("create", secretEvent, org, 403, "https://elsewhere.example");
  await hit("create", { ...secretEvent, deadline: 1 }, org, 400);
  const event = (await hit("create", secretEvent, org, 201)).body.id;
  assert.ok(event > 3);
  for (const category of ["Seminar", "Competition"]) {
    const added = await hit(
      "create",
      { ...secretEvent, title: category + " example", category, publish: true },
      org,
      201,
    );
    assert.equal(
      (await hit("events")).body.find((e) => e.id === added.body.id)?.category,
      category,
    );
  }
  assert.ok(!(await hit("events")).body.some((e) => e.id === event));
  assert.ok(
    !(await hit("staff/events", null, vol)).body.some((e) => e.id === event),
  );
  const attendee = {
    eventId: event,
    name: "=SUM(A1,A2)",
    email: "one@example.org",
  };
  await hit("registrations", attendee, "", 404);
  await hit("publish", { event }, vol, 403);
  await hit("publish", { event }, org);
  const signup = (await hit("registrations", attendee, "", 201)).body.pass;
  assert.match(signup.id, /^[A-F0-9]{16}$/);
  assert.equal(
    (await hit("events")).body.find((e) => e.id === event).booked,
    1,
  );
  const last = await Promise.all(
    ["a", "b"].map((k) =>
      hit("registrations", { ...attendee, email: k + "@example.org" }, "", 0),
    ),
  );
  assert.deepEqual(last.map((r) => r.status).sort(), [201, 409]);
  assert.notEqual(last.find((r) => r.status === 201).body.pass.id, signup.id);
  await hit(
    "registrations",
    { ...attendee, email: "extra@example.org" },
    "",
    409,
  );
  const ticket = { event, id: signup.id };
  await hit("verify", { event: 1, id: signup.id }, vol, 404);
  await hit("verify", { event, id: "FFFFFFFFFFFFFFFF" }, vol, 404);
  await hit("checkin", ticket, "", 401);
  await hit("verify", ticket, vol);
  assert.equal(
    (await hit("staff/events", null, org)).body.find((e) => e.id === event)
      .attended,
    0,
  );
  const checkins = await Promise.all(
    [vol, org].map((session) => hit("checkin", ticket, session, 0)),
  );
  assert.deepEqual(checkins.map((r) => r.status).sort(), [200, 409]);
  await hit("verify", ticket, vol, 409);
  assert.equal(
    (await hit("staff/events", null, org)).body.find((e) => e.id === event)
      .attended,
    1,
  );
  const csv = (await hit("export?event=" + event, null, org)).body;
  assert.ok(csv.includes("'=SUM(A1,A2)"));
  assert.ok(
    csv.includes('"Present"') &&
      csv.includes('"Absent"') &&
      !csv.includes("asha@"),
  );
  await hit("checkin", { event: 1, id: old.id }, vol);
  await db
    .prepare(
      "insert into registrations(event_id,name,email) values(1,'In flight','late@example.org')",
    )
    .run();
  assert.equal((await coverage()).missing_passes, 1);
  assert.ok(
    (await hit("roster?event=1", null, org)).body.every(
      (row) => row.id.length === 16,
    ),
  );
  await db.prepare("UPDATE es_events SET deadline=1 WHERE id=2").run();
  await hit("registrations", { ...attendee, eventId: 2 }, "", 400);
  await run("migrations/001-upgrade.sql");
  await run("migrations/002-accounts.sql");
  assert.deepEqual((await records()).slice(0, 3), before);
  assert.deepEqual((await passes()).slice(0, 3), originalPasses);
  assert.equal(
    (await hit("staff/events", null, org)).body.find((e) => e.id === 1)
      .attended,
    1,
  );
  assert.equal((await hit("session")).body.pending, false);
  assert.equal((await records()).length, (await passes()).length);
  assert.deepEqual(await coverage(), {
    missing_events: 0,
    missing_passes: 0,
    orphaned_passes: 0,
  });
  assert.deepEqual((await run("safeguards/compare.sql"))[0].results[0], {
    original_count: 3,
    current_count: 6,
    missing_or_changed: 0,
  });
  // Snapshot all earlier data after exercising the original workflows.
  const live = async () =>
    (
      await db
        .prepare(
          "SELECT r.*,p.code,a.stamp,a.staff FROM registrations r LEFT JOIN es_passes p ON p.registration_id=r.id LEFT JOIN es_attendance a ON a.registration_id=r.id WHERE r.event_id>0 ORDER BY r.id",
        )
        .all()
    ).results;
  const preserved = await live();
  const realListings = (await hit("events")).body;
  const realTotals = (await hit("staff/events", null, org)).body;
  const initial = (await hit("events?samples=1")).body.filter((e) => e.sample);
  assert.equal(initial.length, 19);
  assert.equal(
    initial.find((e) => e.sample === "codestorm-24-hour-hackathon").id,
    -307,
  );
  assert.equal(
    initial.every(
      (e) => e.capacity === 100 && e.booked === 0 && !("attended" in e),
    ),
    true,
  );
  await hit("roster?event=-307", null, vol, 403);
  assert.deepEqual((await hit("roster?event=-307", null, org)).body, []);
  const testEntry = {
    name: "Sample guest",
    email: "asha@example.org",
    eventId: -307,
    sample: "codestorm-24-hour-hackathon",
  };
  for (const invalid of [
    { eventId: -9999 },
    { eventId: 0 },
    { eventId: 1 },
    { eventId: -308 },
    { sample: undefined },
    { sample: "unknown" },
  ])
    await hit("registrations", { ...testEntry, ...invalid }, "", 400);
  assert.equal(
    (await db.prepare("SELECT count(*) n FROM es_events WHERE id<0").first()).n,
    0,
  );
  // The first two submissions can race before a sample exists. Only one
  // registration may be issued for the same normalised email address.
  const firstWave = await Promise.all(
    [testEntry.email, "  ASHA@EXAMPLE.ORG "].map((email) =>
      hit("registrations", { ...testEntry, email }, "", 0),
    ),
  );
  assert.deepEqual(firstWave.map((r) => r.status).sort(), [201, 409]);
  const firstPass = firstWave.find((r) => r.status === 201).body.pass;
  const codes = new Set();
  for (const s of samples) {
    const entry = { ...testEntry, eventId: s.eventId, sample: s.slug };
    const pass =
      s.eventId === -307
        ? firstPass
        : (await hit("registrations", entry, "", 201)).body.pass;
    assert.equal(pass.event, s.eventId);
    assert.match(pass.id, /^[A-F0-9]{16}$/);
    codes.add(pass.id);
    await hit("verify", { event: s.eventId, id: pass.id }, vol);
    await hit("checkin", { event: 1, id: pass.id }, vol, 404);
  }
  assert.equal(codes.size, 19);
  const practiceRoster = (await hit("roster?event=-307", null, org)).body;
  assert.equal(practiceRoster.length, 1);
  const practiceTicket = { event: -307, id: practiceRoster[0].id };
  const retry = await hit(
    "registrations",
    { ...testEntry, email: " ASHA@EXAMPLE.ORG " },
    "",
    409,
  );
  assert.equal(JSON.stringify(retry.body).includes(practiceTicket.id), false);
  await hit("checkin", { event: -308, id: practiceTicket.id }, vol, 404);
  await hit("checkin", { event: -307, id: old.id }, org, 404);
  await hit("checkin", practiceTicket, "", 401);
  const totals = async () =>
    (await hit("staff/events?samples=1", null, vol)).body.filter(
      (e) => e.sample,
    );
  assert.ok((await totals()).every((e) => e.booked === 1 && e.attended === 0));
  const race = await Promise.all(
    [org, vol].map((c) => hit("checkin", practiceTicket, c, 0)),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  await hit("verify", practiceTicket, vol, 409);
  assert.equal(
    (await totals()).reduce((n, e) => n + e.attended, 0),
    1,
  );
  assert.match((await hit("export?event=-307", null, org)).body, /"Present"/);
  await hit("export?event=-307", null, vol, 403);
  await db.prepare("UPDATE es_events SET capacity=2 WHERE id=-307").run();
  const finalSpot = await Promise.all(
    ["one", "two"].map((v) =>
      hit("registrations", { ...testEntry, email: v + "@example.com" }, "", 0),
    ),
  );
  assert.deepEqual(finalSpot.map((r) => r.status).sort(), [201, 409]);
  const full = (await hit("events?samples=1")).body.find((e) => e.id === -307);
  assert.equal(full.booked, 2);
  assert.equal(full.capacity, 2);
  assert.deepEqual((await hit("events")).body, realListings);
  assert.deepEqual((await hit("staff/events", null, org)).body, realTotals);
  assert.deepEqual(await live(), preserved);
  assert.deepEqual(await coverage(), {
    missing_events: 0,
    missing_passes: 0,
    orphaned_passes: 0,
  });
  assert.equal(
    (await run("safeguards/compare.sql"))[0].results[0].missing_or_changed,
    0,
  );
  // Recreate an already-issued signed-up pass from the previous deployment.
  // It must not become a ticket for the replacement at the same catalogue position.
  await db.batch([
    db.prepare(
      "INSERT INTO es_events(id,title,category,location,starts,deadline,capacity,description,published) VALUES(-107,'Midnight Build','Hackathon','Indoor Auditorium 2',0,0,100,'eventsphere:sample:midnight-build',1)",
    ),
    db.prepare(
      "INSERT INTO registrations(event_id,name,email) VALUES(-107,'Former guest','past@example.org')",
    ),
    db.prepare(
      "INSERT INTO es_passes(registration_id,code) SELECT id,'AAAABBBBCCCCDDDD' FROM registrations WHERE event_id=-107",
    ),
  ]);
  const oldTicket = { event: -107, id: "AAAABBBBCCCCDDDD" };
  const originalRows = await records(),
    originalCodes = await passes();
  const catalogue = (await hit("events?samples=1")).body;
  assert.equal(catalogue.filter((e) => e.sample).length, 19);
  assert(!catalogue.some((e) => e.id === -107));
  await hit(
    "registrations",
    { ...testEntry, eventId: -107, sample: "midnight-build" },
    "",
    410,
  );
  await hit(
    "registrations",
    { ...testEntry, eventId: -109, sample: "pixel-jam" },
    "",
    410,
  );
  await hit(
    "registrations",
    { ...testEntry, eventId: -118, sample: "futsal-fever" },
    "",
    410,
  );
  assert.deepEqual(await records(), originalRows);
  assert.deepEqual(await passes(), originalCodes);
  const archived = (await hit("staff/events?samples=1", null, vol)).body.filter(
    (e) => e.archived,
  );
  assert.equal(archived.length, 1);
  assert.equal(archived[0].title, "Midnight Build");
  assert.equal(archived[0].booked, 1);
  assert.equal(
    (await hit("roster?event=-107", null, org)).body[0].id,
    oldTicket.id,
  );
  await hit("verify", oldTicket, vol);
  await hit("verify", { ...oldTicket, event: -307 }, vol, 404);
  await hit("checkin", { ...oldTicket, event: -307 }, vol, 404);
  await hit("verify", { ...practiceTicket, event: -107 }, vol, 404);
  await hit("checkin", oldTicket, vol);
  await hit("checkin", oldTicket, vol, 409);
  assert.match((await hit("export?event=-107", null, org)).body, /"Present"/);
  assert.deepEqual(await records(), originalRows);
  assert.deepEqual(await passes(), originalCodes);
  assert.deepEqual(await live(), preserved);
  await db
    .prepare("UPDATE registrations SET name='Edited test row' WHERE id=12")
    .run();
  assert.equal(
    (await run("safeguards/compare.sql"))[0].results[0].missing_or_changed,
    1,
  );
  await hit("logout", {}, org);
  await hit("staff/events", null, org, 401);
  await db.prepare("UPDATE es_sessions SET expires=1").run();
  await hit("verify", ticket, vol, 401);
});
