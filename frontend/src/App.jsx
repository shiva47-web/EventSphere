import { useState, useEffect } from "react";
import { Routes, Route, Link } from "react-router-dom";
import AdminDashboard from "./pages/AdminDashboard";
import EventDetails from "./pages/EventDetails";
import Register from "./pages/Register";
import VolunteerDashboard from "./pages/VolunteerDashboard";
import "./pages/EventDetails.css";
import "./pages/Register.css";
import "./App.css";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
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

function App() {
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  // Events received from PostgreSQL
  const [events, setEvents] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Images for different events
  const eventImages = [
    "https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800",
    "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=800",
    "https://images.unsplash.com/photo-1515187029135-18ee286d815b?w=800"
  ];

  // Category colours
  const categoryColors = {
    Technology: "blue",
    Workshop: "purple",
    Business: "orange"
  };

  // Convert database date into Indian date format
  function formatDate(dateValue) {
    return new Date(dateValue).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Kolkata"
    });
  }

  // Get events from backend API
  useEffect(() => {
    async function fetchEvents() {
      try {
        const response = await fetch("http://localhost:5000/api/events");

        if (!response.ok) {
          throw new Error("Unable to load events");
        }

        const data = await response.json();

        if (data.success) {
          // Convert database records into frontend event objects
          const formattedEvents = data.events.map(function (event, index) {
            return {
              ...event,
              date: formatDate(event.event_date),
              location: event.venue,
              seats: event.capacity,
              image: eventImages[index % eventImages.length],
              color: categoryColors[event.category] || "blue"
            };
          });

          setEvents(formattedEvents);
        } else {
          setError("Unable to load events.");
        }

      } catch (error) {
        console.error("Event loading error:", error.message);
        setError("Unable to connect to the server. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    fetchEvents();
  }, []);

  // Search events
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

  // Homepage
  function HomePage() {
    return (
      <div className="app">

        {/* NAVBAR */}
        <nav className="navbar">

          <Link to="/" className="logo">
            <span className="logo-icon">E</span>
            EventSphere<span className="logo-dot">.</span>
          </Link>

          <button
            className="menu-button"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>

          <div className={`nav-links ${menuOpen ? "active" : ""}`}>
            <Link to="/" onClick={() => setMenuOpen(false)}>Home</Link>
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
                <h3>{events.length}</h3>
                <span>Events available</span>
              </div>

              <div>
                <h3>
                  {events.reduce((total, event) => total + event.seats, 0)}
                </h3>
                <span>Total capacity</span>
              </div>

              <div>
                <h3>24/7</h3>
                <span>Explore anytime</span>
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

            {loading ? (

              <p className="no-events">Loading events...</p>

            ) : error ? (

              <p className="no-events">{error}</p>

            ) : filteredEvents.length > 0 ? (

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
                          <Users size={16} />
                          {event.seats} seats
                        </span>

                        <Link
                          to={`/event/${event.id}`}
                          className="register-button"
                        >
                          View Event <ArrowRight size={15} />
                        </Link>

                      </div>

                    </div>

                  </div>

                );

              })

            ) : (

              <p className="no-events">
                No events found. Try another search.
              </p>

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

  return (
    <Routes>

      {/* Homepage */}
      <Route
        path="/"
        element={<HomePage />}
      />

      {/* Event details */}
      <Route
        path="/event/:id"
        element={<EventDetails events={events} />}
      />

      {/* Participant registration */}
      <Route
        path="/register/:id"
        element={<Register events={events} />}
      />
      <Route
    path="/volunteer"
    element={<VolunteerDashboard />}
/>
<Route path="/admin" element={<AdminDashboard />} />
<Route path="/login" element={<Login />} />
<Route path="/signup" element={<Signup />} />
    </Routes>
  );
}

export default App;