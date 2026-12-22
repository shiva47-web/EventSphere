const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// Get all events
router.get("/", async (req, res) => {
    try {
        const result = await pool.query(
            "SELECT * FROM events ORDER BY id ASC"
        );

        res.json({
            success: true,
            events: result.rows
        });
    } catch (error) {
        console.error("Error fetching events:", error.message);

        res.status(500).json({
            success: false,
            message: "Unable to fetch events"
        });
    }
});

// Register participant for an event
router.post("/:id/register", async (req, res) => {
    const eventId = Number(req.params.id);
    const { participant_name, email, phone } = req.body;

    // Validate input
    if (!Number.isInteger(eventId) || eventId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid event ID"
        });
    }

    if (!participant_name || !email || !phone) {
        return res.status(400).json({
            success: false,
            message: "Please fill in all fields"
        });
    }

    const name = participant_name.trim();
    const userEmail = email.trim().toLowerCase();
    const userPhone = phone.trim();

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEmail)) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid name and email"
        });
    }

    if (!/^[0-9]{10,15}$/.test(userPhone)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid phone number (10–15 digits)"
        });
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // Lock the event row to safely check capacity
        const eventResult = await client.query(
            "SELECT * FROM events WHERE id = $1 FOR UPDATE",
            [eventId]
        );

        if (eventResult.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                success: false,
                message: "Event not found"
            });
        }

        const event = eventResult.rows[0];

        // Check registration deadline
        if (new Date(event.registration_deadline) <= new Date()) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                success: false,
                message: "Registration deadline has passed"
            });
        }

        // Check duplicate registration
        const duplicate = await client.query(
            `SELECT id FROM registrations
             WHERE event_id = $1 AND LOWER(email) = $2`,
            [eventId, userEmail]
        );

        if (duplicate.rows.length > 0) {
            await client.query("ROLLBACK");

            return res.status(409).json({
                success: false,
                message: "You have already registered for this event"
            });
        }

        // Check event capacity
        const countResult = await client.query(
            "SELECT COUNT(*) FROM registrations WHERE event_id = $1",
            [eventId]
        );

        const registeredCount = Number(countResult.rows[0].count);

        if (registeredCount >= event.capacity) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                success: false,
                message: "Sorry, this event is full"
            });
        }

        // Generate unique registration ID
        const registrationId =
            "ES-" + Date.now() + "-" +
            Math.floor(1000 + Math.random() * 9000);

        // Save registration
        const result = await client.query(
            `INSERT INTO registrations
             (registration_id, participant_name, email, phone, event_id)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                registrationId,
                name,
                userEmail,
                userPhone,
                eventId
            ]
        );

        await client.query("COMMIT");

        res.status(201).json({
            success: true,
            message: "Registration successful!",
            registration: result.rows[0]
        });

    } catch (error) {
        await client.query("ROLLBACK");

        console.error("Registration error:", error.message);

        if (error.code === "23505") {
            return res.status(409).json({
                success: false,
                message: "You have already registered for this event"
            });
        }

        res.status(500).json({
            success: false,
            message: "Registration failed. Please try again."
        });

    } finally {
        client.release();
    }
});

module.exports = router;