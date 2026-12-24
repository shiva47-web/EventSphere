import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { User, Mail, Lock, UserPlus } from "lucide-react";
import "./Auth.css";

function Signup() {
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        name: "",
        email: "",
        password: ""
    });

    const [message, setMessage] = useState("");
    const [loading, setLoading] = useState(false);

    const handleChange = (event) => {
        setFormData({
            ...formData,
            [event.target.name]: event.target.value
        });
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        setLoading(true);
        setMessage("");

        try {
            const response = await fetch(
                "http://localhost:5000/api/auth/register",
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
                throw new Error(data.message);
            }

            alert("Account created successfully! Please login.");

            navigate("/login");

        } catch (error) {
            setMessage(error.message || "Registration failed.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">

            <div className="auth-card">

                <Link to="/" className="auth-brand">
                    EventSphere
                </Link>

                <div className="auth-heading">
                    <h1>Create Account</h1>
                    <p>Join EventSphere and discover exciting events.</p>
                </div>

                <form onSubmit={handleSubmit}>

                    <label>Full Name</label>

                    <div className="auth-input">
                        <User size={19} />
                        <input
                            type="text"
                            name="name"
                            placeholder="Enter your name"
                            value={formData.name}
                            onChange={handleChange}
                            required
                        />
                    </div>

                    <label>Email Address</label>

                    <div className="auth-input">
                        <Mail size={19} />
                        <input
                            type="email"
                            name="email"
                            placeholder="Enter your email"
                            value={formData.email}
                            onChange={handleChange}
                            required
                        />
                    </div>

                    <label>Password</label>

                    <div className="auth-input">
                        <Lock size={19} />
                        <input
                            type="password"
                            name="password"
                            placeholder="Minimum 8 characters"
                            value={formData.password}
                            onChange={handleChange}
                            minLength={8}
                            required
                        />
                    </div>

                    {message && (
                        <div className="auth-error">
                            {message}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="auth-submit"
                        disabled={loading}
                    >
                        <UserPlus size={18} />
                        {loading ? "Creating Account..." : "Create Account"}
                    </button>

                </form>

                <p className="auth-switch">
                    Already have an account?
                    <Link to="/login"> Login</Link>
                </p>

                <Link to="/" className="auth-home">
                    Back to Homepage
                </Link>

            </div>

        </div>
    );
}

export default Signup;