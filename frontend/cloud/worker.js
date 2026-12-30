import { samples, archived } from "../src/samples.js";
import { campusVenue, venues } from "../src/venues.js";
// Same module runs in Cloudflare Pages advanced mode and the local SQLite harness.
const roles = ["organiser", "volunteer"];
const cookie = "__Host-es_staff";
const categories = [
  "Hackathon",
  "Workshop",
  "Conference",
  "Seminar",
  "Competition",
  "Symposium",
  "Business",
];
const hours = 8;
const common = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};
const send = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { ...common, ...headers } });
const hex = (bytes) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
const random = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const digest = async (value) =>
  hex(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
const requireThat = (ok, message, status = 400) => {
  if (!ok) throw new Problem(message, status);
};
class Problem extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}
function field(s, max = 100) {
  requireThat(
    typeof s === "string" &&
      s.trim() &&
      s.trim().length <= max &&
      !/\p{Cc}/u.test(s.trim()),
    "Check the required fields and their lengths.",
  );
  return s.trim();
}
function sessionHeader(token = "") {
  return {
    "Set-Cookie":
      cookie +
      "=" +
      token +
      "; Path=/; Secure; SameSite=Strict; HttpOnly; Max-Age=" +
      (token ? hours * 3600 : 0),
  };
}
function oldToken(request) {
  return request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-es_staff=([0-9A-F]{64})(?:;|$)/)?.[1];
}
async function readBody(request) {
  const origin = request.headers.get("origin");
  requireThat(
    !origin || origin === new URL(request.url).origin,
    "Use the EventSphere site for this action.",
    403,
  );
  requireThat(
    request.headers.get("sec-fetch-site") !== "cross-site",
    "Cross-site request rejected.",
    403,
  );
  requireThat(
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ===
      "application/json",
    "Send JSON.",
    415,
  );
  const reader = request.body?.getReader();
  requireThat(reader, "Missing request body.");
  let size = 0,
    raw = "";
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) {
      await reader.cancel();
      throw new Problem("Request too large.", 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  let data;
  try {
    data = JSON.parse(raw + decoder.decode());
  } catch {
    throw new Problem("Invalid JSON.", 400);
  }
  requireThat(
    data && typeof data === "object" && !Array.isArray(data),
    "Invalid fields.",
  );
  return data;
}
async function rate(sql, request, action, limit, now) {
  const minute = Math.floor(now / 60000);
  const key = await digest(
    action +
      ":" +
      minute +
      ":" +
      (request.headers.get("cf-connecting-ip") || "local"),
  );
  const r = await sql(
    "INSERT INTO es_throttle(bucket,hits,expire) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 WHERE hits<? RETURNING hits",
    key,
    now + 120000,
    limit,
  ).first();
  requireThat(r, "Too many attempts. Wait a minute and try again.", 429);
  if (r.hits === 1)
    await sql("DELETE FROM es_throttle WHERE expire<?", now).run();
}
// Sample rows are created on the first registration only. They use the same
// passes and attendance transaction as dated events. Zero timestamps mean
// undated ONLY for server-defined IDs with the matching persisted marker.
const practices = new Map(
  samples.map(({ eventId: id, slug, title, category, location }) => [
    id,
    {
      id,
      sample: slug,
      title,
      category,
      location,
      capacity: 100,
      published: 1,
      starts: 0,
      deadline: 0,
      date_only: 0,
      description: "eventsphere:sample:" + slug,
    },
  ]),
);
// Keep the original marker for roster, export, verification and check-in.
// These IDs can never be used by a replacement event.
for (const { eventId: id, slug, location } of archived) {
  practices.set(id, {
    id,
    sample: slug,
    location,
    description: "eventsphere:sample:" + slug,
    archived: true,
  });
}
function eventList(rows, url, staff = false) {
  const live = rows
    .filter((e) => e.id > 0)
    .map((e) => ({
      ...e,
      // Keep the stored event and all its foreign keys intact.
      category:
        e.id === 1 &&
        e.title === "Tech Innovation Summit" &&
        e.category === "Technology"
          ? "Conference"
          : e.category,
      location: campusVenue(e.location),
    }));
  if (url.searchParams.get("samples") !== "1") return live;
  const existing = new Map(rows.map((r) => [r.id, r]));
  for (const item of practices.values()) {
    const row = existing.get(item.id);
    if (
      row &&
      (!row.published ||
        row.description !== item.description ||
        row.starts !== 0 ||
        row.deadline !== 0)
    )
      continue;
    if (item.archived) {
      if (staff && row?.booked) live.push({ ...row, ...item });
      continue;
    }
    live.push({
      ...item,
      capacity: row?.capacity ?? item.capacity,
      booked: row?.booked ?? 0,
      ...(staff ? { attended: row?.attended ?? 0 } : {}),
    });
  }
  return live;
}
const practiceGuard = "e.starts=0 AND e.deadline=0 AND e.description=?";
const eventQuery =
  "SELECT e.*,count(r.id) AS booked,count(a.registration_id) AS attended FROM es_events e LEFT JOIN registrations r ON r.event_id=e.id LEFT JOIN es_attendance a ON r.id=a.registration_id ";
const backfill =
  "INSERT INTO es_passes(registration_id,code) SELECT r.id,hex(randomblob(8)) FROM registrations r WHERE r.event_id=? AND NOT EXISTS(SELECT 1 FROM es_passes p WHERE p.registration_id=r.id)";
function safeCSV(value) {
  let str = String(value ?? "");
  if (/^\s*[=+\-@\t\r\n]/.test(str)) str = "'" + str;
  return '"' + str.replaceAll('"', '""') + '"';
}
function exportRoster(rows, id) {
  const table = [
    ["Name", "Email", "Registration ID", "Attendance", "Check-in (IST)"],
    ...rows.map((r) => [
      r.name,
      r.email,
      r.id,
      r.stamp ? "Present" : "Absent",
      r.stamp
        ? new Date(r.stamp + 19800000)
            .toISOString()
            .slice(0, 19)
            .replace("T", " ")
        : "",
    ]),
  ];
  const csv =
    "\uFEFF" +
    table.map((row) => row.map(safeCSV).join(",")).join("\r\n") +
    "\r\n";
  return new Response(csv, {
    headers: {
      ...common,
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="attendance-' +
        (practices.has(id) ? practices.get(id).sample : id) +
        '.csv"',
    },
  });
}
// Individual accounts are independent of the existing two shared keys.
// The expensive first stage runs in the browser. D1 stores only a second
// salted verifier, never the credential submitted over HTTPS.
async function verifier(proof, salt) {
  requireThat(
    typeof proof === "string" &&
      /^[A-F0-9]{64}$/.test(proof) &&
      typeof salt === "string" &&
      /^[A-F0-9]{32}$/.test(salt),
    "Check your password and try again.",
  );
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(proof),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          hash: "SHA-256",
          iterations: 12000,
          salt: bytes.encode("EventSphere server v1/" + salt),
        },
        key,
        256,
      ),
    ),
  );
}
function usernameOf(input) {
  const name = field(input, 32).toLowerCase();
  requireThat(
    /^[a-z0-9][a-z0-9_.-]{2,31}$/.test(name),
    "Use 3–32 letters, digits, dots, underscores or hyphens. Start with a letter or digit.",
  );
  return name;
}
const publicUser = "id,username,name,role,revision";
const choices = ["participant", ...roles];
const sessionQuery =
  "SELECT u.id,u.username,u.name,u.role,u.revision FROM es_user_sessions s JOIN es_users u ON u.id=s.user_id AND u.revision=s.revision WHERE s.digest=? AND s.expires>? AND u.enabled=1 AND u.verifier IS NOT NULL";
