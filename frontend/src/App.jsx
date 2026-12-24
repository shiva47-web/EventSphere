import events from "./events";
import { useEffect, useState } from "react";
import { Routes, Route, Link, useLocation } from "react-router-dom";
import Registration from "./pages/Registration";
import EventDetails from "./pages/EventDetails";
import "./pages/EventDetails.css";
import {
  CalendarDays,
  MapPin,
  Search,
  ArrowRight,
  Users,
  Ticket,
  Menu,
  X
} from "lucide-react";

import "./App.css";

function Home({ events }) {
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  
  const filteredEvents = events.filter(function (event) {
    return (
      event.title.toLowerCase().includes(search.toLowerCase()) ||
      event.category.toLowerCase().includes(search.toLowerCase()) ||
      event.location.toLowerCase().includes(search.toLowerCase())
    );
  });

  function handleSearch(event) {
    event.preventDefault();
  }

  return (
    <div className="app">

      {/* NAVBAR */}
      <nav className="navbar">
        <a href="#home" className="logo">
          <span className="logo-icon">E</span>
          EventSphere<span className="logo-dot">.</span>
        </a>

        <button
          className="menu-button"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>

        <div className={`nav-links ${menuOpen ? "active" : ""}`}>
          <a href="#home" onClick={() => setMenuOpen(false)}>Home</a>
          <a href="#events" onClick={() => setMenuOpen(false)}>Explore Events</a>
          <a href="#about" onClick={() => setMenuOpen(false)}>About</a>
          <a href="#contact" onClick={() => setMenuOpen(false)}>Contact</a>
        </div>

        <div className="nav-actions">
          <button className="login-button">Login</button>
          <button className="signup-button">Get Started</button>
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="hero" id="home">
        <div className="hero-content">
          <div className="hero-tag">
            <span></span> YOUR NEXT EXPERIENCE STARTS HERE
          </div>

          <h1>
            Discover Events.
            <br />
            <span>Make Memories.</span>
          </h1>

          <p>
            Find exciting events, connect with amazing people,
            and turn your free time into unforgettable experiences.
          </p>

          <form className="search-box" onSubmit={handleSearch}>
            <Search size={21} />

            <input
              type="text"
              placeholder="Search events, categories or locations..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <button type="submit">Explore</button>
          </form>

          <div className="hero-stats">
            <div>
              <h3>500+</h3>
              <span>Events hosted</span>
            </div>

            <div>
              <h3>10K+</h3>
              <span>Happy participants</span>
            </div>

            <div>
              <h3>50+</h3>
              <span>Communities</span>
            </div>
          </div>
        </div>

        <div className="hero-image">
          <img
            src="https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=1000"
            alt="People enjoying a live event"
          />

          <div className="floating-card">
            <div className="floating-icon">
              <CalendarDays />
            </div>
            <div>
              <strong>Find your next event</strong>
              <span>Something exciting awaits!</span>
            </div>
          </div>
        </div>
      </section>

      {/* EVENTS SECTION */}
      <section className="events-section" id="events">
        <div className="section-heading">
          <div>
            <span className="section-label">WHAT'S HAPPENING</span>
            <h2>Explore Popular Events</h2>
            <p>Discover experiences worth showing up for.</p>
          </div>

          <a href="#events" className="view-all">
            View all events <ArrowRight size={17} />
          </a>
        </div>

        <div className="events-grid">
          {filteredEvents.length > 0 ? (
            filteredEvents.map(function (event) {
              return (
                <div className="event-card" key={event.id}>
                  <div className="event-image">
                    <img src={event.image} alt={event.title} />
                    <span className={`category ${event.color}`}>
                      {event.category}
                    </span>
                  </div>

                  <div className="event-details">
                    <h3>{event.title}</h3>

                    <div className="event-info">
                      <CalendarDays size={16} />
                      <span>{event.date}</span>
                    </div>

                    <div className="event-info">
                      <MapPin size={16} />
                      <span>{event.location}</span>
                    </div>

                    <div className="event-bottom">
                      <span>
                        <Users size={16} /> {event.remaining == null ? `${event.seats} total seats` : event.remaining === 0 ? "Sold out" : `${event.remaining} seats available`}
                      </span>

                      <Link to={`/event/${event.id}`} className="register-button">
  View Event <ArrowRight size={15} />
</Link>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <p className="no-events">No events found. Try another search.</p>
          )}
        </div>
      </section>

      {/* ABOUT SECTION */}
      <section className="about-section" id="about">
        <div className="about-icon">
          <Ticket size={35} />
        </div>

        <span className="section-label">ABOUT EVENTSPHERE</span>
        <h2>One platform. Endless experiences.</h2>

        <p>
          EventSphere makes event management simple.
          Organisers can manage events, participants can register,
          and volunteers can verify attendance using digital passes.
        </p>
      </section>

      {/* FOOTER */}
      <footer id="contact">
        <div className="footer-logo">
          <span className="logo-icon">E</span>
          EventSphere<span className="logo-dot">.</span>
        </div>

        <p>Bringing people and experiences together.</p>

        <span className="copyright">
          © 2026 EventSphere. All rights reserved.
        </span>
      </footer>

    </div>
  );
}

function App() {
  const { pathname } = useLocation();
  const [remaining, setRemaining] = useState(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    let timer;
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/availability", {
          signal: controller.signal, cache: "no-store"
        });
        if (!response.ok) throw new Error("Availability unavailable");
        const rows = await response.json();
        if (active) setRemaining(new Map(rows.map(row => [row.id, row.seats])));
      } catch {
        if (active) setRemaining(null);
      } finally {
        if (active) timer = setTimeout(refresh, 15000);
      }
    }
    refresh();
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [pathname, revision]);

  const listings = events.map(event => ({ ...event, remaining: remaining?.get(event.id) }));
  return (
    <Routes>
      <Route path="/" element={<Home events={listings} />} />
      <Route path="/event/:id" element={<EventDetails events={listings} />} />
      <Route path="/register/:id" element={
        <Registration key={pathname} events={listings} onRefresh={() => setRevision(n => n + 1)} />
      } />
      <Route path="*" element={<div className="details-page"><h2>Page not found</h2><Link to="/">Go Home</Link></div>} />
    </Routes>
  );
}

export default App;