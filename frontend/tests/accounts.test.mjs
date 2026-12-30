import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { credential, newSalt } from "../src/credentials.js";

test("D1 accounts upgrade, owner setup, permission changes, private passes, invites, revocation and fallback keys", async (t) => {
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
  const sql = (s) => db.prepare(s);
  const run = (path) =>
    db.batch(
      readFileSync(path, "utf8")
        .replace(/^--.*$/gm, "")
        .split(";")
        .map((x) => x.trim())
        .filter(Boolean)
        .map(sql),
    );
  const origin = "https://test.example";
  async function request(path, data, cookie = "", status = 200) {
    const res = await mf.dispatchFetch(origin + "/api/" + path, {
      method: data ? "POST" : "GET",
      headers: { "content-type": "application/json", cookie, origin },
      body: data ? JSON.stringify(data) : undefined,
    });
    const text = await res.text();
    assert.equal(
      res.status,
      status,
      path + " expected " + status + " got " + res.status,
    );
    assert.match(res.headers.get("cache-control"), /no-store/);
    const header = res.headers.get("set-cookie") || "";
    if (header) assert.match(header, /Secure; SameSite=Strict; HttpOnly/);
    const body =
      text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : text;
    return { body, cookie: header.split(";")[0] };
  }
  await run("tests/fixture.sql");
  await sql(
    "INSERT INTO registrations(id,event_id,name,email) VALUES(11,1,'Earlier guest','before@example.org'),(12,2,'Guest','pass@example.org')",
  ).run();
  await run("migrations/001-upgrade.sql");
  await sql("UPDATE es_events SET starts=?,deadline=?")
    .bind(Date.now() + 86400000, Date.now() + 3600000)
    .run();
  await sql(
    "INSERT INTO es_attendance(registration_id,stamp,staff) VALUES (11,12345,'volunteer')",
  ).run();
  const ticket = await sql(
    "SELECT code FROM es_passes WHERE registration_id=11",
  ).first();
  const second = await sql(
    "SELECT code FROM es_passes WHERE registration_id=12",
  ).first();
  await run("safeguards/accounts-snapshot.sql");
  await run("migrations/002-accounts.sql");
  const ownerCode = await sql(
    "SELECT owner_code FROM es_account_settings",
  ).first("owner_code");
  await run("migrations/002-accounts.sql");
  const compare = async () =>
    (await run("safeguards/accounts-compare.sql"))[0].results[0];
  const preserved = {
    original: 2,
    registered: 2,
    issued: 2,
    checked_in: 1,
    changed_registrations: 0,
    changed_passes: 0,
    changed_attendance: 0,
    missing_passes: 0,
  };
  assert.deepEqual(await compare(), preserved);
  const keys = (
    await request("activate", {
      setup: await sql("SELECT setup_code FROM es_auth").first("setup_code"),
    })
  ).body;
  const legacy = (
    await request("login", { role: "organiser", password: keys.organiser })
  ).cookie;
  await request("admin/users", null, legacy, 401);
  const salt = newSalt(),
    proof = await credential("isolated test login for accounts", salt);
  const signup = {
    username: "alex_1",
    name: "Alex",
    role: "admin",
    salt,
    proof,
  };
  const session = await request("account/join", signup, "", 201);
  assert.equal(session.body.role, "participant");
  const u = session.body.user;
  const part = session.cookie;
  await request("account/join", { ...signup, username: "Alex_1" }, "", 409);
  await request("admin/users", null, part, 403);
  await request("staff/events", null, part, 403);
  await request("roster?event=1", null, part, 403);
  await request("checkin", { id: second.code, event: 2 }, part, 403);
  assert.deepEqual((await request("account/passes", null, part)).body, []);
  const setup = { ...signup, username: "main.owner", code: ownerCode };
  await request("account/setup", { ...setup, code: "wrong" }, "", 403);
  await request(
    "account/setup",
    { ...setup, username: signup.username },
    "",
    403,
  );
  const owner = await request("account/setup", setup, "", 201);
  const admin = owner.cookie;
  assert.equal(owner.body.role, "admin");
  assert.equal((await request("session")).body.ownerPending, false);
  await run("migrations/002-accounts.sql");
  await request("account/setup", { ...setup, username: "other" }, "", 403);
  const filter = (
    await request("admin/users?q=alex&role=participant", null, admin)
  ).body;
  assert.equal(filter.count, 1);
  assert.equal(filter.stats.active, 2);
  assert.ok(!("verifier" in filter.users[0]));
  await request(
    "admin/update",
    {
      id: owner.body.user.id,
      revision: 1,
      enabled: false,
      role: "participant",
    },
    admin,
    409,
  );
  await request(
    "admin/invite",
    { name: "Other", username: "other", role: "admin" },
    admin,
    400,
  );
  const link = { id: ticket.code, email: "before@example.org", userId: u.id };
  await request(
    "account/link",
    { ...link, email: "else@example.org" },
    part,
    409,
  );
  await request("account/link", link, part);
  await request(
    "account/link",
    { ...link, userId: owner.body.user.id },
    admin,
    409,
  );
  assert.deepEqual((await request("account/passes", null, admin)).body, []);
  const saved = (await request("account/passes", null, part)).body;
  assert.equal(saved[0].stamp, 12345);
  assert.equal(saved[0].id, ticket.code);
  const reg = {
    eventId: 3,
    name: "Future",
    email: "after@example.org",
    saveTo: u.id,
  };
  await request("registrations", reg, "", 401);
  const newPass = (await request("registrations", reg, part, 201)).body.pass;
  assert.ok(
    (await request("account/passes", null, part)).body.some(
      (p) => p.id === newPass.id,
    ),
  );
  const invitation = await request(
    "admin/invite",
    { name: "Test helper", username: "help.me", role: "volunteer" },
    admin,
    201,
  );
  const accept = {
    username: "help.me",
    code: invitation.body.code,
    salt,
    proof,
  };
  const vol = await request("account/accept", accept, "", 200);
  await request("account/accept", accept, "", 403);
  assert.equal(vol.body.role, "volunteer");
  await request("roster?event=1", null, vol.cookie, 403);
  await request("admin/users", null, vol.cookie, 403);
  await request("verify", { event: 1, id: ticket.code }, vol.cookie, 409);
  await request("verify", { event: 2, id: second.code }, vol.cookie);
  await request("checkin", { event: 2, id: second.code }, vol.cookie);
  const update = {
    id: vol.body.user.id,
    revision: vol.body.user.revision,
    role: "organiser",
    enabled: true,
  };
  await request("admin/update", update, admin);
  await request("admin/update", update, admin, 409);
  await request("staff/events", null, vol.cookie, 401);
  assert.equal(
    (await request("account/salt", { username: "help.me" })).body.salt,
    salt,
  );
  const org = await request("account/login", accept);
  assert.equal(org.body.role, "organiser");
  assert.equal(
    (await request("roster?event=1", null, org.cookie)).body[0].id,
    ticket.code,
  );
  await request("admin/invite", {}, org.cookie, 403);
  update.revision++;
  update.enabled = false;
  await request("admin/update", update, admin);
  await request("account/login", accept, "", 401);
  await request("staff/events", null, org.cookie, 401);
  update.revision++;
  update.enabled = true;
  await request("admin/update", update, admin);
  await request("staff/events", null, org.cookie, 401);
  const restored = await request("account/login", accept);
  const reset = (
    await request(
      "admin/reset",
      { ...update, revision: update.revision + 1 },
      admin,
      201,
    )
  ).body;
  await request("staff/events", null, restored.cookie, 401);
  await request("account/login", accept, "", 401);
  await sql("UPDATE es_users SET valid_until=1 WHERE username='help.me'").run();
  await request("account/accept", { ...accept, code: reset.code }, "", 403);
  const nextSalt = newSalt(),
    nextProof = await credential(
      "a separate test password for accounts",
      nextSalt,
    );
  await request(
    "account/password",
    { previous: proof, oldSalt: salt, proof: nextProof, salt: nextSalt },
    part,
  );
  await request("account/passes", null, part, 401);
  await request("account/login", signup, "", 401);
  const changed = await request("account/login", {
    username: signup.username,
    salt: nextSalt,
    proof: nextProof,
  });
  assert.equal(
    (await request("account/passes", null, changed.cookie)).body.length,
    2,
  );
  await request("logout", {}, changed.cookie);
  await request("account/passes", null, changed.cookie, 401);
  await request("staff/events", null, legacy);
  await request("admin/retire", { confirm: true }, admin);
  await request("staff/events", null, legacy, 401);
  await request(
    "login",
    { role: "organiser", password: keys.organiser },
    "",
    401,
  );
  await request("staff/events", null, admin);
  await run("migrations/002-accounts.sql");
  assert.deepEqual(await compare(), {
    ...preserved,
    registered: 3,
    issued: 3,
    checked_in: 2,
  });
  // Simulate a later recovery in a new rate-limit window in this disposable database.
  await sql("DELETE FROM es_throttle").run();
  await sql(
    "UPDATE es_account_settings SET owner_code=hex(randomblob(24)) WHERE id=1",
  ).run();
  const recovery = await sql(
    "SELECT owner_code FROM es_account_settings",
  ).first("owner_code");
  await request(
    "account/setup",
    { ...setup, code: recovery, username: "different" },
    "",
    403,
  );
  const recovered = await request(
    "account/setup",
    { ...setup, code: recovery, proof: nextProof, salt: nextSalt },
    "",
    201,
  );
  assert.equal(recovered.body.user.id, owner.body.user.id);
  await request("admin/users", null, admin, 401);
  await request("admin/users", null, recovered.cookie);
  await request("account/setup", { ...setup, code: recovery }, "", 403);
  await sql(
    "UPDATE es_passes SET code=hex(randomblob(8)) WHERE registration_id=11",
  ).run();
  assert.equal((await compare()).changed_passes, 1);
});