const loadUser = (sql, sid, now) =>
  sid ? sql(sessionQuery, sid, now).first() : null;
const credentialError =
  "Incorrect username or password, or account unavailable.";
function cleanCode(input) {
  return field(input, 128).replace(/\s+/g, "").toUpperCase();
}
async function accounts(ctx) {
  const { route, sql, db, session, sid, body, now, request, url } = ctx;
  const signIn = async (user, status = 200) => {
    const token = random(32);
    const [, , created] = await db.batch([
      sql("DELETE FROM es_sessions WHERE digest=?", sid),
      sql(
        "DELETE FROM es_user_sessions WHERE digest=? OR expires<=?",
        sid,
        now,
      ),
      sql(
        "INSERT INTO es_user_sessions(digest,user_id,revision,expires) SELECT ?,id,revision,? FROM es_users WHERE id=? AND enabled=1 AND revision=? AND verifier IS NOT NULL RETURNING user_id",
        await digest(token),
        now + hours * 3600000,
        user.id,
        user.revision,
      ),
    ]);
    requireThat(
      created.results.length,
      "Account changed. Please sign in again.",
      401,
    );
    return send({ role: user.role, user }, status, sessionHeader(token));
  };
  if (route === "POST /api/account/salt") {
    await rate(sql, request, "account-salt", 50, now);
    const username = usernameOf(body.username);
    const row = await sql(
      "SELECT salt FROM es_users WHERE username=? AND enabled=1",
      username,
    ).first();
    return send({ salt: row?.salt || random(16) });
  }
  if (route === "POST /api/account/login") {
    await rate(sql, request, "account-login", 20, now);
    const hash = await verifier(body.proof, body.salt);
    const user = await sql(
      "SELECT " +
        publicUser +
        " FROM es_users WHERE username=? AND enabled=1 AND verifier=? AND salt=?",
      usernameOf(body.username),
      hash,
      body.salt,
    ).first();
    requireThat(user, credentialError, 401);
    return signIn(user);
  }
  if (
    route === "POST /api/account/join" ||
    route === "POST /api/account/setup"
  ) {
    const owner = route.endsWith("/setup");
    await rate(sql, request, owner ? "owner" : "join", owner ? 6 : 12, now);
    const username = usernameOf(body.username),
      name = field(body.name, 80);
    const hash = await verifier(body.proof, body.salt);
    if (!owner) {
      // Public signup can only create participants, irrespective of client input.
      const row = await sql(
        "INSERT INTO es_users(username,name,role,salt,verifier,created) VALUES(?,?,'participant',?,?,?) ON CONFLICT DO NOTHING RETURNING " +
          publicUser,
        username,
        name,
        body.salt,
        hash,
        now,
      ).first();
      requireThat(row, "Username taken. Choose another or sign in.", 409);
      return signIn(row, 201);
    }
    const code = cleanCode(body.code);
    // A recovery code can only be reissued from the private database.
    // Recovery keeps the administrator ID, username and pass links intact.
    const [restored, add] = await db.batch([
      sql(
        "UPDATE es_users SET name=?,salt=?,verifier=?,revision=revision+1 WHERE role='admin' AND username=? AND EXISTS(SELECT 1 FROM es_account_settings WHERE id=1 AND owner_code=?) RETURNING " +
          publicUser,
        name,
        body.salt,
        hash,
        username,
        code,
      ),
      sql(
        "INSERT INTO es_users(username,name,role,salt,verifier,created) SELECT ?,?,'admin',?,?,? FROM es_account_settings WHERE id=1 AND owner_code=? AND NOT EXISTS(SELECT 1 FROM es_users WHERE role='admin') ON CONFLICT DO NOTHING RETURNING " +
          publicUser,
        username,
        name,
        body.salt,
        hash,
        now,
        code,
      ),
      sql(
        "UPDATE es_account_settings SET owner_code=NULL WHERE id=1 AND owner_code=? AND EXISTS(SELECT 1 FROM es_users WHERE role='admin' AND username=?)",
        code,
        username,
      ),
    ]);
    requireThat(
      restored.results.length || add.results.length,
      "Check the private setup code and choose an unused username. If setup is complete, sign in.",
      403,
    );
    return signIn(restored.results[0] || add.results[0], 201);
  }
  if (route === "POST /api/account/accept") {
    await rate(sql, request, "accept", 10, now);
    const hash = await verifier(body.proof, body.salt);
    const user = await sql(
      "UPDATE es_users SET salt=?,verifier=?,invite=NULL,valid_until=NULL,revision=revision+1 WHERE username=? AND invite=? AND enabled=1 AND valid_until>? AND role!='admin' RETURNING " +
        publicUser,
      body.salt,
      hash,
      usernameOf(body.username),
      await digest(cleanCode(body.code)),
      now,
    ).first();
    requireThat(
      user,
      "Check the username and code, or ask the administrator for a new invitation.",
      403,
    );
    return signIn(user);
  }
  requireThat(session?.id, "Sign in with a personal account.", 401);
  if (route === "POST /api/account/password") {
    await rate(sql, request, "change-password", 8, now);
    const next = await verifier(body.proof, body.salt);
    const current = await verifier(body.previous, body.oldSalt);
    const user = await sql(
      "UPDATE es_users SET salt=?,verifier=?,revision=revision+1 WHERE id=? AND revision=? AND enabled=1 AND salt=? AND verifier=? RETURNING " +
        publicUser,
      body.salt,
      next,
      session.id,
      session.revision,
      body.oldSalt,
      current,
    ).first();
    requireThat(user, "Check your current password.", 403);
    return signIn(user);
  }
  if (route === "GET /api/account/passes") {
    const { results } = await sql(
      "SELECT p.code AS id,r.event_id AS event,r.name,e.title,e.location,e.starts,e.date_only,a.stamp FROM es_user_passes up JOIN es_passes p ON p.registration_id=up.registration_id JOIN registrations r ON r.id=p.registration_id JOIN es_events e ON e.id=r.event_id LEFT JOIN es_attendance a ON a.registration_id=r.id WHERE up.user_id=? ORDER BY e.starts DESC,r.id DESC",
      session.id,
    ).all();
    return send(
      results.map((p) => ({
        ...p,
        location: practices.get(p.event)?.location ?? campusVenue(p.location),
      })),
    );
  }
  if (route === "POST /api/account/link") {
    await rate(sql, request, "link", 10, now);
    requireThat(
      body.userId === session.id,
      "Please reopen My passes and try again.",
      409,
    );
    const code = cleanCode(body.id),
      email = field(body.email, 254).toLowerCase();
    requireThat(
      /^[0-9A-F]{16}$/.test(code),
      "Enter the 16-character registration ID.",
    );
    const row = await sql(
      "INSERT INTO es_user_passes(registration_id,user_id) SELECT p.registration_id,? FROM es_passes p JOIN registrations r ON r.id=p.registration_id WHERE p.code=? AND lower(trim(r.email))=? ON CONFLICT DO NOTHING RETURNING registration_id",
      session.id,
      code,
      email,
    ).first();
    requireThat(
      row,
      "Check the registration ID and email. An already linked pass cannot be linked again.",
      409,
    );
    return send({ ok: true });
  }
  requireThat(session.role === "admin", "Administrator access required.", 403);
  if (route === "GET /api/admin/users") {
    const q = (url.searchParams.get("q") || "")
      .trim()
      .toLowerCase()
      .slice(0, 80);
    const page = Number(url.searchParams.get("page") || 0);
    const role = url.searchParams.get("role") || "";
    requireThat(
      Number.isSafeInteger(page) &&
        page >= 0 &&
        page < 100000 &&
        (!role || [...choices, "admin"].includes(role)),
      "Invalid filter.",
    );
    const filter =
      " FROM es_users WHERE (?='' OR role=?) AND (instr(lower(username),?) OR instr(lower(name),?))";
    const args = [role, role, q, q];
    const [users, count, stats] = await db.batch([
      sql(
        "SELECT " +
          publicUser +
          ",enabled,valid_until,created" +
          filter +
          " ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'organiser' THEN 1 WHEN 'volunteer' THEN 2 ELSE 3 END,id DESC LIMIT 20 OFFSET ?",
        ...args,
        page * 20,
      ),
      sql("SELECT count(*) AS total" + filter, ...args),
      sql(
        "SELECT count(*) AS total, count(CASE WHEN enabled=1 AND verifier IS NOT NULL THEN 1 END) AS active, count(CASE WHEN enabled=1 AND invite IS NOT NULL THEN 1 END) AS invites, (SELECT shared FROM es_account_settings WHERE id=1) AS shared FROM es_users",
      ),
    ]);
    return send({
      users: users.results,
      count: count.results[0].total,
      stats: stats.results[0],
    });
  }
  if (route === "POST /api/admin/retire") {
    requireThat(
      body.confirm === true,
      "Please confirm retirement of shared keys.",
    );
    await db.batch([
      sql("UPDATE es_account_settings SET shared=0 WHERE id=1"),
      sql(
        "UPDATE es_auth SET organiser=NULL,volunteer=NULL,setup_code=NULL,version=version+1 WHERE id=1",
      ),
    ]);
    return send({ ok: true });
  }
  if (route === "POST /api/admin/invite" || route === "POST /api/admin/reset") {
    await rate(sql, request, "send-code", 50, now);
    const code = random(16),
      hash = await digest(code),
      until = now + 86400000;
    let row;
    if (route.endsWith("invite")) {
      requireThat(choices.includes(body.role), "Choose a valid role.");
      row = await sql(
        "INSERT INTO es_users(username,name,role,invite,valid_until,created) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING " +
          publicUser,
        usernameOf(body.username),
        field(body.name, 80),
        body.role,
        hash,
        until,
        now,
      ).first();
      requireThat(row, "Username taken. Choose another username.", 409);
    } else {
      requireThat(
        Number.isSafeInteger(body.id) && Number.isSafeInteger(body.revision),
        "Choose a valid user.",
      );
      row = await sql(
        "UPDATE es_users SET invite=?,valid_until=?,verifier=NULL,salt=NULL,revision=revision+1 WHERE id=? AND revision=? AND role!='admin' AND enabled=1 RETURNING " +
          publicUser,
        hash,
        until,
        body.id,
        body.revision,
      ).first();
      requireThat(
        row,
        "Account unavailable or changed. Refresh and retry.",
        409,
      );
    }
    return send({ user: row, code, until }, 201);
  }
  if (route === "POST /api/admin/update") {
    requireThat(
      choices.includes(body.role) &&
        typeof body.enabled === "boolean" &&
        Number.isSafeInteger(body.id) &&
        Number.isSafeInteger(body.revision),
      "Choose a valid user, role and status.",
    );
    const updated = await sql(
      "UPDATE es_users SET role=?,enabled=?,revision=revision+1 WHERE id=? AND revision=? AND role!='admin' RETURNING id",
      body.role,
      Number(body.enabled),
      body.id,
      body.revision,
    ).first();
    requireThat(
      updated,
      "Account unavailable or changed. Refresh and retry.",
      409,
    );
    return send({ ok: true });
  }
  return send({ error: "Unknown route." }, 404);
}

