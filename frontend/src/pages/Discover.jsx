import { samples, sampleTitle } from "../samples";
import admitLogo from "../branding/eventsphere-admit.png";
import { PosterCard, SampleShelf } from "./Samples";
import Like from "./Like";
import { useEffect, useRef, useState } from "react";
import {
  Link,
  NavLink,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  CalendarX2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Download,
  Heart,
  MapPin,
  Menu,
  Search,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  UserRound,
  UsersRound,
  X,
} from "lucide-react";
import { when, seats, state } from "../core";
import {
  atTime,
  categories,
  heroDate,
  inCategory,
  matchEvent,
  monthOf,
  onDate,
  topicFor,
  upcoming,
} from "../catalog";

const covers = import.meta.glob("../art/*.webp", {
  eager: true,
  import: "default",
});
const art = (name) => covers["../art/" + name + ".webp"];
const posters = import.meta.glob("../posters/*.jpg", {
  eager: true,
  import: "default",
});
const featuredPhotos = new Map([
  [
    1,
    {
      title: "Tech Innovation Summit",
      art: "summit",
      slug: "tech-innovation-summit",
      date: "15/01/2027",
      venue: "Outdoor Ground",
    },
  ],
  [
    2,
    {
      title: "Creative Design Workshop",
      art: "design",
      slug: "creative-design-workshop",
      date: "20/01/2027",
      venue: "Indoor Auditorium 1",
    },
  ],
  [
    3,
    {
      title: "Startup Connect 2027",
      art: "startup",
      slug: "startup-connect-2027",
      date: "25/01/2027",
      venue: "Indoor Auditorium 2",
    },
  ],
]);
function photoFor(e) {
  const photo = featuredPhotos.get(e.id);
  return photo && photo.title === e.title ? photo : null;
}
const cover = (e) => art(photoFor(e)?.art || topicFor(e).art);
// A dated print must match the current listing even if the event is rescheduled.
function printFor(e) {
  const photo = photoFor(e);
  if (
    !photo ||
    photo.venue !== e.location ||
    photo.date !==
      onDate(e, { day: "2-digit", month: "2-digit", year: "numeric" })
  )
    return null;
  return {
    href: posters["../posters/" + photo.slug + ".jpg"],
    slug: photo.slug,
  };
}
const pageLabel = (path) =>
  categories.find((c) => "/" + c.slug === path)?.label ||
  {
    "/": "Discover events",
    "/saved": "Saved events",
    "/account": "Account",
    "/admin": "Administration",
    "/passes": "My passes",
    "/staff": "Staff",
  }[path];
