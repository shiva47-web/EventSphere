import { useState, useEffect } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import {
    QrCode,
    Users,
    UserCheck,
    Clock,
    Search,
    CheckCircle,
    XCircle,
    RefreshCw
} from "lucide-react";

import "./VolunteerDashboard.css";

const API_URL = "http://localhost:5000/api/attendance";

function VolunteerDashboard() {
    const [registrationId, setRegistrationId] = useState("");
    const [participant, setParticipant] = useState(null);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");
    const [statistics, setStatistics] = useState({
        total_registrations: 0,
        checked_in: 0,
        remaining: 0
    });

    const [scannerOpen, setScannerOpen] = useState(false);
    const [loading, setLoading] = useState(false);

    // Fetch attendance statistics
    const fetchStatistics = async () => {
        try {
            const response = await fetch(`${API_URL}/stats`);
            const data = await response.json();

            if (data.success) {
                setStatistics(data.statistics);
            }
        } catch (error) {
            console.error("Statistics error:", error);
        }
    };

    useEffect(() => {
        fetchStatistics();
    }, []);

    // Verify registration and mark attendance
    const verifyParticipant = async (id) => {
        const cleanId = id.trim();

        if (!cleanId) {
            setMessage("Please enter a registration ID.");
            setMessageType("error");
            return;
        }

        setLoading(true);
        setMessage("");
        setParticipant(null);

        try {
            const response = await fetch(`${API_URL}/check-in`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    registration_id: cleanId
                })
            });

            const data = await response.json();

            if (data.success) {
                setParticipant({
                    ...data.participant,
                    checked_in_at: data.checked_in_at
                });

                setMessage(data.message);
                setMessageType("success");

                fetchStatistics();
            } else {
                setParticipant(data.participant || null);
                setMessage(data.message);
                setMessageType("error");
            }
        } catch (error) {
            setMessage("Unable to connect to the server.");
            setMessageType("error");
        } finally {
            setLoading(false);
        }
    };

    // Handle manual form
    const handleSubmit = (event) => {
        event.preventDefault();
        verifyParticipant(registrationId);
    };

    // QR scanner
    useEffect(() => {
        if (!scannerOpen) return;

        const scanner = new Html5QrcodeScanner(
            "qr-reader",
            {
                fps: 10,
                qrbox: { width: 250, height: 250 }
            },
            false
        );

        scanner.render(
            (decodedText) => {
                scanner.clear();
                setScannerOpen(false);
                setRegistrationId(decodedText);
                verifyParticipant(decodedText);
            },
            () => {}
        );

        return () => {
            scanner.clear().catch(() => {});
        };
    }, [scannerOpen]);

    const formatDate = (date) => {
        if (!date) return "Not available";

        return new Date(date).toLocaleString("en-IN", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Kolkata"
        });
    };

    return (
        <div className="volunteer-page">

            {/* Header */}
            <header className="volunteer-header">
                <div>
                    <h1>EventSphere</h1>
                    <p>Volunteer Check-in Portal</p>
                </div>

                <div className="volunteer-status">
                    <span></span>
                    Volunteer Dashboard
                </div>
            </header>

            <main className="volunteer-container">

                {/* Welcome */}
                <section className="volunteer-welcome">
                    <div>
                        <span className="welcome-label">
                            EVENT MANAGEMENT
                        </span>

                        <h2>Welcome, Volunteer!</h2>

                        <p>
                            Scan participant QR passes or enter their
                            registration ID to verify attendance.
                        </p>
                    </div>

                    <QrCode size={65} />
                </section>

                {/* Statistics */}
                <section className="attendance-stats">

                    <div className="stat-card">
                        <div className="stat-icon blue">
                            <Users />
                        </div>

                        <div>
                            <p>Total Registrations</p>
                            <h3>{statistics.total_registrations}</h3>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon green">
                            <UserCheck />
                        </div>

                        <div>
                            <p>Checked In</p>
                            <h3>{statistics.checked_in}</h3>
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-icon orange">
                            <Clock />
                        </div>

                        <div>
                            <p>Remaining</p>
                            <h3>{statistics.remaining}</h3>
                        </div>
                    </div>

                </section>

                {/* Check-in section */}
                <section className="checkin-section">

                    <div className="section-heading">
                        <div>
                            <h2>Participant Verification</h2>
                            <p>Verify a participant's event registration.</p>
                        </div>

                        <button
                            className="refresh-btn"
                            onClick={fetchStatistics}
                        >
                            <RefreshCw size={16} />
                            Refresh
                        </button>
                    </div>

                    {/* QR Scanner */}
                    <div className="scanner-box">

                        <div className="scanner-title">
                            <QrCode size={23} />
                            <h3>Scan QR Code</h3>
                        </div>

                        <p>
                            Use your device camera to scan the
                            participant's registration pass.
                        </p>

                        {!scannerOpen ? (
                            <button
                                className="scan-btn"
                                onClick={() => setScannerOpen(true)}
                            >
                                <QrCode size={19} />
                                Start QR Scanner
                            </button>
                        ) : (
                            <div className="scanner-area">
                                <div id="qr-reader"></div>

                                <button
                                    className="stop-scan-btn"
                                    onClick={() => setScannerOpen(false)}
                                >
                                    Stop Scanner
                                </button>
                            </div>
                        )}

                    </div>

                    {/* Manual registration */}
                    <div className="manual-box">

                        <div className="scanner-title">
                            <Search size={23} />
                            <h3>Manual Verification</h3>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <input
                                type="text"
                                placeholder="Enter Registration ID (ES-...)"
                                value={registrationId}
                                onChange={(event) =>
                                    setRegistrationId(event.target.value)
                                }
                            />

                            <button type="submit" disabled={loading}>
                                {loading ? "Verifying..." : "Verify & Check In"}
                            </button>
                        </form>

                    </div>

                    {/* Message */}
                    {message && (
                        <div className={`verification-message ${messageType}`}>
                            {messageType === "success"
                                ? <CheckCircle size={20} />
                                : <XCircle size={20} />
                            }

                            <span>{message}</span>
                        </div>
                    )}

                    {/* Participant details */}
                    {participant && (
                        <div className="participant-card">

                            <div className="participant-heading">
                                <UserCheck size={24} />
                                <h3>Participant Details</h3>
                            </div>

                            <div className="participant-details">
                                <p>
                                    <strong>Name:</strong>
                                    {participant.participant_name}
                                </p>

                                <p>
                                    <strong>Email:</strong>
                                    {participant.email}
                                </p>

                                <p>
                                    <strong>Phone:</strong>
                                    {participant.phone}
                                </p>

                                <p>
                                    <strong>Registration ID:</strong>
                                    {participant.registration_id}
                                </p>

                                <p>
                                    <strong>Event:</strong>
                                    {participant.event_title}
                                </p>

                                <p>
                                    <strong>Venue:</strong>
                                    {participant.venue}
                                </p>

                                <p>
                                    <strong>Event Date:</strong>
                                    {formatDate(participant.event_date)}
                                </p>

                                {participant.checked_in_at && (
                                    <p>
                                        <strong>Checked In At:</strong>
                                        {formatDate(participant.checked_in_at)}
                                    </p>
                                )}
                            </div>

                        </div>
                    )}

                </section>

            </main>

            <footer className="volunteer-footer">
                EventSphere © 2026 | Event Registration & Management
            </footer>

        </div>
    );
}

export default VolunteerDashboard;