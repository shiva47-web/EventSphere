import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogIn, Mail, Lock } from "lucide-react";
import "./Auth.css";

function Login() {
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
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
                "http://localhost:5000/api/auth/login",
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

            // Store login information
            localStorage.setItem("token", data.token);
            localStorage.setItem("user", JSON.stringify(data.user));

            // Redirect according to role
            if (data.user.role === "admin") {
                navigate("/admin");
            } else if (data.user.role === "volunteer") {
                navigate("/volunteer");
            } else if (data.user.role === "organiser") {
                navigate("/organiser");
            } else {
                navigate("/");
            }

        } catch (error) {
            setMessage(error.message || "Login failed.");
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
                    <h1>Welcome Back!</h1>
                    <p>Login to continue your event experience.</p>
                </div>

                <form onSubmit={handleSubmit}>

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
                            placeholder="Enter your password"
                            value={formData.password}
                            onChange={handleChange}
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
                        <LogIn size={18} />
                        {loading ? "Logging in..." : "Login"}
                    </button>

                </form>

                <p className="auth-switch">
                    Don't have an account?
                    <Link to="/signup"> Create Account</Link>
                </p>

                <Link to="/" className="auth-home">
                    Back to Homepage
                </Link>

            </div>

        </div>
    );
}

export default Login;