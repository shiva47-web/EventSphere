import { useState, useEffect, useCallback, useRef } from "react";
import {
  Routes,
  Route,
  Link,
  Navigate,
  useLocation,
  useParams,
} from "react-router-dom";
import { archived } from "./samples";
import { api } from "./core";
import { categories, readFavourites, savedKey } from "./catalog";
import {
  Header,
  Footer,
  Catalogue,
  EventDetail,
  titleFor,
} from "./pages/Discover";
import { SampleDetail } from "./pages/Samples";
import Registration, { MyPasses } from "./pages/Registration";
import Staff from "./pages/Staff";
import Account from "./pages/Account";
import Admin from "./pages/Admin";

import "./features.css";
import "./pages/accounts.css";
import "./App.css";
import "./pages/EventDetails.css";
// Preserve shared links and filter state, but never filter a campus by city.
function LegacyLink({ register = false }) {
  const { slug } = useParams();
  const { search, hash, state } = useLocation();
  const query = new URLSearchParams(search);
  query.delete("city");
  const pathname = slug
    ? (register ? "/register/" : "/event/") + encodeURIComponent(slug)
    : "/";
  return (
    <Navigate
      replace
      state={state}
      to={{
        pathname,
        search: query.toString(),
        hash: hash === "#samples" ? "#events" : hash,
      }}
    />
  );
}
function EventView({ events, ready, register, refresh, session, ...actions }) {
  const { id } = useParams();
  const event = events.find((e) => String(e.id) === id || e.sample === id);
  if (!event && archived.some((e) => e.slug === id || String(e.eventId) === id))
    return (
      <main className="wrap narrow">
        <h1>Registration closed</h1>
        <p>
          This event is no longer listed. If you registered earlier, your
          original pass is still available.
        </p>
        <div className="actions">
          <Link className="primary" to="/passes">
            My passes
          </Link>
          <Link className="link" to="/#events">
            Browse current events
          </Link>
        </div>
      </main>
    );
  if (!event)
    return (
      <main className="wrap">
        <h2>{ready ? "Event not available" : "Loading event…"}</h2>
        <Link className="link" to="/#events">
          Back to events
        </Link>
      </main>
    );
  if (!register && event.sample)
    return <SampleDetail key={event.id} event={event} {...actions} />;
  return register ? (
    <Registration
      key={event.id}
      event={event}
      refresh={refresh}
      user={session?.user}
    />
  ) : (
    <EventDetail key={id} event={event} actions={actions} />
  );
}
export default function App() {
  const { pathname } = useLocation();
  const [session, setSession] = useState(null),
    [sessionError, setSessionError] = useState("");
  const authRequest = useRef(null);
  const onSession = useCallback((s) => {
    authRequest.current?.abort();
    setSession(s);
    setSessionError("");
  }, []);
  useEffect(() => {
    if (pathname === "/staff" || pathname === "/staff/") return;
    const read = () => {
      if (document.hidden) return;
      authRequest.current?.abort();
      const ac = new AbortController();
      authRequest.current = ac;
      api("session", undefined, ac.signal)
        .then((s) => {
          if (!ac.signal.aborted) {
            setSession(s);
            setSessionError("");
          }
        })
        .catch((err) => {
          if (!ac.signal.aborted) {
            setSession(null);
            setSessionError(err.message);
          }
        });
    };
    read();
    document.addEventListener("visibilitychange", read);
    window.addEventListener("pageshow", read);
    return () => {
      authRequest.current?.abort();
      document.removeEventListener("visibilitychange", read);
      window.removeEventListener("pageshow", read);
    };
  }, [pathname]);
  const [events, setEvents] = useState(null),
    [error, setError] = useState("");
  const active = useRef(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const ac = (active.current = new AbortController());
    try {
      const data = await api("events?samples=1", undefined, ac.signal);
      if (!ac.signal.aborted) {
        setEvents(data);
        setError("");
      }
    } catch (err) {
      if (err.name !== "AbortError") setError(err.message);
    }
  }, []);
  const staff = /^\/(staff|admin|account)\/?$/.test(pathname);
  useEffect(() => {
    if (staff) return;
    refresh();
    const poll = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      active.current?.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [pathname, staff, refresh]);
  const [favourites, keep] = useState(readFavourites);
  const [notice, notify] = useState("");
  const toastTimer = useRef(null);
  useEffect(() => {
    function sync(ev) {
      if (ev.key === savedKey) keep(readFavourites());
    }
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage", sync);
      clearTimeout(toastTimer.current);
    };
  }, []);
  function toggleFavourite(event) {
    const remove = favourites.includes(event.id);
    const next = remove
      ? favourites.filter((id) => id !== event.id)
      : [event.id, ...favourites];
    keep(next);
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
      notify(
        remove ? "Removed from saved events" : "Event saved on this device",
      );
    } catch {
      notify("Browser storage unavailable. Changes last until you reload.");
    }
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => notify(""), 2300);
  }
  useEffect(() => {
    document.title = titleFor(pathname, events || []) + " · EventSphere";
  }, [pathname, events]);
  const props = {
    events: events || [],
    ready: !!events,
    favourites,
    toggleFavourite,
  };
  const detail = { ...props, refresh, session };
  const auth = { session, onSession, error: sessionError };
  return (
    <>
      <Header session={session} favourites={favourites} />
      {!staff && error && (
        <p role="alert" className="notice danger">
          {error}{" "}
          <button className="link" onClick={refresh}>
            Retry
          </button>
        </p>
      )}
      <Routes>
        <Route path="/" element={<Catalogue {...props} />} />
        <Route
          path="/technology"
          element={<Navigate replace to="/#events" />}
        />
        <Route path="/other" element={<Navigate replace to="/#events" />} />
        <Route path="/events" element={<LegacyLink />} />
        <Route path="/saved" element={<Catalogue {...props} saved />} />
        {categories.map((c) => (
          <Route
            key={c.slug}
            path={"/" + c.slug}
            element={<Catalogue {...props} topic={c} />}
          />
        ))}
        <Route path="/sample/:slug" element={<LegacyLink />} />
        <Route
          path="/sample/:slug/register"
          element={<LegacyLink register />}
        />
        <Route path="/event/:id" element={<EventView {...detail} />} />
        <Route
          path="/register/:id"
          element={<EventView {...detail} register />}
        />
        <Route
          path="/passes"
          element={
            <MyPasses
              events={events || []}
              key={session?.user?.id || "guest"}
              user={session?.user}
            />
          }
        />
        <Route path="/staff" element={<Staff onSession={onSession} />} />
        <Route path="/account" element={<Account {...auth} />} />
        <Route path="/admin" element={<Admin {...auth} />} />
        <Route
          path="*"
          element={
            <main className="wrap">
              <h1>Page not found</h1>
              <Link to="/">Back to events</Link>
            </main>
          }
        />
      </Routes>
      <Footer />
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
}
