import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import events from "./src/events.js";
function send(res, status, data) { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(data)); }
export function createApp(dbPath = join(dirname(fileURLToPath(import.meta.url)), "registrations.sqlite")) {
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE IF NOT EXISTS registrations (id INTEGER PRIMARY KEY, event_id INTEGER NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(event_id, email))");
    const duplicate = db.prepare("SELECT 1 FROM registrations WHERE event_id = ? AND email = ?");
    const count = db.prepare("SELECT COUNT(*) AS total FROM registrations WHERE event_id = ?");
    const insert = db.prepare("INSERT INTO registrations (event_id, name, email) VALUES (?, ?, ?)");
    const server = http.createServer(async (req, res) => {
        try {
            if (req.method === "GET" && req.url === "/api/availability") {
                const remaining = events.map(({ id, seats }) => ({
                    id, seats: Math.max(0, seats - count.get(id).total)
                }));
                return send(res, 200, remaining);
            }
            if (req.method !== "POST" || req.url !== "/api/registrations") return send(res, 404, { error: "Not found." });
            if ((req.headers["content-type"] || "").split(";")[0] !== "application/json") { req.resume(); return send(res, 415, { error: "Send JSON." }); }
            const chunks = []; let size = 0;
            for await (const chunk of req) { size += chunk.length; if (size <= 4096) chunks.push(chunk); }
            if (size > 4096) return send(res, 413, { error: "Request too large." });
            let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return send(res, 400, { error: "Invalid JSON." }); }
            if (!body || !Number.isInteger(body.eventId) || typeof body.name !== "string" || typeof body.email !== "string") return send(res, 400, { error: "Invalid fields." });
            const name = body.name.trim(); const email = body.email.trim().toLowerCase();
            if (!name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: "Enter a valid name and email." });
            const event = events.find((item) => item.id === body.eventId);
            if (!event) return send(res, 404, { error: "Event not found." });
            db.exec("BEGIN IMMEDIATE");
            try {
                if (duplicate.get(event.id, email)) { db.exec("ROLLBACK"); return send(res, 409, { error: "Already registered for this event." }); }
                if (count.get(event.id).total >= event.seats) { db.exec("ROLLBACK"); return send(res, 409, { error: "This event is full." }); }
                insert.run(event.id, name, email);
                db.exec("COMMIT");
                return send(res, 201, { message: "Registration successful." });
            } catch (error) { db.exec("ROLLBACK"); throw error; }
        } catch (error) { console.error(error); if (!res.headersSent) send(res, 500, { error: "Unable to register right now." }); }
    });
    return { server, db };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const { server } = createApp();
    server.listen(3001, "127.0.0.1", () => console.log("API listening on http://127.0.0.1:3001"));
    
}