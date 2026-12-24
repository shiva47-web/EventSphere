const express = require("express");
const cors = require("cors");
require("dotenv").config();

const pool = require("./config/db");

// Import API routes
const eventRoutes = require("./routes/eventRoutes");
const attendanceRoutes = require("./routes/attendanceRoutes");
const authRoutes = require("./routes/authRoutes");

// Import authentication middleware
const {
    authenticateToken,
    authorizeRoles
} = require("./middleware/authMiddleware");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// ------------------------------------
// HOME ROUTE
// ------------------------------------

app.get("/", (req, res) => {
    res.send("EventSphere Backend is Running!");
});

// ------------------------------------
// DATABASE CONNECTION TEST
// ------------------------------------

app.get("/api/test-db", async (req, res) => {
    try {
        const result = await pool.query("SELECT NOW()");

        res.json({
            success: true,
            message: "PostgreSQL connected successfully!",
            databaseTime: result.rows[0].now
        });

    } catch (error) {
        console.error("Database Error:", error.message);

        res.status(500).json({
            success: false,
            message: "Database connection failed"
        });
    }
});

// ------------------------------------
// AUTHENTICATION TEST ROUTES
// ------------------------------------

// Check whether user is logged in
app.get(
    "/api/auth/profile",
    authenticateToken,
    (req, res) => {
        res.json({
            success: true,
            message: "Authentication successful!",
            user: req.user
        });
    }
);

// Admin-only test route
app.get(
    "/api/auth/admin-test",
    authenticateToken,
    authorizeRoles("admin"),
    (req, res) => {
        res.json({
            success: true,
            message: "Admin access granted!"
        });
    }
);

// ------------------------------------
// APPLICATION API ROUTES
// ------------------------------------

app.use("/api/events", eventRoutes);

app.use("/api/attendance", attendanceRoutes);

app.use("/api/auth", authRoutes);

// ------------------------------------
// 404 ROUTE
// ------------------------------------

app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: "API route not found"
    });
});

// ------------------------------------
// GLOBAL ERROR HANDLER
// ------------------------------------

app.use((error, req, res, next) => {
    console.error("Server Error:", error);

    res.status(500).json({
        success: false,
        message: "Internal server error"
    });
});

// ------------------------------------
// START SERVER
// ------------------------------------

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log("-----------------------------------");
    console.log("EventSphere Backend Started");
    console.log(`Server: http://localhost:${PORT}`);
    console.log("Database: PostgreSQL");
    console.log("Events API: /api/events");
    console.log("Attendance API: /api/attendance");
    console.log("Authentication API: /api/auth");
    console.log("Profile API: /api/auth/profile");
    console.log("Admin Test API: /api/auth/admin-test");
    console.log("-----------------------------------");
});