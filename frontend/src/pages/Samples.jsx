import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Copy,
  QrCode,
  Download,
  MapPin,
} from "lucide-react";
import { sampleFor } from "../samples";
import { topicFor } from "../catalog";
import Like from "./Like";
import { seats, state, timing } from "../core";
import "./Samples.css";

// Vite emits URLs only. A catalogue card fetches the small image and the
// full poster is reserved for its detail page and the download link.
const art = import.meta.glob("../posters/*.{webp,jpg}", {
  eager: true,
  import: "default",
});
const poster = (s, format) => art["../posters/" + s.slug + "." + format];
export function PosterCard({ s, actions }) {
  const { pathname, search } = useLocation();
  return (
    <article className="sample-card" id={"preview-" + s.slug}>
      <Link
        to={"/event/" + s.slug}
        state={{ back: pathname + search + "#preview-" + s.slug }}
        aria-label={"View " + s.title + " · " + s.category.toLowerCase()}
      >
        <h3 className="visually-hidden">{s.title}</h3>
        <div className="sample-art">
          <img
            src={poster(s, "webp")}
            loading="lazy"
            decoding="async"
            width="480"
            height="600"
            alt={s.title + " — " + s.subject}
          />
        </div>
        <div className="sample-meta">
          <span>
            <MapPin size={15} />
            {s.location}
          </span>
          <span className={state(s) ? "closed" : "seats"}>{seats(s)}</span>
          <ArrowUpRight size={18} />
        </div>
      </Link>
      <Like event={s} {...actions} />
    </article>
  );
}
function SampleStrip({ items, actions }) {
  const row = useRef(null);
  const [edges, setEdges] = useState({ before: false, after: true });
  useEffect(() => {
    const el = row.current;
    const update = () =>
      setEdges({
        before: el.scrollLeft > 2,
        after: el.scrollLeft + el.clientWidth < el.scrollWidth - 2,
      });
    const size = new ResizeObserver(update);
    size.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      el.removeEventListener("scroll", update);
      size.disconnect();
    };
  }, []);
  function move(direction) {
    const el = row.current;
    const stride = el.children[1].offsetLeft - el.children[0].offsetLeft;
    el.scrollBy({
      left: direction * stride,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <>
      <ul
        className="sample-grid list-unstyled"
        role="list"
        aria-label="Campus events"
        ref={row}
      >
        {items.map((s) => (
          <li className="d-grid" key={s.id}>
            <PosterCard s={s} actions={actions} />
          </li>
        ))}
      </ul>
      {items.length > 1 && items.length <= 3 && (
        <div className="sample-controls">
          <button
            type="button"
            className="glass"
            aria-label="Previous poster"
            onClick={() => move(-1)}
            disabled={!edges.before}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="glass"
            aria-label="Next poster"
            onClick={() => move(1)}
            disabled={!edges.after}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      )}
    </>
  );
}

export function SampleShelf({ items, actions }) {
  const { pathname, search } = useLocation();
  if (!items.length) return null;
  return (
    <section
      id="posters"
      className={
        "sample-section " +
        (items.length <= 3 ? "sample-row" : "sample-library")
      }
      aria-label="Event posters"
    >
      <SampleStrip key={pathname + search} items={items} actions={actions} />
    </section>
  );
}

export function SampleDetail({ favourites, toggleFavourite, event }) {
  const slug = event.sample,
    s = sampleFor(slug);
  const location = useLocation();
  const [copyState, setCopyState] = useState("");
  const url = window.location.origin + "/event/" + slug;
  async function share() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
    }
  }
  const category = topicFor(s),
    path = "/" + category.slug;
  const back = location.state?.back || path;
  const full = poster(s, "jpg");
  return (
    <main className="shell details-page sample-page">
      <Link className="back-button" to={back}>
        <ChevronLeft size={17} /> Back to events
      </Link>
      <article className="details-card preview-details">
        <div className="sample-cover">
          <img
            src={full}
            width="880"
            height="1100"
            alt={s.title + " poster · " + s.subject}
            fetchPriority="high"
          />
          <Like
            event={s}
            favourites={favourites}
            toggleFavourite={toggleFavourite}
            large
          />
        </div>
        <div className="details-content">
          <Link to={path} className="type-link">
            {category.label} <ArrowUpRight size={15} />
          </Link>
          <h1>{s.title}</h1>
          <dl className="event-meta d-flex align-items-center flex-wrap">
            <dt className="visually-hidden">Venue</dt>
            <dd>
              <MapPin size={17} />
              {event.location}
            </dd>
            <dt className="visually-hidden">Duration</dt>
            <dd>
              <Clock3 size={17} />
              {s.duration}
            </dd>
          </dl>
          <p>{s.description}</p>
          <div className="preview-info">
            <strong>{seats(event)}</strong>
            <span>{timing(event)}</span>
          </div>
          <div className="detail-actions">
            {!state(event) && (
              <Link className="cta" to={"/register/" + slug}>
                <QrCode size={19} /> Register for Event
              </Link>
            )}
            <button type="button" className="secondary" onClick={share}>
              <Copy size={16} />
              {copyState === "copied" ? "Link copied" : "Copy event link"}
            </button>
            <a
              className="text-link"
              href={full}
              download={"EventSphere-" + slug + ".jpg"}
            >
              <Download size={17} /> Download poster
            </a>
          </div>
          {copyState === "manual" && (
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
