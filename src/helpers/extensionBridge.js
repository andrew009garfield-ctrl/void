const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const debugLogger = require("./debugLogger");
const { isPortAvailable } = require("../utils/serverUtils");
const { broadcastToWindows } = require("./windowBroadcast");
const { buildMeetingNote } = require("./extensionMeetingNote");
const { shapeUpcomingEvents } = require("./extensionEvents");

// Local-only endpoint for the Void browser extension. Separate from the CLI
// bridge: the CLI token is regenerated on every launch and lives in a file, but
// an extension cannot read files, so it is paired once with a long-lived token
// the user copies from Settings > Integrations. This server accepts only
// meeting uploads, never note edits or reads.
const PORT_RANGE_START = 8220;
const PORT_RANGE_END = 8229;
const HOST = "127.0.0.1";
const ALLOWED_HOSTS = new Set([`${HOST}`, "localhost"]);
const MAX_BODY_BYTES = 8 * 1024 * 1024;

function tokenFilePath() {
  return path.join(os.homedir(), ".void", "extension-token");
}

function loadOrCreateToken(filePath = tokenFilePath()) {
  try {
    const existing = fs.readFileSync(filePath, "utf8").trim();
    if (/^[a-f0-9]{48}$/.test(existing)) return existing;
  } catch {
    // first run
  }
  const token = crypto.randomBytes(24).toString("hex");
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, token, { mode: 0o600 });
  return token;
}

function corsHeaders(origin) {
  // Only extension pages call this server; the bearer token is the real gate.
  if (typeof origin === "string" && /^(chrome|moz)-extension:\/\//.test(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      Vary: "Origin",
    };
  }
  return {};
}

function sendJson(res, status, payload, origin) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    ...corsHeaders(origin),
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let received = 0;
    let rejected = false;
    req.on("data", (chunk) => {
      if (rejected) return;
      received += chunk.length;
      if (received > MAX_BODY_BYTES) {
        rejected = true;
        const err = new Error("Request body too large");
        err.code = "VALIDATION";
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (rejected) return;
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        const err = new Error("Invalid JSON payload");
        err.code = "VALIDATION";
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

class ExtensionBridge {
  constructor(databaseManager) {
    this.db = databaseManager;
    this.server = null;
    this.port = null;
    this.token = loadOrCreateToken();
  }

  getPairing() {
    return { running: Boolean(this.server), port: this.port, token: this.token };
  }

  regenerateToken() {
    try {
      fs.unlinkSync(tokenFilePath());
    } catch {
      // nothing to remove
    }
    this.token = loadOrCreateToken();
    return this.token;
  }

  async start() {
    if (this.server) return;
    let port = null;
    for (let p = PORT_RANGE_START; p <= PORT_RANGE_END; p++) {
      if (await isPortAvailable(p)) {
        port = p;
        break;
      }
    }
    if (port === null) throw new Error(`No free port in ${PORT_RANGE_START}-${PORT_RANGE_END}`);
    this.port = port;
    this.server = http.createServer((req, res) => {
      this._handle(req, res).catch((err) => {
        debugLogger.error("Extension bridge error", { error: err.message }, "ext-bridge");
        if (!res.headersSent) sendJson(res, 500, { error: "internal_error" }, req.headers.origin);
      });
    });
    await new Promise((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(port, HOST, resolve);
    });
    debugLogger.info("Extension bridge started", { port }, "ext-bridge");
  }

  async stop() {
    if (!this.server) return;
    await new Promise((resolve) => this.server.close(resolve));
    this.server = null;
    this.port = null;
  }

  async _handle(req, res) {
    const origin = req.headers.origin;
    const hostName = String(req.headers.host || "").split(":")[0];
    // Rejects DNS-rebinding attempts that reach the loopback port via a hostname.
    if (!ALLOWED_HOSTS.has(hostName)) return sendJson(res, 403, { error: "forbidden" }, origin);

    if (req.method === "OPTIONS") {
      res.writeHead(204, corsHeaders(origin));
      return res.end();
    }

    const pathname = new URL(req.url || "/", `http://${HOST}`).pathname;

    if (req.method === "GET" && pathname === "/v1/health") {
      return sendJson(res, 200, { app: "void", bridge: "extension", version: 1 }, origin);
    }

    const auth = req.headers.authorization || "";
    const expected = `Bearer ${this.token}`;
    if (
      auth.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(auth), Buffer.from(expected))
    ) {
      return sendJson(res, 401, { error: "unauthorized" }, origin);
    }

    if (req.method === "GET" && pathname === "/v1/ping") {
      return sendJson(res, 200, { ok: true }, origin);
    }

    if (req.method === "GET" && pathname === "/v1/events/upcoming") {
      const url = new URL(req.url || "/", `http://${HOST}`);
      const requested = Number(url.searchParams.get("minutes"));
      const minutes = Number.isFinite(requested) ? Math.min(Math.max(requested, 1), 240) : 30;
      const events = shapeUpcomingEvents(this.db.getUpcomingEvents(minutes));
      return sendJson(res, 200, { data: events }, origin);
    }

    if (req.method === "POST" && pathname === "/v1/meetings") {
      try {
        const body = await readJsonBody(req);
        const built = buildMeetingNote(body);
        const result = this.db.saveNote(
          built.title,
          built.content,
          "meeting",
          null,
          built.durationSeconds,
          null
        );
        if (!result?.success || !result.note) throw new Error(result?.error || "Save failed");
        const updated = this.db.updateNote(result.note.id, {
          transcript: built.transcript,
          participants: built.participants,
        });
        const note = updated?.success && updated.note ? updated.note : result.note;
        setImmediate(() => broadcastToWindows("note-added", note));
        return sendJson(res, 201, { data: { id: note.id, title: note.title } }, origin);
      } catch (err) {
        if (err.code === "VALIDATION") {
          return sendJson(res, 400, { error: "validation_error", message: err.message }, origin);
        }
        throw err;
      }
    }

    return sendJson(res, 404, { error: "not_found" }, origin);
  }
}

module.exports = ExtensionBridge;
module.exports.buildMeetingNote = buildMeetingNote;
module.exports.loadOrCreateToken = loadOrCreateToken;
