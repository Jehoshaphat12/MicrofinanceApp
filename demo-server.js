/**
 * demo-server.js — self-contained HOSTABLE DEMO.
 *
 * One Node process serves everything on one origin:
 *   • the production build (dist/) as static files with SPA fallback
 *   • the PocketBase-compatible demo API (same handler as mock-pb.js)
 *     with JSON-file persistence (demo-data.json) so adds/edits/deletes
 *     survive restarts on hosts with a disk
 *
 * Run:
 *   npm run build     ← builds with VITE_PB_URL=/ (same-origin API)
 *   npm run demo      ← listens on process.env.PORT || 8080
 *
 * Login:  demo@rant.com  /  password
 * Reset:  POST /api/__demo/reset   (or delete demo-data.json)
 */
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, "dist");
const PORT = process.env.PORT || 8080;

// Must be set before the mock module reads it
process.env.DEMO_DATA_FILE ||= path.join(__dirname, "demo-data.json");
const { handleApi } = await import("./mock-pb.js");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  // Demo API (auth, records, realtime SSE, reset)
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
    return handleApi(req, res);
  }

  // Static files from dist/
  let filePath = path.join(DIST, decodeURIComponent(url.pathname));
  if (!filePath.startsWith(DIST)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  try {
    const st = await stat(filePath);
    if (st.isDirectory()) filePath = path.join(filePath, "index.html");
  } catch {
    filePath = path.join(DIST, "index.html"); // SPA fallback
  }
  try {
    const data = await readFile(filePath);
    const isHtml = filePath.endsWith(".html");
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": isHtml ? "no-cache" : "public, max-age=3600",
    });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[demo] Rant Services Investments — demo running on http://0.0.0.0:${PORT}`);
  console.log(`[demo] login → demo@rant.com / password`);
  console.log(`[demo] data file → ${process.env.DEMO_DATA_FILE}`);
});
