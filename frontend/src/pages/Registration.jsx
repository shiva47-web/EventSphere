import { campusVenue } from "../venues";
import { samples, archived } from "../samples";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, Printer, Ticket } from "lucide-react";
import { api, saved, save, state, seats, timing } from "../core";

export function Pass({ pass, event }) {
  const venue =
    event?.location ??
    samples.find((s) => s.eventId === pass.event)?.location ??
    archived.find((s) => s.eventId === pass.event)?.location ??
    campusVenue(pass.location);
  return (
    <article className="pass">
      <header>
        <span className="section-label">EVENTSPHERE · ENTRY PASS</span>
        <h2>{event?.title || pass.title}</h2>
        <dl className="pass-details">
          <dt className="visually-hidden">Date and time</dt>
          <dd className="d-inline">
            {event ? timing(event) : pass.event < 0 ? timing(pass) : pass.date}
          </dd>
          <dt className="visually-hidden">Venue</dt>
          <dd className="d-inline">
            <span aria-hidden="true"> · </span>
            {venue}
          </dd>
        </dl>
      </header>
      <section>
        <strong>{pass.name}</strong>
        <QRCodeSVG
          value={pass.id}
          level="M"
          size={202}
          marginSize={4}
          title="Entry QR code"
        />
        <code>{pass.id}</code>
        <small>Valid for one entry. Keep this pass private.</small>
        <button className="primary" onClick={() => window.print()}>
          <Printer size={17} />
          Print / Save PDF
        </button>
      </section>
    </article>
  );
}
export function MyPasses({ events, user }) {
  const [local, setLocal] = useState(saved),
    [remote, setRemote] = useState([]),
    [id, setId] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [revision, reload] = useState(0);
  const [linking, setLinking] = useState(false);
  const uid = user?.id;
  useEffect(() => {
    if (!uid) return;
    const ac = new AbortController();
    api("account/passes", undefined, ac.signal)
      .then((rows) => {
        if (!ac.signal.aborted)
          setRemote(
            rows.map((p) => ({ ...p, account: true, date: timing(p) })),
          );
      })
      .catch((err) => {
        if (!ac.signal.aborted) {
          setRemote([]);
          setError(err.message);
        }
      });
    return () => ac.abort();
  }, [uid, revision]);
  const passes = [
    ...remote,
    ...local.filter((l) => !remote.some((r) => r.id === l.id)),
  ];
  const item = passes.find((p) => p.id === id);
  function remove() {
    if (
      !window.confirm(
        "Remove the saved copy from this device? Your registration and any account copy will stay active.",
      )
    )
      return;
    const next = local.filter((a) => a.id !== id);
    if (save(next)) {
      setLocal(next);
      setId("");
      setStatus("Device copy removed.");
    } else setError("Unable to update browser storage.");
  }
  async function link(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await api("account/link", { ...data, userId: uid });
      setStatus(
        "Pass linked. The same QR code is now available on your other devices.",
      );
      setLinking(false);
      reload((n) => n + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="wrap narrow">
      <Link className="back-button" to="/#events">
        ← Explore events
      </Link>
      <h1>My passes</h1>
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      {item ? (
        <>
          <Pass pass={item} event={events.find((e) => e.id === item.event)} />
          <div className="actions">
            <button className="secondary" onClick={() => setId("")}>
              All passes
            </button>
            {local.some((p) => p.id === id) && (
              <button className="link" onClick={remove}>
                Remove device copy
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {user ? (
            <>
              <div className="row">
                <p>Signed in as @{user.username}</p>
                <button
                  className="secondary"
                  onClick={() => {
                    setError("");
                    setStatus("");
                    setLinking(!linking);
                  }}
                >
                  {linking ? "Cancel" : "Link existing pass"}
                </button>
              </div>
              {linking && (
                <section className="panel form-panel">
                  <h2>Link a pass</h2>
                  <p>
                    Use the email from your registration and the ID below your
                    QR code. A pass can belong to one account.
                  </p>
                  <form className="fields d-grid" onSubmit={link}>
                    <label>
                      Registration email
                      <input
                        className="form-control"
                        name="email"
                        type="email"
                        required
                        maxLength={254}
                      />
                    </label>
                    <label>
                      Registration ID
                      <input
                        className="form-control"
                        name="id"
                        autoComplete="off"
                        required
                        maxLength={32}
                        placeholder="16 characters"
                      />
                    </label>
                    <button className="primary" disabled={busy}>
                      Link pass
                    </button>
                  </form>
                </section>
              )}
            </>
          ) : (
            <>
              <p>
                These copies are saved on this device. Sign in to link an
                existing pass or open passes saved to your account.
              </p>
              <Link to="/account" className="link">
                Sign in or create account →
              </Link>
            </>
          )}
          {status && (
            <p role="status" className="notice verified">
              {status}
            </p>
          )}
          <section className="pass-list">
            {passes.map((p) => (
              <button className="panel" key={p.id} onClick={() => setId(p.id)}>
                <Ticket />
                <span>
                  <strong>{p.title}</strong>
                  <small>
                    {p.name} · {p.event < 0 ? timing(p) : p.date}
                  </small>
                  <small>
                    {p.account ? "Account" : "This device"}
                    {p.stamp ? " · Checked in" : ""}
                  </small>
                </span>
                →
              </button>
            ))}
            {!passes.length && (
              <p className="panel">No passes saved here yet.</p>
            )}
          </section>
          <p>
            Lost your pass? Ask the organiser to verify your identity and
            reprint it.
          </p>
        </>
      )}
    </main>
  );
}
export default function Registration({ event, refresh, user }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [pass, setPass] = useState(null);
  async function register(ev) {
    ev.preventDefault();
    if (busy || pass || state(event)) return;
    const data = new FormData(ev.currentTarget);
    setBusy(true);
    setError("");
    try {
      const result = await api("registrations", {
        name: data.get("name"),
        email: data.get("email"),
        eventId: event.id,
        sample: event.sample,
        saveTo: data.has("account") ? user?.id : undefined,
      });
      if (!result.pass)
        throw new Error(
          "Registration received. Ask your organiser for the pass before trying again.",
        );
      const p = {
        ...result.pass,
        title: event.title,
        date: timing(event),
        location: event.location,
      };
      setPass(p);
      if (data.has("store") ? !save([p, ...saved()]) : !data.has("account"))
        setError(
          "This pass is not saved in your browser. Print it or save a PDF now.",
        );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      refresh();
    }
  }
  return (
    <main className="wrap narrow">
      <Link className="back-button" to={"/event/" + (event.sample || event.id)}>
        ← Back to event
      </Link>
      {pass ? (
        <>
          <h1 className="confirmed" role="status">
            <CheckCircle2 /> Registration confirmed
          </h1>
          {error && <p className="notice">{error}</p>}
          <Pass pass={pass} event={event} />
          <Link className="link" to="/passes">
            My passes →
          </Link>
        </>
      ) : (
        <section className="panel form-panel">
          <span className="section-label">EVENT REGISTRATION</span>
          <h1>Register for {event.title}</h1>
          <p>
            {timing(event)} · {event.location}
          </p>
          <p className="availability">{seats(event)}</p>
          {error && (
            <p className="danger notice" role="alert">
              {error}
            </p>
          )}
          {!state(event) && (
            <form className="fields d-grid" onSubmit={register}>
              <label>
                Name
                <input
                  className="form-control"
                  required
                  name="name"
                  defaultValue={user?.name || ""}
                  autoComplete="name"
                  maxLength={100}
                />
              </label>
              <label>
                Email
                <input
                  className="form-control"
                  required
                  name="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                />
              </label>
              <small>
                The organiser stores your name and email for registration,
                duplicate checks and attendance. Volunteers can verify your name
                using your pass.
              </small>
              {user && (
                <label className="inline d-flex align-items-center">
                  <input type="checkbox" name="account" defaultChecked /> Save
                  to my account (@{user.username})
                </label>
              )}
              <label className="inline d-flex align-items-center">
                <input
                  key={user?.id || "guest"}
                  type="checkbox"
                  name="store"
                  defaultChecked={!user}
                />
                Save a copy on this device after sign-out. Uncheck on shared
                devices.
              </label>
              <button disabled={busy} className="primary">
                {busy ? "Registering…" : "Register"}
              </button>
            </form>
          )}
        </section>
      )}
    </main>
  );
}
