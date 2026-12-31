import { venues } from "../venues";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Download,
  LogOut,
  Plus,
  RefreshCw,
  ScanLine,
  Ticket,
} from "lucide-react";
import { api, timing, when } from "../core";
import Scanner from "./Scanner";
import { categories } from "../catalog";
import { Pass } from "./Registration";

// Never put a key in a URL or persist it in browser storage. Only a role may be preselected.
function selectedRole() {
  const role = new URLSearchParams(window.location.search).get("role");
  return ["organiser", "volunteer"].includes(role) ? role : "";
}
function cleanKey(raw) {
  return raw.replace(/[\s\u200B-\u200F\u2060\uFEFF]/gu, "");
}
function validateKey(value) {
  if (!value) return "Enter your staff access key.";
  if (value.length === 48 && /^[A-Fa-f0-9]+$/.test(value))
    return "This looks like the one-time activation code. Use the 40-character staff key you saved after activation.";
  if (value.length === 16 && /^[A-Fa-f0-9]+$/.test(value))
    return "This looks like a registration ID. Enter your 40-character staff key.";
  if (/[^A-Fa-f0-9]/.test(value))
    return "Only 0–9 and A–F are valid. Check for the letter O instead of zero, or a copied label.";
  if (value.length !== 40)
    return (
      "The key needs 40 characters. You entered " +
      value.length +
      ". Check both ends of the saved key."
    );
  return "";
}
function AccessKey({ label, value }) {
  const field = useRef(null);
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      field.current.focus();
      field.current.select();
      setStatus("Selected. Use Copy on your device.");
    }
  }
  return (
    <div className="key">
      <div className="row">
        <label htmlFor={"saved-" + label}>{label}</label>
        <button
          type="button"
          className="link"
          aria-label={"Copy " + label + " key"}
          onClick={copy}
        >
          Copy key
        </button>
      </div>
      <textarea
        id={"saved-" + label}
        ref={field}
        rows={2}
        spellCheck={false}
        autoComplete="off"
        readOnly
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <small role="status">{status || "40 characters"}</small>
    </div>
  );
}
function SignIn({ pending, onLogin, message }) {
  const [error, setError] = useState(message),
    [keys, setKeys] = useState(null),
    [busy, setBusy] = useState(false),
    [role, setRole] = useState(selectedRole),
    [shown, setShown] = useState(false),
    [size, setSize] = useState(0);
  const keyRef = useRef(null);
  const [revealed, setRevealed] = useState("");
  function hideKey() {
    setShown(false);
    setRevealed("");
  }
  function toggleKey() {
    if (shown) {
      hideKey();
      return;
    }
    setRevealed(cleanKey(keyRef.current.value));
    setShown(true);
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden) hideKey();
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(hideKey, 30000);
    return () => window.clearTimeout(timer);
  }, [shown, revealed]);
  function recount(raw) {
    const cleaned = cleanKey(raw);
    setSize(cleaned.length);
    if (shown) setRevealed(cleaned);
    setError("");
  }
  async function submit(ev) {
    ev.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(ev.currentTarget));
    if (!pending) {
      data.password = cleanKey(data.password);
      setSize(data.password.length);
      const issue = validateKey(data.password);
      if (issue) {
        setError(issue);
        return;
      }
      hideKey();
    }
    setBusy(true);
    setError("");
    try {
      if (pending) setKeys(await api("activate", data));
      else onLogin(await api("login", data));
    } catch (err) {
      setError(
        !pending && err.status === 401
          ? "This key didn’t match the selected role. Check the role and all 40 characters, including the last few."
          : err.message,
      );
    } finally {
      setBusy(false);
    }
  }
  if (keys)
    return (
      <main className="wrap narrow">
        <section className="panel form-panel">
          <h1>Save both access keys</h1>
          <p>
            Each key is shown once. Copy all 40 characters into a password
            manager. Keep the organiser key private and share the volunteer key
            only with trusted check-in staff.
          </p>
          <AccessKey label="Organiser" value={keys.organiser} />
          <AccessKey label="Volunteer" value={keys.volunteer} />
          <button
            className="primary"
            onClick={() => {
              setKeys(null);
              onLogin({ role: null, pending: false });
            }}
          >
            I saved both keys
          </button>
        </section>
      </main>
    );
  return (
    <main className="wrap narrow">
      <Link className="back-button" to="/">
        ← Back to events
      </Link>
      <section className="panel form-panel">
        <span className="section-label">EVENTSPHERE STAFF</span>
        <h1>{pending ? "Activate staff access" : "Staff login"}</h1>
        {pending ? (
          <p>
            The site owner can activate staff access once using the private
            setup code from the D1 console.
          </p>
        ) : (
          <p>Organisers manage events. Volunteers verify passes at the door.</p>
        )}
        <div className="auth-more">
          <Link className="link" to="/account">
            Sign in with username
          </Link>
          <Link className="link" to="/account?mode=accept">
            Use invitation code
          </Link>
        </div>
        {!pending && <h2 className="staff-key-heading">Use a shared key</h2>}
        <form className="fields d-grid" key={String(pending)} onSubmit={submit}>
          {pending ? (
            <label>
              Activation code
              <input
                type="password"
                autoComplete="off"
                name="setup"
                required
                maxLength={64}
              />
            </label>
          ) : (
            <>
              <label>
                Role
                <select
                  name="role"
                  required
                  autoComplete="off"
                  value={role}
                  onChange={(e) => {
                    setRole(e.target.value);
                    setError("");
                    hideKey();
                  }}
                >
                  <option value="" disabled>
                    Choose your role
                  </option>
                  <option value="organiser">Organiser</option>
                  <option value="volunteer">Volunteer</option>
                </select>
              </label>
              <div className="key-entry">
                <div className="row">
                  <label htmlFor="staff-key">Access key</label>
                  <button
                    type="button"
                    className="link"
                    aria-controls="staff-review"
                    aria-expanded={shown}
                    onClick={toggleKey}
                  >
                    {shown ? "Hide key" : "Show key"}
                  </button>
                </div>
                <input
                  ref={keyRef}
                  id="staff-key"
                  type="password"
                  name="password"
                  required
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="current-password"
                  maxLength={150}
                  aria-describedby="key-guide key-count"
                  onInput={(e) => recount(e.currentTarget.value)}
                />
                <div id="staff-review" hidden={!shown} className="key-value">
                  {shown ? revealed || "Enter your key above to check it." : ""}
                </div>
                <div className="key-meta">
                  <small id="key-guide">Use 0–9 and A–F.</small>
                  <small id="key-count" aria-live="polite">
                    {size} / 40 characters
                  </small>
                </div>
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="notice danger">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? "Please wait…"
              : pending
                ? "Activate staff access"
                : "Sign in"}
          </button>
        </form>
      </section>
    </main>
  );
}
function Create({ cancel, done, onExpired }) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function submit(ev) {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(ev.currentTarget));
    data.capacity = Number(data.capacity);
    for (const k of ["starts", "deadline"])
      data[k] = Date.parse(data[k] + ":00+05:30");
    data.publish = ev.nativeEvent.submitter?.value === "publish";
    setBusy(true);
    setError("");
    try {
      done((await api("create", data)).id);
    } catch (err) {
      if (err.status === 401) onExpired();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel form-panel">
      <h2>Create event</h2>
      <p>All times use India Standard Time.</p>
      <form className="fields d-grid" onSubmit={submit}>
        <label>
          Event title
          <input name="title" required maxLength={100} />
        </label>
        <div className="pair">
          <label>
            Category
            <select name="category" defaultValue="Hackathon">
              {categories.map(({ key: k }) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Capacity
            <input
              type="number"
              name="capacity"
              min={1}
              max={100000}
              required
            />
          </label>
        </div>
        <label>
          Venue
          <select name="location" defaultValue="" required>
            <option value="" disabled>
              Choose a campus venue
            </option>
            {venues.map((venue) => (
              <option key={venue}>{venue}</option>
            ))}
          </select>
        </label>
        <div className="pair">
          <label>
            Start (IST)
            <input type="datetime-local" name="starts" required />
          </label>
          <label>
            Registration deadline (IST)
            <input type="datetime-local" name="deadline" required />
          </label>
        </div>
        <label>
          Description
          <textarea name="description" required rows="4" maxLength={800} />
        </label>
        {error && (
          <p role="alert" className="notice danger">
            {error}
          </p>
        )}
        <div className="actions">
          <button className="primary" disabled={busy} value="draft">
            Save draft
          </button>
          <button className="secondary" disabled={busy} value="publish">
            Publish event
          </button>
          <button
            className="link"
            type="button"
            disabled={busy}
            onClick={cancel}
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  );
}
function Roster({ event, revision, onExpired }) {
  const [rows, setRows] = useState(null),
    [error, setError] = useState(""),
    [filter, setFilter] = useState(""),
    [show, setShow] = useState(null);
  const dialog = useRef(null);
  useEffect(() => {
    const ac = new AbortController();
    setError("");
    api("roster?event=" + event.id, undefined, ac.signal)
      .then((data) => {
        if (!ac.signal.aborted) setRows(data);
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        if (err.status === 401) onExpired();
        else setError(err.message);
      });
    return () => ac.abort();
  }, [event.id, revision, onExpired]);
  useEffect(() => {
    if (show) dialog.current.showModal();
  }, [show]);
  const filtered = (rows || []).filter((row) =>
    [row.name, row.email, row.id]
      .join(" ")
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  return (
    <section className="panel roster">
      <div className="row">
        <h2>Participants</h2>
        <a
          className="secondary"
          href={"/api/export?event=" + event.id}
          download
        >
          <Download size={16} />
          Export CSV
        </a>
      </div>
      <input
        type="search"
        aria-label="Search participants"
        placeholder="Search by name, email or ID"
        value={filter}
        onChange={(ev) => setFilter(ev.target.value)}
      />
      <small>
        The CSV contains the full event roster. Only share a pass after checking
        the attendee’s identity.
      </small>
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      <div className="scroll table-responsive">
        <table className="w-100">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Registration ID</th>
              <th>Check-in (IST)</th>
              <th>Pass</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td>{r.email}</td>
                <td>
                  <code>{r.id}</code>
                </td>
                <td>
                  {r.stamp ? (
                    <span className="stamp">{when(r.stamp)}</span>
                  ) : (
                    "Absent"
                  )}
                </td>
                <td>
                  <button className="link" onClick={() => setShow(r)}>
                    <Ticket size={15} /> View pass
                  </button>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={5}>
                  {!rows
                    ? "Loading…"
                    : filter
                      ? "No matching participants."
                      : "No registrations yet."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <dialog
        ref={dialog}
        aria-label="Participant pass"
        onClose={() => setShow(null)}
      >
        <button className="link" onClick={() => dialog.current.close()}>
          Close
        </button>
        {show && <Pass pass={show} event={event} />}
      </dialog>
    </section>
  );
}
export default function Staff({ onSession }) {
  const [session, setSession] = useState(null),
    [error, setError] = useState(""),
    [events, setEvents] = useState([]),
    [id, select] = useState(
      () =>
        Number(new URLSearchParams(window.location.search).get("event")) || 0,
    );
  const [mode, setMode] = useState("roster"),
    [rev, reload] = useState(0),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false);
  const role = session?.role,
    admin = role === "organiser" || role === "admin";
  useEffect(() => {
    if (session) onSession(session);
  }, [session, onSession]);
  const expired = useCallback(() => {
    setEvents([]);
    setLoaded(false);
    setSession((previous) => ({
      role: null,
      pending: false,
      shared: previous?.shared,
    }));
    setError("Session expired. Please sign in again.");
  }, []);
  useEffect(() => {
    let cancelled = false;
    api("session")
      .then((data) => {
        if (!cancelled) setSession(data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!role || role === "participant") return;
    const ac = new AbortController();
    api("staff/events?samples=1", undefined, ac.signal)
      .then((list) => {
        if (!ac.signal.aborted) {
          setEvents(list);
          setLoaded(true);
          setError("");
        }
      })
      .catch((err) => {
        if (!ac.signal.aborted) {
          if (err.status === 401) expired();
          else setError(err.message);
        }
      });
    return () => ac.abort();
  }, [role, rev, expired]);
  const event = events.find((e) => e.id === id) || events[0];
  const scan = mode === "scan" || !admin;
  const refresh = () => reload((n) => n + 1);
  async function logout() {
    setBusy(true);
    try {
      await api("logout", {});
      if (session.user) {
        window.location.replace("/account");
        return;
      }
      setEvents([]);
      select(0);
      setMode("roster");
      setError("");
      setLoaded(false);
      setSession((previous) => ({
        role: null,
        pending: false,
        shared: previous?.shared,
      }));
    } catch {
      setError("Sign-out failed. Reconnect and try again.");
    } finally {
      setBusy(false);
    }
  }
  async function publish() {
    setBusy(true);
    try {
      await api("publish", { event: event.id });
      refresh();
    } catch (err) {
      if (err.status === 401) expired();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (!session)
    return (
      <main className="wrap">
        {error ? (
          <p role="alert">
            {error}{" "}
            <a className="link" href="/staff">
              Retry
            </a>
          </p>
        ) : (
          "Opening staff area…"
        )}
      </main>
    );
  if (role === "participant")
    return (
      <main className="wrap narrow">
        <h1>Staff access required</h1>
        <p>Ask the administrator to assign a staff role to your account.</p>
        <Link className="link" to="/account">
          My account →
        </Link>
      </main>
    );
  if (!role && session.shared === false)
    return (
      <main className="wrap narrow">
        <h1>Staff login</h1>
        <p>
          {error ||
            "Use your personal staff account. Shared keys have been retired."}
        </p>
        <Link className="primary" to="/account">
          Sign in
        </Link>
        <Link className="link" to="/account?mode=accept">
          Use invitation code
        </Link>
      </main>
    );
  if (!role)
    return (
      <SignIn
        pending={session.pending}
        message={error}
        onLogin={(s) => {
          setError("");
          setSession({ ...session, ...s });
        }}
      />
    );
  return (
    <main className="wrap staff">
      {role === "admin" && (
        <Link className="back-button" to="/admin">
          ← Admin dashboard
        </Link>
      )}
      <div className="row">
        <div>
          <span className="section-label">EVENTSPHERE STAFF</span>
          <h1>{admin ? "Organiser dashboard" : "Volunteer check-in"}</h1>
          {session.user ? (
            <small>
              {session.user.name} · @{session.user.username}
            </small>
          ) : (
            <small>
              Shared key session ·{" "}
              <Link className="link" to="/account">
                Personal sign-in
              </Link>
            </small>
          )}
        </div>
        <div className="actions">
          {admin && mode !== "create" && (
            <button className="primary" onClick={() => setMode("create")}>
              <Plus size={17} /> Create event
            </button>
          )}
          <button className="secondary" disabled={busy} onClick={logout}>
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
      {error && (
        <p className="notice danger" role="alert">
          {error}{" "}
          <button className="link" onClick={refresh}>
            Retry
          </button>
        </p>
      )}
      {admin && mode === "create" ? (
        <Create
          cancel={() => setMode("roster")}
          onExpired={expired}
          done={(newId) => {
            select(newId);
            setMode("roster");
            setLoaded(false);
            refresh();
          }}
        />
      ) : event ? (
        <>
          <section className="panel summary">
            <div className="row">
              <label className="choose">
                Select event
                <select
                  value={event.id}
                  onChange={(e) => {
                    select(+e.target.value);
                    if (
                      !events.find((item) => item.id === +e.target.value)
                        ?.published
                    )
                      setMode("roster");
                    setError("");
                    refresh();
                  }}
                >
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                      {e.archived
                        ? " · Archived"
                        : e.published
                          ? ""
                          : " · Draft"}{" "}
                      · {e.sample ? e.location : timing(e)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="actions">
                {admin &&
                  (event.published ? (
                    <button
                      className="primary"
                      onClick={() => {
                        setMode(scan ? "roster" : "scan");
                        refresh();
                      }}
                    >
                      <ScanLine size={17} />
                      {scan ? "Back to roster" : "Open check-in"}
                    </button>
                  ) : (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={publish}
                    >
                      Publish draft
                    </button>
                  ))}
                <button className="secondary" onClick={refresh}>
                  <RefreshCw size={16} />
                  Refresh
                </button>
              </div>
            </div>

            <p>
              {event.location} · {timing(event)} ·{" "}
              {event.archived ? (
                "Archived · Existing passes only"
              ) : event.sample ? (
                <Link className="link" to={"/event/" + event.sample}>
                  View event →
                </Link>
              ) : (
                "Registration closes " +
                when(event.deadline - Number(event.date_only))
              )}
            </p>
            <div className="metrics">
              {[
                ["Capacity", event.capacity],
                ["Registered", event.booked],
                [
                  "Available",
                  event.archived
                    ? "Closed"
                    : Math.max(0, event.capacity - event.booked),
                ],
                ["Checked in", event.attended],
              ].map(([k, n]) => (
                <div key={k}>
                  <span>{k}</span>
                  <b>{n}</b>
                </div>
              ))}
            </div>
          </section>
          {scan && event.published === 1 ? (
            <Scanner
              key={event.id}
              event={event}
              onEntry={refresh}
              onExpired={expired}
            />
          ) : admin ? (
            <Roster
              key={event.id}
              event={event}
              revision={rev}
              onExpired={expired}
            />
          ) : null}
        </>
      ) : (
        <p>{loaded ? "No published events yet." : "Loading…"}</p>
      )}
    </main>
  );
}