async function handle(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
  const route = request.method + " " + url.pathname;
  const now = Date.now();
  // Accept a renamed binding only when there is exactly one D1 database.
  const dbs = Object.values(env).filter(
    (x) =>
      x && typeof x.prepare === "function" && typeof x.batch === "function",
  );
  const db = env.DB?.prepare ? env.DB : dbs.length === 1 ? dbs[0] : null;
  requireThat(db, "Database not connected. Contact the organiser.", 503);
  const sql = (query, ...p) =>
    p.length ? db.prepare(query).bind(...p) : db.prepare(query);
  const body = request.method === "POST" ? await readBody(request) : {};
  if (route === "GET /api/availability" || route === "GET /api/events") {
    const { results } = await sql(
      "SELECT e.*,count(r.id) AS booked FROM es_events e LEFT JOIN registrations r ON r.event_id=e.id WHERE e.published=1 GROUP BY e.id ORDER BY e.id",
    ).all();
    if (route.endsWith("availability"))
      return send(
        results
          .filter((e) => e.id > 0)
          .map((e) => ({
            id: e.id,
            seats: Math.max(0, e.capacity - e.booked),
          })),
      );
    return send(eventList(results, url));
  }
  const token = oldToken(request);
  const sid = token ? await digest(token) : "";
  if (route === "POST /api/registrations") {
    const owner = body.saveTo ? await loadUser(sql, sid, now) : null;
    if (body.saveTo)
      requireThat(
        owner && owner.id === body.saveTo,
        "Your account changed. Reload before registering or choose guest registration.",
        401,
      );
    const id = body.eventId;
    const practice = practices.get(id);
    requireThat(
      !practice?.archived,
      "Registration is closed for this event. Existing passes are available in My passes.",
      410,
    );
    requireThat(
      Number.isSafeInteger(id) &&
        (practice
          ? body.sample === practice.sample
          : id > 0 && body.sample === undefined),
      "Invalid event.",
    );
    const name = field(body.name),
      email = field(body.email, 254).toLowerCase();
    requireThat(
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
      "Enter a valid email.",
    );
    await rate(sql, request, "registration", 120, now);
    const code = random(8);
    // Capacity, deadline, duplicate check and pass issue are one D1 transaction.
    // No pass is returned for a previous signup, even if the email is known.
    const setup = practice
      ? [
          sql(
            "INSERT INTO es_events(id,title,category,location,starts,deadline,capacity,description,published) SELECT ?,?,?,?,0,0,?,?,1 WHERE NOT EXISTS(SELECT 1 FROM registrations WHERE event_id=?) ON CONFLICT(id) DO NOTHING",
            id,
            practice.title,
            practice.category,
            practice.location,
            practice.capacity,
            practice.description,
            id,
          ),
        ]
      : [];
    const eligibility = practice ? practiceGuard : "e.deadline>?";
    const results = await db.batch([
      ...setup,
      sql(
        `INSERT INTO registrations(event_id,name,email) SELECT e.id,?,? FROM es_events e WHERE e.id=? AND e.published=1 AND ${eligibility} AND (SELECT count(*) FROM registrations WHERE event_id=e.id)<e.capacity AND NOT EXISTS(SELECT 1 FROM registrations WHERE event_id=e.id AND lower(trim(email))=?) RETURNING id`,
        name,
        email,
        id,
        practice ? practice.description : now,
        email,
      ),
      sql(
        "INSERT INTO es_passes(registration_id,code) SELECT id,? FROM registrations WHERE event_id=? AND email=? AND NOT EXISTS(SELECT 1 FROM es_passes WHERE registration_id=registrations.id)" +
          (practice
            ? " AND EXISTS(SELECT 1 FROM es_events e WHERE e.id=registrations.event_id AND e.published=1 AND " +
              eligibility +
              ")"
            : "") +
          " RETURNING registration_id",
        code,
        id,
        email,
        ...(practice ? [practice.description] : []),
      ),
      ...(owner
        ? [
            sql(
              "INSERT INTO es_user_passes(registration_id,user_id) SELECT p.registration_id,? FROM es_passes p JOIN registrations r ON r.id=p.registration_id WHERE p.code=? AND r.event_id=? AND r.email=?",
              owner.id,
              code,
              id,
              email,
            ),
          ]
        : []),
    ]);
    const [created, issued] = results.slice(setup.length);
    if (!created.results.length) {
      const e = await sql(
        "SELECT starts,deadline,description FROM es_events WHERE id=? AND published=1",
        id,
      ).first();
      requireThat(
        e &&
          (!practice ||
            (e.description === practice.description &&
              e.starts === 0 &&
              e.deadline === 0)),
        "Event not found.",
        404,
      );
      requireThat(
        practice || e.deadline > now,
        "Registration has closed.",
        400,
      );
      if (
        await sql(
          "SELECT 1 FROM registrations WHERE event_id=? AND lower(trim(email))=?",
          id,
          email,
        ).first()
      )
        throw new Problem(
          "Already registered. Check My passes or ask the organiser for your pass.",
          409,
        );
      throw new Problem("This event is full.", 409);
    }
    requireThat(
      issued.results[0]?.registration_id === created.results[0].id,
      "Registration saved. Ask the organiser for your pass.",
      503,
    );
    return send(
      {
        message: "Registration successful.",
        pass: { id: code, event: id, name },
      },
      201,
    );
  }
  const user = await loadUser(sql, sid, now);
  const session =
    user ||
    (sid
      ? await sql(
          "SELECT s.role FROM es_sessions s JOIN es_auth a ON s.version=a.version JOIN es_account_settings o ON o.id=1 AND o.shared=1 WHERE s.digest=? AND s.expires>?",
          sid,
          now,
        ).first()
      : null);
  const role = session?.role;
  const manager = role === "admin" || role === "organiser";
  if (
    url.pathname.startsWith("/api/account/") ||
    url.pathname.startsWith("/api/admin/")
  ) {
    return accounts({ route, sql, db, session, sid, body, now, request, url });
  }
  if (route === "GET /api/session") {
    const state = await sql(
      "SELECT a.setup_code IS NOT NULL AND o.shared=1 AS pending, o.owner_code IS NOT NULL AS ownerPending,o.shared FROM es_auth a JOIN es_account_settings o ON o.id=a.id WHERE a.id=1",
    ).first();
    return send({
      role: role || null,
      user,
      pending: !!state?.pending,
      ownerPending: !!state?.ownerPending,
      shared: !!state?.shared,
    });
  }
  if (route === "POST /api/logout") {
    if (sid)
      await db.batch([
        sql("DELETE FROM es_sessions WHERE digest=?", sid),
        sql("DELETE FROM es_user_sessions WHERE digest=?", sid),
      ]);
    return send({ ok: true }, 200, sessionHeader());
  }
  if (route === "POST /api/activate") {
    await rate(sql, request, "login", 8, now);
    const setup = field(body.setup, 64).toUpperCase();
    const organiser = random(20),
      volunteer = random(20);
    // Only a holder of the private, single-use D1 code can initialise the two staff keys.
    const updated = await sql(
      "UPDATE es_auth SET setup_code=NULL,organiser=?,volunteer=?,version=version+1 WHERE id=1 AND setup_code=? AND (SELECT shared FROM es_account_settings WHERE id=1)=1 RETURNING id",
      await digest(organiser),
      await digest(volunteer),
      setup,
    ).first();
    requireThat(updated, "Invalid or already used activation code.", 403);
    return send({ organiser, volunteer });
  }
  if (route === "POST /api/login") {
    await rate(sql, request, "login", 8, now);
    requireThat(roles.includes(body.role), "Select your staff role.");
    const secret = await digest(field(body.password, 100).toUpperCase());
    const auth = await sql(
      "SELECT version FROM es_auth WHERE id=1 AND (SELECT shared FROM es_account_settings WHERE id=1)=1 AND " +
        (body.role === "organiser" ? "organiser" : "volunteer") +
        "=?",
      secret,
    ).first();
    requireThat(auth, "Incorrect role or access key.", 401);
    const fresh = random(32);
    await db.batch([
      sql("DELETE FROM es_sessions WHERE expires<? OR digest=?", now, sid),
      sql("DELETE FROM es_user_sessions WHERE digest=?", sid),
      sql(
        "INSERT INTO es_sessions(digest,role,expires,version) VALUES(?,?,?,?)",
        await digest(fresh),
        body.role,
        now + hours * 3600000,
        auth.version,
      ),
    ]);
    return send({ role: body.role }, 200, sessionHeader(fresh));
  }
  requireThat(role, "Please sign in again.", 401);
  requireThat(manager || role === "volunteer", "Staff access required.", 403);
  if (route === "GET /api/staff/events") {
    const { results } = await sql(
      eventQuery +
        (manager ? "" : "WHERE e.published=1 ") +
        "GROUP BY e.id ORDER BY e.starts,e.id",
    ).all();
    return send(eventList(results, url, true));
  }
  if (route === "POST /api/verify" || route === "POST /api/checkin") {
    const id = field(body.id, 32).toUpperCase();
    requireThat(
      /^[0-9A-F]{16}$/.test(id) && Number.isSafeInteger(body.event),
      "Enter the 16-character ID from the pass.",
    );
    const practice = practices.get(body.event);
    requireThat(
      body.event > 0 || practice,
      "Pass not found for this event.",
      404,
    );
    const row = await sql(
      "SELECT r.id,r.name,a.stamp FROM es_passes p JOIN registrations r ON p.registration_id=r.id JOIN es_events e ON e.id=r.event_id LEFT JOIN es_attendance a ON a.registration_id=r.id WHERE p.code=? AND r.event_id=? AND e.published=1" +
        (practice ? " AND " + practiceGuard : ""),
      id,
      body.event,
      ...(practice ? [practice.description] : []),
    ).first();
    requireThat(row, "Pass not found for this event.", 404);
    requireThat(row.stamp === null, "Already checked in.", 409);
    if (route.endsWith("checkin")) {
      const insert = await sql(
        "INSERT INTO es_attendance(registration_id,stamp,staff) VALUES(?,?,?) ON CONFLICT(registration_id) DO NOTHING RETURNING stamp",
        row.id,
        now,
        manager ? "organiser" : role,
      ).first();
      requireThat(insert, "Already checked in.", 409);
    }
    return send({ name: row.name });
  }
  requireThat(manager, "Organiser access required.", 403);
  if (route === "POST /api/create") {
    const { category, starts, deadline, capacity } = body;
    requireThat(categories.includes(category), "Choose a category.");
    requireThat(venues.includes(body.location), "Choose a campus venue.");
    requireThat(
      Number.isSafeInteger(capacity) && capacity >= 1 && capacity <= 100000,
      "Capacity must be between 1 and 100,000.",
    );
    requireThat(
      Number.isSafeInteger(starts) &&
        starts < 253402300800000 &&
        Number.isSafeInteger(deadline) &&
        deadline > now &&
        deadline <= starts,
      "Choose a future deadline no later than the start time.",
    );
    const saved = await sql(
      "INSERT INTO es_events(title,category,location,starts,deadline,capacity,description,published) VALUES(?,?,?,?,?,?,?,?) RETURNING id",
      field(body.title),
      category,
      field(body.location),
      starts,
      deadline,
      capacity,
      field(body.description, 800),
      Number(body.publish === true),
    ).first();
    return send(saved, 201);
  }
  if (route === "POST /api/publish") {
    requireThat(Number.isSafeInteger(body.event), "Invalid event.");
    const row = await sql(
      "UPDATE es_events SET published=1 WHERE id=? AND published=0 AND deadline>? RETURNING id",
      body.event,
      now,
    ).first();
    requireThat(row, "Draft unavailable or registration deadline passed.", 409);
    return send(row);
  }
  if (route === "GET /api/roster" || route === "GET /api/export") {
    const id = Number(url.searchParams.get("event"));
    requireThat(
      Number.isSafeInteger(id) && (id > 0 || practices.has(id)),
      "Invalid event.",
    );
    // Only the original dated events may have pre-upgrade signups without a QR.
    // Opening an empty practice roster is a read, even on first use.
    const practice = practices.get(id);
    const query = sql(
      "SELECT r.name,r.email,p.code AS id,a.stamp FROM registrations r JOIN es_passes p ON p.registration_id=r.id LEFT JOIN es_attendance a ON a.registration_id=r.id WHERE r.event_id=?" +
        (practice
          ? " AND EXISTS(SELECT 1 FROM es_events e WHERE e.id=r.event_id AND e.published=1 AND " +
            practiceGuard +
            ")"
          : "") +
        " ORDER BY r.id DESC",
      id,
      ...(practice ? [practice.description] : []),
    );
    const roster = practice
      ? await query.all()
      : (await db.batch([sql(backfill, id), query]))[1];
    return route.endsWith("export")
      ? exportRoster(roster.results, id)
      : send(roster.results);
  }
  return send({ error: "Unknown route." }, 404);
}
export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      if (error instanceof Problem)
        return send({ error: error.message }, error.status);
      // Never include names, keys, SQL, or email addresses in public errors.
      return send(
        {
          error: "Service unavailable. Please retry or contact the organiser.",
        },
        503,
      );
    }
  },
};
