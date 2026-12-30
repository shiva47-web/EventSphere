// Local harness only. Production runs cloud/worker.js against the bound D1 database.
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join, extname } from "node:path";
import { readFileSync, existsSync, statSync } from "node:fs";
import worker from "./cloud/worker.js";
const root = dirname(fileURLToPath(import.meta.url));
const script = (file) => readFileSync(join(root, file), "utf8");
export function localD1(db) {
  return {
    prepare(query) {
      const st = db.prepare(query);
      let args = [];
      const execute = () => ({ results: st.all(...args) });
      return {
        bind(...values) {
          args = values;
          return this;
        },
        first() {
          return st.get(...args) ?? null;
        },
        run: execute,
        all: execute,
      };
    },
    batch(reqs) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const result = reqs.map((s) => s.all());
        db.exec("COMMIT");
        return result;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
}
const types = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".html": "text/html",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
};
export function createApp(path = join(root, "eventsphere-local.sqlite")) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(script("tests/fixture.sql"));
  db.exec(script("migrations/001-upgrade.sql"));
  db.exec(script("migrations/002-accounts.sql"));
  const DB = localD1(db);
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://" + req.headers.host);
      if (!url.pathname.startsWith("/api/")) {
        const name = /^\/(assets\/[\w.-]+|favicon\.svg)$/.test(url.pathname)
          ? url.pathname.slice(1)
          : "index.html";
        const file = join(root, "dist", name);
        if (!existsSync(file) || !statSync(file).isFile()) {
          res.writeHead(404);
          return res.end("Run npm run build first.");
        }
        res.writeHead(200, {
          "Content-Type": types[extname(file)] || "application/octet-stream",
          "Cache-Control": "no-store",
        });
        return res.end(readFileSync(file));
      }
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size <= 8192) chunks.push(chunk);
      }
      if (size > 8192) {
        res.writeHead(413);
        return res.end('{"error":"Request too large."}');
      }
      const opts = { method: req.method, headers: req.headers };
      if (size) opts.body = Buffer.concat(chunks);
      const resp = await worker.fetch(new Request(url, opts), { DB });
      res.writeHead(resp.status, Object.fromEntries(resp.headers));
      res.end(Buffer.from(await resp.arrayBuffer()));
    } catch {
      res.writeHead(500);
      res.end("Local server error");
    }
  });
  return { db, server };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const { server, db } = createApp();
  const port = Number(process.env.PORT || 3001);
  server.listen(port, "127.0.0.1", () => {
    console.log("Local preview: http://127.0.0.1:" + port);
    const owner = db
      .prepare("SELECT owner_code FROM es_account_settings")
      .get().owner_code;
    if (owner) console.log("Private local administrator setup code:", owner);
    const code = db
      .prepare("SELECT setup_code FROM es_auth WHERE id=1")
      .get().setup_code;
    if (code)
      console.log("Local staff activation code (private, single use):", code);
  });
}
