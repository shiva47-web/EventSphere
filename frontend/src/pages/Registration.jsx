import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import "./Registration.css";

export default function Registration({ events, onRefresh }) {
  const { id } = useParams();
  const event = events.find(item => String(item.id) === id);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  if (!event) {
    return <main className="registration"><h1>Event not found</h1><Link to="/">Back to events</Link></main>;
  }
  const full = event.remaining === 0;
  async function handleSubmit(e) {
    e.preventDefault();
    if (busy || result?.ok || full) return;
    if (!name.trim()) {
      setResult({ ok: false, message: "Enter your name." });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: event.id, name: name.trim(), email: email.trim() })
      });
      const data = await response.json();
      if (response.status === 201 && data.message) {
        setResult({ ok: true, message: data.message });
      } else {
        setResult({ ok: false, message: data.error || "Unable to confirm registration." });
      }
      onRefresh();
    } catch {
      setResult({ ok: false, message: "Could not confirm registration. Check the API connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="registration">
      <Link to={`/event/${id}`}>Back to event</Link>
      <h1>Register for {event.title}</h1>
      <p>{event.date} · {event.location}</p>
      <p>Local demo. Your name and email are saved on the computer running the API.</p>
      {result?.ok ? (
        <p role="status">{result.message} You’re registered for {event.title}.</p>
      ) : full ? (
        <p role="status">Sold out. Registration is closed.</p>
      ) : (
        <form onSubmit={handleSubmit} aria-busy={busy}>
          {event.remaining != null && <p>{event.remaining} seats available</p>}
          <label htmlFor="name">Name</label>
          <input id="name" value={name} onChange={e => setName(e.target.value)}
            required maxLength={100} autoComplete="name" disabled={busy} />
          <label htmlFor="email">Email</label>
          <input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)}
            required maxLength={254} autoComplete="email" disabled={busy} />
          <button type="submit" disabled={busy}>{busy ? "Submitting..." : "Register"}</button>
          {result && <p role="alert">{result.message}</p>}
        </form>
      )}
    </main>
  );
}