function Brand() {
  return (
    <Link to="/" className="brand" aria-label="EventSphere home">
      <img src={admitLogo} width="1504" height="348" alt="EventSphere" />
    </Link>
  );
}
function Finder({ current }) {
  const { pathname, search } = useLocation();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const value = params.get("q") || "";
  const input = useRef(null);
  const [space, setSpace] = useState(0);
  const saved = pathname === "/saved";
  const scope = current?.label.toLowerCase() || (saved ? "saved events" : "");
  useEffect(() => {
    const size = new ResizeObserver(([entry]) =>
      setSpace(entry.contentRect.width),
    );
    size.observe(input.current);
    return () => size.disconnect();
  }, []);
  useEffect(() => {
    const shortcut = (e) => {
      if (
        e.key !== "/" ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.target.isContentEditable ||
        /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
        document.querySelector("dialog[open]")
      )
        return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  function find(q) {
    const path = current || saved ? pathname : "/";
    const next = new URLSearchParams(search);
    next.delete("city");
    if (q) next.set("q", q);
    else next.delete("q");
    nav(path + (next.size ? "?" + next : ""), { replace: !!value });
  }
  return (
    <form
      className="finder"
      onSubmit={(e) => {
        e.preventDefault();
        find(value);
        input.current.blur();
      }}
      role="search"
    >
      <Search size={19} />
      <input
        ref={input}
        aria-label="Search events"
        placeholder={
          scope && space >= 154
            ? "Search " + scope
            : !scope && space >= 263
              ? "Search events, categories or venues"
              : "Search events"
        }
        autoComplete="off"
        value={value}
        onChange={(e) => find(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (value) find("");
            input.current.blur();
          }
        }}
      />
      {value ? (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => {
            find("");
            input.current.focus();
          }}
        >
          <X size={17} />
        </button>
      ) : (
        <kbd>/</kbd>
      )}
    </form>
  );
}
export function Header({ session, favourites }) {
  const role = session?.role,
    staffText =
      role === "admin"
        ? "Admin"
        : role === "organiser"
          ? "Dashboard"
          : role === "volunteer"
            ? "Check-in"
            : "Staff portal";
  const [menu, setMenu] = useState("");
  const { pathname, search, hash } = useLocation();
  const active = categories.find(
    (c) => "/" + c.slug === pathname.replace(/\/$/, ""),
  );
  const browse = ["/", "/saved"].includes(pathname) || active;
  const navRef = useRef(null);
  const current = useRef(null);
  useEffect(() => {
    setMenu("");
    if (!hash) window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, hash, search]);
  useEffect(() => {
    const row = navRef.current;
    const item = row?.querySelector('[aria-current="page"], .extra.selected');
    if (!row) return;
    function edges() {
      row.classList.toggle("fade-left", row.scrollLeft > 1);
      row.classList.toggle(
        "fade-right",
        row.scrollLeft + row.clientWidth < row.scrollWidth - 1,
      );
    }
    const reveal = () => {
      if (item && row.scrollWidth > row.clientWidth) {
        const x = item.offsetLeft + item.offsetWidth / 2 - row.clientWidth / 2;
        row.scrollLeft = Math.max(0, x);
      }
      edges();
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(row);
    if (item) observer.observe(item);
    row.addEventListener("scroll", edges, { passive: true });
    reveal();
    return () => {
      observer.disconnect();
      row.removeEventListener("scroll", edges);
    };
  }, [pathname]);
  useEffect(() => {
    if (!menu) return;
    function close(e) {
      if (
        e.key === "Escape" ||
        (!e.key && !e.target.closest("[data-nav-popup]"))
      ) {
        setMenu("");
        if (e.key === "Escape") current.current?.focus();
      }
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);
  function toggle(name, ev) {
    current.current = ev.currentTarget;
    setMenu(menu === name ? "" : name);
  }
  const allLinks = [
    ["/", "Home"],
    ...categories.map((c) => ["/" + c.slug, c.label]),
  ];
  const staff = role !== "participant" && (
    <Link to={role === "admin" ? "/admin" : "/staff"}>
      {staffText}
      <ArrowUpRight size={15} />
    </Link>
  );
  const stored = (
    <NavLink to="/saved">
      <Heart size={16} fill={favourites.length ? "currentColor" : "none"} />{" "}
      Saved{favourites.length > 0 && " (" + favourites.length + ")"}
    </NavLink>
  );
  const user = (
    <Link to="/account" className="signin">
      {session?.user ? (
        <>
          <UserRound size={17} />
          My account
        </>
      ) : (
        "Sign in"
      )}
    </Link>
  );
  const menuLinks = (list) =>
    list.map(([path, name]) => (
      <li key={path}>
        <NavLink to={path} end onClick={() => setMenu("")}>
          {name}
        </NavLink>
      </li>
    ));
  return (
    <header className={"masthead" + (!browse ? " compact" : "")}>
      <div className="shell topbar">
        <Brand />
        {browse ? (
          <Finder current={active} />
        ) : (
          <Link to="/#events" className="discover-all">
            <Compass size={17} />
            Explore events
          </Link>
        )}
        <div className="actions-top">
          <Link className="passes-link" to="/passes">
            <Ticket size={18} /> My passes
          </Link>
          {user}
          <button
            aria-label={menu === "menu" ? "Close menu" : "Menu"}
            aria-expanded={menu === "menu"}
            type="button"
            className="drawer-trigger"
            onClick={(e) => toggle("menu", e)}
            data-nav-popup
          >
            {menu === "menu" ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
        {menu === "menu" && (
          <nav
            data-nav-popup
            aria-label="Menu"
            className="pop drawer"
            onClick={() => setMenu("")}
          >
            {user}
            {stored}
            {staff}
            <ul
              className="list-unstyled"
              role="list"
              aria-label="Event categories"
            >
              {menuLinks(allLinks)}
            </ul>
            <Link to="/admin">Administrator</Link>
          </nav>
        )}
      </div>
      {browse && (
        <div className="navline">
          <div className="shell navrow">
            <nav className="category-nav" aria-label="Event categories">
              <ul
                ref={navRef}
                className="topics list-unstyled d-flex align-items-center"
                role="list"
              >
                {menuLinks(allLinks.slice(0, 5))}
                <li>
                  <button
                    type="button"
                    className={
                      "extra" +
                      (categories.indexOf(active) >= 4 ? " selected" : "")
                    }
                    onClick={(e) => toggle("more", e)}
                    aria-expanded={menu === "more"}
                    data-nav-popup
                  >
                    More <ChevronDown size={15} />
                  </button>
                </li>
              </ul>
            </nav>
            {menu === "more" && (
              <ul
                className="pop more list-unstyled"
                role="list"
                aria-label="More categories"
                data-nav-popup
              >
                {menuLinks(allLinks.slice(5))}
              </ul>
            )}
            <div className="quick-links">
              {stored}
              {staff}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
export function Footer() {
  const { pathname } = useLocation();
  return (
    <footer className="site-footer" id="contact">
      <div className="shell">
        <div className="footer-main">
          <Brand />
          <nav aria-label="Useful links">
            <Link to="/#events">Explore events</Link>
            <Link to="/saved">Saved events</Link>
            <Link to="/passes">My passes</Link>
            <Link to="/staff">Staff login</Link>
            <Link to="/admin">Administrator</Link>
          </nav>
        </div>
        {pathname === "/" && (
          <div className="pass-help" id="about">
            <ol
              className="list-unstyled d-inline"
              role="list"
              aria-label="Registration and check-in"
            >
              <li className="d-inline">Register with your name and email,</li>{" "}
              <li className="d-inline">then show your QR pass at check-in.</li>
            </ol>{" "}
            Lost your pass? Contact the event organiser.
          </div>
        )}
        <div className="legal">
          <span>© {new Date().getFullYear()} EventSphere</span>
          <span>Event dates & times in IST</span>
        </div>
      </div>
    </footer>
  );
}
function EventMeta({ event: e }) {
  const time = atTime(e);
  return (
    <dl className="event-meta d-flex align-items-center flex-wrap">
      <dt className="visually-hidden">Date and time</dt>
      <dd>
        <CalendarDays size={18} />
        {heroDate(e)}
        {time ? " · " + time : ""}
      </dd>
      <dt className="venue-label">
        <span className="visually-hidden">Venue</span>
      </dt>
      <dd>
        <MapPin size={18} />
        {e.location}
      </dd>
    </dl>
  );
}
function Spotlight({ items, actions }) {
  const [chosen, select] = useState(null);
  const i = Math.max(
    0,
    items.findIndex((e) => e.id === chosen),
  );
  const e = items[i],
    start = useRef(null);
  const slide = (d) => select(items[(i + d + items.length) % items.length].id);
  if (!e) return null;
  return (
    <section
      className="spotlight"
      aria-label="Featured events"
      aria-roledescription="carousel"
      onTouchStart={(ev) => {
        start.current = ev.touches[0];
      }}
      onTouchEnd={(ev) => {
        if (!start.current) return;
        const dx = ev.changedTouches[0].clientX - start.current.clientX,
          dy = ev.changedTouches[0].clientY - start.current.clientY;
        start.current = null;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4)
          slide(dx < 0 ? 1 : -1);
      }}
    >
      <div className="scene" key={e.id} aria-live="polite">
        <img
          src={cover(e)}
          alt=""
          className={e.id === 1 ? "summit-art" : ""}
          fetchPriority="high"
        />
        <div className="shade" />
        <div className="scene-info">
          <div className="feature-tag">
            <Sparkles size={15} fill="currentColor" />
            Featured event
          </div>
          <h1 className={e.title.length > 42 ? "long-title" : ""}>{e.title}</h1>
          <EventMeta event={e} />
          <div className="cta-row">
            <Link className="cta" to={"/event/" + e.id} state={{ back: "/" }}>
              View event <ArrowRight size={19} />
            </Link>
            <Like event={e} {...actions} large />
          </div>
        </div>
      </div>
      {items.length > 1 && (
        <>
          <ol
            className="steps list-unstyled"
            role="list"
            aria-label="Featured event slides"
          >
            {items.map((v, index) => (
              <li key={v.id}>
                <button
                  aria-label={"Feature " + v.title}
                  className={index === i ? "current" : ""}
                  aria-pressed={index === i}
                  onClick={() => select(v.id)}
                >
                  <span />
                </button>
              </li>
            ))}
          </ol>
          <div className="slide-controls">
            <button
              className="glass"
              aria-label="Previous featured event"
              onClick={() => slide(-1)}
            >
              <ChevronLeft size={21} />
            </button>
            <button
              className="glass"
              aria-label="Next featured event"
              onClick={() => slide(1)}
            >
              <ChevronRight size={21} />
            </button>
          </div>
        </>
      )}
    </section>
  );
}
function Cards({ items, actions }) {
  const { pathname, search } = useLocation();
  return (
    <ul
      role="list"
      aria-label="Events"
      className={
        items.some((e) => e.sample)
          ? "posters list-unstyled d-grid mixed-gallery sample-library"
          : "posters list-unstyled d-grid"
      }
    >
      {items.map((e) => (
        <li
          key={e.id}
          className={e.sample ? "d-grid" : "scheduled-item d-grid"}
        >
          {e.sample ? (
            <PosterCard s={e} actions={actions} />
          ) : (
            <article id={"listing-" + e.id} className="event-card">
              <div className="poster">
                <img src={cover(e)} alt="" loading="lazy" />
                <time className="date-tile">
                  <b>{onDate(e, { day: "2-digit" })}</b>
                  {onDate(e, { month: "short" })}
                </time>
                <Like event={e} {...actions} />
                <div className="type-badge">{e.category}</div>
              </div>
              <div className="card-copy">
                <h3>
                  <Link
                    to={"/event/" + e.id}
                    aria-label={"View Event – " + e.title}
                    state={{ back: pathname + search + "#listing-" + e.id }}
                  >
                    {e.title}
                    <ArrowUpRight size={19} />
                  </Link>
                </h3>
                <span>
                  <MapPin size={16} />
                  {e.location}
                </span>
                {items.length === 1 && (
                  <p className="single-description">{e.description}</p>
                )}
                <div className="card-status">
                  <span>
                    <CalendarDays size={15} />
                    {heroDate(e)}
                    {atTime(e) ? " · " + atTime(e) : ""}
                  </span>
                  <span className={state(e) ? "closed" : "seats"}>
                    {seats(e)}
                  </span>
                </div>
              </div>
            </article>
          )}
        </li>
      ))}
    </ul>
  );
}
function Loading() {
  return (
    <div className="placeholder" role="status">
      <span>Loading events…</span>
    </div>
  );
}
function NoEvents({ message, link, label, favourite }) {
  return (
    <section className="no-results">
      {favourite ? <Bookmark size={29} /> : <CalendarX2 size={29} />}
      <h2>{message}</h2>
      <Link to={link} className="text-link">
        {label} <ArrowRight size={17} />
      </Link>
    </section>
  );
}
function Picker({ label, value, change, children }) {
  return (
    <div className="picker">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {children}
      </select>
      <ChevronDown size={16} />
    </div>
  );
}
export function Catalogue({ events, ready, topic, saved = false, ...actions }) {
  const [p, set] = useSearchParams();
  const { hash, pathname, search } = useLocation();
  const home = !topic && !saved;
  const q = p.get("q") || "",
    month = p.get("month") || "",
    open = p.get("open") === "1",
    sort = p.get("sort") || "date";
  const filtered = !!(month || q || open);
  const included = (e) =>
    inCategory(e, topic) && (!saved || actions.favourites.includes(e.id));
  const dated = upcoming(events).filter(included);
  const featured = dated.filter((e) => !state(e)).slice(0, 5);
  // Keep each poster’s original saved ID while using the live booking count.
  const availability = new Map(
    events.filter((e) => e.sample).map((e) => [e.id, e]),
  );
  const posters = samples.filter(included).flatMap((s) => {
    const row = availability.get(s.eventId);
    return row?.sample === s.slug ? [{ ...row, ...s }] : [];
  });
  const matches = [...dated, ...posters].filter(
    (e) =>
      (!month || (!e.sample && monthOf(e) === month)) &&
      (!open || !state(e)) &&
      matchEvent(e, q),
  );
  if (sort === "spots")
    matches.sort((a, b) => b.capacity - b.booked - (a.capacity - a.booked));
  if (sort === "name") matches.sort((a, b) => a.title.localeCompare(b.title));
  const scheduled = matches.filter((e) => !e.sample);
  const pending = matches.filter((e) => e.sample);
  const mixedSort =
    scheduled.length > 0 &&
    pending.length > 0 &&
    ["name", "spots"].includes(sort);
  const heading = saved ? "Saved events" : topic?.label || "Events";
  const onlyPosters = ready && !dated.length && posters.length > 0;
  useEffect(() => {
    if (ready && hash)
      document
        .getElementById(hash === "#samples" ? "events" : hash.slice(1))
        ?.scrollIntoView({
          behavior: "instant",
          block: "start",
          inline: "nearest",
        });
  }, [ready, hash, pathname, search]);
  function update(key, v) {
    const next = new URLSearchParams(p);
    next.delete("city");
    if (v) next.set(key, v);
    else next.delete(key);
    set(next, { replace: true });
  }
  const path = topic ? "/" + topic.slug : saved ? "/saved" : "/";
  const monthChoices = [...new Set(dated.map(monthOf))];
  if (month && !monthChoices.includes(month)) monthChoices.push(month);
  return (
    <main
      className={
        "shell discovery catalog-page" + (onlyPosters ? " only-samples" : "")
      }
    >
      {home ? (
        ready &&
        !filtered &&
        dated.length > 0 && (
          <Spotlight
            items={featured.length ? featured : dated.slice(0, 5)}
            actions={actions}
          />
        )
      ) : (
        <section className="intro-banner">
          <img src={art(topic?.art || "summit")} alt="" fetchPriority="high" />
          <div className="crumbs">
            <Link to="/">Home</Link>
            <ChevronRight size={14} />
            {heading}
          </div>
          <h1>{heading}</h1>
          <p>{saved ? "Events you’ve saved in this browser." : topic.line}</p>
        </section>
      )}
      <div className="tools" id="events">
        <div className="filters-row">
          {monthChoices.length > 0 && (
            <Picker
              label="Filter by month"
              value={month}
              change={(v) => update("month", v)}
            >
              <option value="">All dates</option>
              {monthChoices.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </Picker>
          )}
          <button
            className="open-only"
            aria-pressed={open}
            onClick={() => update("open", open ? "" : "1")}
          >
            {open && <Check size={15} />}Open for registration
          </button>
          {filtered && (
            <Link className="text-link clear" to={path}>
              Clear filters
            </Link>
          )}
        </div>
        <div className="sort">
          <SlidersHorizontal size={15} />
          <Picker
            label="Sort events"
            value={sort}
            change={(v) => update("sort", v)}
          >
            <option value="date">
              {onlyPosters ? "Featured" : "Soonest first"}
            </option>
            <option value="spots">Most seats left</option>
            <option value="name">Name A–Z</option>
          </Picker>
        </div>
      </div>
      {!ready ? (
        <Loading />
      ) : matches.length ? (
        <>
          <div className="sample-head">
            <h2 className="result-summary" aria-live="polite">
              {q ? "Results for “" + q + "”" : "Events"}{" "}
              <span>{matches.length}</span>
            </h2>
          </div>
          {mixedSort ? (
            <Cards items={matches} actions={actions} />
          ) : (
            <>
              {scheduled.length > 0 && (
                <Cards items={scheduled} actions={actions} />
              )}
              {pending.length > 0 && (
                <SampleShelf items={pending} actions={actions} />
              )}
            </>
          )}
        </>
      ) : (
        <NoEvents
          message={
            filtered
              ? "No events match these filters"
              : saved
                ? "No saved events yet"
                : !topic
                  ? "No upcoming events yet"
                  : "No upcoming " +
                    heading.toLowerCase() +
                    (topic.key === "Business" ? " events" : "") +
                    " yet"
          }
          label={
            filtered
              ? "Clear filters"
              : saved || topic
                ? "Browse all events"
                : "Back to home"
          }
          link={filtered ? path : saved || topic ? "/#events" : "/"}
          favourite={saved}
        />
      )}
    </main>
  );
}
export function EventDetail({ event: e, actions }) {
  const location = useLocation();
  const [copied, set] = useState("");
  const back = location.state?.back || "/#events";
  const url = window.location.origin + "/event/" + e.id;
  const print = printFor(e);
  async function share() {
    try {
      await navigator.clipboard.writeText(url);
      set("Link copied");
    } catch {
      set("manual");
    }
  }
  return (
    <main
      className={
        print ? "shell details-page sample-page" : "shell details-page"
      }
    >
      <Link className="back-button" to={back}>
        <ChevronLeft size={17} />
        Back to events
      </Link>
      <article
        className={print ? "details-card preview-details" : "details-card"}
      >
        <div className={print ? "sample-cover" : "detail-picture"}>
          {print ? (
            <img
              src={print.href}
              alt={e.title + " poster"}
              width="880"
              height="1100"
              fetchPriority="high"
            />
          ) : (
            <img src={cover(e)} alt="" />
          )}
          <Like event={e} {...actions} large />
        </div>
        <div className="details-content">
          <Link to={"/" + topicFor(e).slug} className="type-link">
            {e.category}
            <ArrowUpRight size={15} />
          </Link>
          <h1>{e.title}</h1>
          <EventMeta event={e} />
          <p>{e.description}</p>
          <div className="detail-timing">
            <strong>
              <UsersRound size={17} />
              {seats(e)}
            </strong>
            <span>Register by {when(e.deadline - Number(e.date_only))}</span>
          </div>
          <div className="detail-actions">
            {state(e) ? (
              <button className="cta" disabled>
                {state(e)}
              </button>
            ) : (
              <Link className="cta" to={"/register/" + e.id}>
                Register for Event <ArrowRight size={19} />
              </Link>
            )}
            <button className="secondary" onClick={share}>
              <Copy size={16} />
              {copied === "Link copied" ? copied : "Copy event link"}
            </button>
            {print && (
              <a
                className="text-link"
                href={print.href}
                download={"EventSphere-" + print.slug + ".jpg"}
              >
                <Download size={17} /> Download poster
              </a>
            )}
          </div>
          {copied === "manual" && (
            <input
              aria-label="Event link"
              readOnly
              value={url}
              onFocus={(ev) => ev.target.select()}
            />
          )}
        </div>
      </article>
    </main>
  );
}
export function titleFor(path, events) {
  const sample = sampleTitle(path);
  if (sample) return sample;
  const id = path.match(/^\/(?:event|register)\/(\d+)/)?.[1];
  return (
    (id
      ? events.find((e) => String(e.id) === id)?.title
      : pageLabel(path.replace(/\/$/, "") || "/")) || "Events"
  );
}
