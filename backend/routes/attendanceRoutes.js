const express = require("express");
const router = express.Router();

const pool = require("../config/db");

const {
    authenticateToken,
    authorizeRoles
} = require("../middleware/authMiddleware");

// ------------------------------------
// GET ATTENDANCE STATISTICS
// ADMIN ONLY
// ------------------------------------

router.get(
    "/stats",
    authenticateToken,
    authorizeRoles("admin"),
    async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT
                    (SELECT COUNT(*) FROM registrations) AS total_registrations,

                    (SELECT COUNT(*) FROM attendance) AS checked_in,

                    (
                        (SELECT COUNT(*) FROM registrations) -
                        (SELECT COUNT(*) FROM attendance)
                    ) AS remaining
            `);

            res.json({
                success: true,
                statistics: result.rows[0]
            });

        } catch (error) {
            console.error("Statistics error:", error.message);

            res.status(500).json({
                success: false,
                message: "Unable to fetch attendance statistics"
            });
        }
    }
);


// ------------------------------------
// POST QR VERIFICATION AND CHECK-IN
// ADMIN AND VOLUNTEER ONLY
// ------------------------------------

router.post(
    "/check-in",
    authenticateToken,
    authorizeRoles("admin", "volunteer"),
    async (req, res) => {

        const { registration_id } = req.body;

        if (
            !registration_id ||
            typeof registration_id !== "string" ||
            !registration_id.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid registration ID is required"
            });
        }

        let client;

        try {
            client = await pool.connect();

            await client.query("BEGIN");

            // Find registration and event details
            const result = await client.query(
                `SELECT
                    r.registration_id,
                    r.participant_name,
                    r.email,
                    r.phone,
                    e.title AS event_title,
                    e.event_date,
                    e.venue
                 FROM registrations r
                 JOIN events e ON r.event_id = e.id
                 WHERE r.registration_id = $1
                 FOR UPDATE OF r`,
                [registration_id.trim()]
            );

            // Registration not found
            if (result.rows.length === 0) {
                await client.query("ROLLBACK");

                return res.status(404).json({
                    success: false,
                    message: "Invalid registration ID"
                });
            }

            const participant = result.rows[0];

            // Check whether participant already checked in
            const existing = await client.query(
                `SELECT id
                 FROM attendance
                 WHERE registration_id = $1`,
                [registration_id.trim()]
            );

            if (existing.rows.length > 0) {
                await client.query("ROLLBACK");

                return res.status(409).json({
                    success: false,
                    message: "Participant has already checked in",
                    participant
                });
            }

            // Mark attendance
            const attendance = await client.query(
                `INSERT INTO attendance (registration_id)
                 VALUES ($1)
                 RETURNING checked_in_at`,
                [registration_id.trim()]
            );

            await client.query("COMMIT");

            return res.status(200).json({
                success: true,
                message: "Attendance marked successfully",
                participant,
                checked_in_at: attendance.rows[0].checked_in_at
            });

        } catch (error) {

            if (client) {
                await client.query("ROLLBACK").catch(() => {});
            }

            console.error("Check-in error:", error.message);

            if (error.code === "23505") {
                return res.status(409).json({
                    success: false,
                    message: "Participant has already checked in"
                });
            }

            return res.status(500).json({
                success: false,
                message: "Unable to process check-in"
            });

        } finally {

            if (client) {
                client.release();
            }

        }
    }
);

module.exports = router;