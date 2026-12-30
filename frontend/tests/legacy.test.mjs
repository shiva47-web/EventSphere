import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp } from "../server.mjs";
import events from "../src/events.js";

test("registration validates input, prevents duplicates and tracks seats", async (t) => {
  const { server, db } = createApp(":memory:");
  // Keep this test independent of the three original event dates.
  db.prepare("UPDATE es_events SET starts=?,deadline=?").run(
    Date.now() + 86400000,
    Date.now() + 3600000,
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  });
  const api = `http://127.0.0.1:${server.address().port}/api`;
  const availability = async () => (await fetch(api + "/availability")).json();
  const post = (data) =>
    fetch(api + "/registrations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  const event = events[1];
  const entry = {
    eventId: event.id,
    name: "Alice",
    email: "ALICE@example.com",
  };
  assert.deepEqual(
    await availability(),
    events.map(({ id, seats }) => ({ id, seats })),
  );
  assert.equal((await post({ ...entry, eventId: 999999 })).status, 404);
  assert.equal((await post({ ...entry, name: " " })).status, 400);
  assert.equal((await post({ ...entry, email: "bad" })).status, 400);
  assert.equal((await post(entry)).status, 201);
  assert.equal(
    (await post({ ...entry, email: " alice@example.com " })).status,
    409,
  );
  assert.equal((await availability())[1].seats, event.seats - 1);
  for (let i = 1; i < event.seats; i++) {
    assert.equal(
      (await post({ ...entry, email: `user${i}@example.com` })).status,
      201,
    );
  }
  assert.equal(
    (await post({ ...entry, email: "extra@example.com" })).status,
    409,
  );
  assert.equal((await availability())[1].seats, 0);
  assert.equal((await availability())[0].seats, events[0].seats);
  assert.equal((await post({ ...entry, eventId: events[0].id })).status, 201);
});
