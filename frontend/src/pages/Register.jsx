import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import {
    CalendarDays,
    MapPin,
    User,
    Mail,
    Phone,
    ArrowLeft,
    Ticket,
    CheckCircle
} from "lucide-react";

import "./Register.css";

function Register({ events }) {
    const { id } = useParams();
    const navigate = useNavigate();

    const event = events.find((item) => item.id === Number(id));

    const [formData, setFormData] = useState({
        participant_name: "",
        email: "",
        phone: ""
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [registration, setRegistration] = useState(null);

    if (!event) {
        return (
            <div className="register-page">
                <div className="register-message">
                    <h2>Event not found</h2>
                    <button onClick={() => navigate("/")}>
                        Back to Events
                    </button>
                </div>
            </div>
        );
    }

    function handleChange(e) {
        const { name, value } = e.target;

        setFormData({
            ...formData,
            [name]: value
        });
    }

    async function handleSubmit(e) {
        e.preventDefault();

        setError("");
        setLoading(true);

        try {
            const response = await fetch(
                `http://localhost:5000/api/events/${id}/register`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(formData)
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Registration failed");
            }

            setRegistration(data.registration);

        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    if (registration) {
        return (
            <div className="register-page">
                <div className="success-card">

                    <div className="success-icon">
                        <CheckCircle size={55} />
                    </div>

                    <h1>Registration Successful!</h1>

                    <p>
                        Your seat has been successfully reserved.
                    </p>

                   <div className="registration-ticket">

    <span>Your Registration ID</span>

    <h2>{registration.registration_id}</h2>

    <div className="qr-pass">
        <QRCodeSVG
            value={registration.registration_id}
            size={180}
            level="H"
            includeMargin={true}
        />

        <p>Scan this QR code for event verification</p>
    </div>

    <div className="ticket-details">
        <p>
            <strong>Name:</strong> {registration.participant_name}
        </p>

        <p>
            <strong>Email:</strong> {registration.email}
        </p>

        <p>
            <strong>Event:</strong> {event.title}
        </p>
    </div>

</div>
                    <button
                        className="back-home-btn"
                        onClick={() => navigate("/")}
                    >
                        Back to Home
                    </button>

                </div>
            </div>
        );
    }

    return (
        <div className="register-page">

            <div className="register-container">

                <button
                    className="back-button"
                    onClick={() => navigate(`/event/${id}`)}
                >
                    <ArrowLeft size={18} />
                    Back to Event
                </button>

                <div className="register-heading">
                    <span className="register-label">
                        EVENT REGISTRATION
                    </span>

                    <h1>Secure Your Spot!</h1>

                    <p>
                        Complete your details to register for this event.
                    </p>
                </div>

                <div className="register-content">

                    <div className="event-summary">

                        <div className="summary-icon">
                            <Ticket size={35} />
                        </div>

                        <h2>{event.title}</h2>

                        <p>{event.category}</p>

                        <div className="summary-info">
                            <div>
                                <CalendarDays size={18} />
                                <span>{event.date}</span>
                            </div>

                            <div>
                                <MapPin size={18} />
                                <span>{event.location}</span>
                            </div>
                        </div>

                        <div className="summary-note">
                            <CheckCircle size={17} />
                            Registration is subject to availability.
                        </div>

                    </div>

                    <div className="register-form-card">

                        <h2>Participant Details</h2>

                        <p className="form-description">
                            Enter your information below.
                        </p>

                        <form onSubmit={handleSubmit}>

                            <div className="form-group">
                                <label>Full Name</label>

                                <div className="input-wrapper">
                                    <User size={19} />

                                    <input
                                        type="text"
                                        name="participant_name"
                                        placeholder="Enter your full name"
                                        value={formData.participant_name}
                                        onChange={handleChange}
                                        maxLength="100"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Email Address</label>

                                <div className="input-wrapper">
                                    <Mail size={19} />

                                    <input
                                        type="email"
                                        name="email"
                                        placeholder="Enter your email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        maxLength="150"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label>Phone Number</label>

                                <div className="input-wrapper">
                                    <Phone size={19} />

                                    <input
                                        type="tel"
                                        name="phone"
                                        placeholder="Enter your phone number"
                                        value={formData.phone}
                                        onChange={handleChange}
                                        pattern="[0-9]{10,15}"
                                        maxLength="15"
                                        required
                                    />
                                </div>
                            </div>

                            {error && (
                                <div className="register-error">
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                className="register-submit"
                                disabled={loading}
                            >
                                {loading
                                    ? "Registering..."
                                    : "Complete Registration"}
                            </button>

                        </form>

                        <p className="privacy-note">
                            Your registration details will be stored securely
                            in our database.
                        </p>

                    </div>

                </div>

            </div>

        </div>
    );
}

export default Register;