import { useEffect, useState } from "react";
import {
    CalendarDays,
    Users,
    UserCheck,
    Clock,
    RefreshCw,
    MapPin,
    PlusCircle
} from "lucide-react";

import "./AdminDashboard.css";

const API_URL = "http://localhost:5000/api";

function AdminDashboard() {
    const [events, setEvents] = useState([]);
    const [statistics, setStatistics] = useState({
        total_registrations: 0,
        checked_in: 0,
        remaining: 0
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchDashboardData = async () => {
        setLoading(true);
        setError("");

        try {
            const [eventResponse, statsResponse] = await Promise.all([
                fetch(`${API_URL}/events`),
                fetch(`${API_URL}/attendance/stats`)
            ]);

            if (!eventResponse.ok || !statsResponse.ok) {
                throw new Error("Unable to load dashboard data.");
            }

            const eventData = await eventResponse.json();
            const statsData = await statsResponse.json();

            setEvents(Array.isArray(eventData) ? eventData : eventData.events || []);

            if (statsData.success) {
                setStatistics(statsData.statistics);
            }
        } catch (err) {
            setError(err.message || "Something went wrong.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDashboardData();
    }, []);

    const formatDate = (date) => {
        if (!date) return "Date unavailable";

        return new Date(date).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Kolkata"
        });
    };

    return (
        <div className="admin-page">

            <header className="admin-header">
                <div>
                    <h1>EventSphere</h1>
                    <p>Administration Portal</p>
                </div>

                <span className="admin-badge">Admin Dashboard</span>
            </header>

            <main className="admin-container">

                <section className="admin-welcome">
                    <div>
                        <span>CONTROL CENTER</span>
                        <h2>Welcome, Administrator!</h2>
                        <p>
                            Manage events, monitor registrations and
                            track participant attendance.
                        </p>
                    </div>

                    <CalendarDays size={65} />
                </section>

                <div className="admin-section-title">
                    <div>
                        <h2>Overview</h2>
                        <p>Current platform statistics</p>
                    </div>

                    <button
                        className="admin-refresh"
                        onClick={fetchDashboardData}
                        disabled={loading}
                    >
                        <RefreshCw size={16} />
                        Refresh
                    </button>
                </div>

                {error && (
                    <div className="admin-error">
                        {error}
                    </div>
                )}

                <section className="admin-stats">

                    <div className="admin-stat-card">
                        <div className="admin-stat-icon purple">
                            <CalendarDays />
                        </div>
                        <div>
                            <p>Total Events</p>
                            <h3>{loading ? "..." : events.length}</h3>
                        </div>
                    </div>

                    <div className="admin-stat-card">
                        <div className="admin-stat-icon blue">
                            <Users />
                        </div>
                        <div>
                            <p>Total Registrations</p>
                            <h3>
                                {loading ? "..." : statistics.total_registrations}
                            </h3>
                        </div>
                    </div>

                    <div className="admin-stat-card">
                        <div className="admin-stat-icon green">
                            <UserCheck />
                        </div>
                        <div>
                            <p>Checked In</p>
                            <h3>
                                {loading ? "..." : statistics.checked_in}
                            </h3>
                        </div>
                    </div>

                    <div className="admin-stat-card">
                        <div className="admin-stat-icon orange">
                            <Clock />
                        </div>
                        <div>
                            <p>Remaining</p>
                            <h3>
                                {loading ? "..." : statistics.remaining}
                            </h3>
                        </div>
                    </div>

                </section>

                <section className="admin-events">

                    <div className="admin-section-title">
                        <div>
                            <h2>Event Management</h2>
                            <p>Events currently available on EventSphere</p>
                        </div>

                        <span className="event-count">
                            {events.length} Events
                        </span>
                    </div>

                    {loading ? (
                        <p className="admin-empty">Loading events...</p>
                    ) : events.length === 0 ? (
                        <p className="admin-empty">No events found.</p>
                    ) : (
                        <div className="admin-event-list">

                            {events.map((event) => (
                                <div
                                    className="admin-event-card"
                                    key={event.id}
                                >
                                    <div className="admin-event-icon">
                                        <CalendarDays size={23} />
                                    </div>

                                    <div className="admin-event-info">
                                        <h3>{event.title}</h3>

                                        <p>
                                            {event.category || "General Event"}
                                        </p>

                                        <div className="admin-event-meta">
                                            <span>
                                                <MapPin size={14} />
                                                {event.venue}
                                            </span>

                                            <span>
                                                <CalendarDays size={14} />
                                                {formatDate(event.event_date)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="admin-capacity">
                                        <span>Capacity</span>
                                        <strong>{event.capacity}</strong>
                                    </div>
                                </div>
                            ))}

                        </div>
                    )}

                </section>

            </main>

            <footer className="admin-footer">
                EventSphere © 2026 | Administration Portal
            </footer>

        </div>
    );
}

export default AdminDashboard;