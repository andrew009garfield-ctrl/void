// Main-process side of the renderer's cross-origin fetch.
//
// The control panel loads from file:// with webSecurity ON, so the browser would
// block calls to AI providers and local servers (Ollama, LM Studio) that send no
// CORS headers. The renderer hands those requests here instead; the response is
// streamed back chunk by chunk so token streaming still works.
//
// Only http(s) is allowed, bodies must be text or bytes, and the sender must be
// one of our own windows.

const MAX_BODY_BYTES = 64 * 1024 * 1024;
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
// Headers the browser (not the page) owns; forwarding them would be wrong.
const STRIPPED_REQUEST_HEADERS = new Set(["host", "content-length", "origin", "referer", "cookie"]);

function validateRequest(url, init) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid URL");
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    throw new Error(`Blocked protocol: ${parsed.protocol}`);
  }
  const body = init?.body;
  if (body != null && typeof body !== "string" && !(body instanceof Uint8Array)) {
    throw new Error("Unsupported request body type");
  }
  if (body != null && Buffer.byteLength(body) > MAX_BODY_BYTES) {
    throw new Error("Request body too large");
  }
  return parsed;
}

function cleanHeaders(headers) {
  const out = {};
  for (const [key, value] of Object.entries(headers || {})) {
    if (STRIPPED_REQUEST_HEADERS.has(key.toLowerCase())) continue;
    out[key] = String(value);
  }
  return out;
}

/**
 * @param {object} deps
 * @param {Electron.IpcMain} deps.ipcMain
 * @param {(url: string, init: object) => Promise<Response>} deps.fetchImpl
 * @param {(event: object) => boolean} deps.isTrustedSender
 */
function registerRendererFetchProxy({ ipcMain, fetchImpl, isTrustedSender }) {
  const inflight = new Map(); // `${senderId}:${requestId}` -> AbortController

  const keyFor = (event, id) => `${event.sender.id}:${id}`;

  ipcMain.handle("net-fetch:start", async (event, request) => {
    if (!isTrustedSender(event)) throw new Error("Untrusted sender");
    const { id, url, init = {} } = request || {};
    if (typeof id !== "string" || !id) throw new Error("Missing request id");
    validateRequest(url, init);

    const controller = new AbortController();
    const key = keyFor(event, id);
    inflight.set(key, controller);

    const sender = event.sender;
    const send = (channel, payload) => {
      if (!sender.isDestroyed()) sender.send(channel, payload);
    };
    sender.once?.("destroyed", () => controller.abort());

    let response;
    try {
      response = await fetchImpl(url, {
        method: init.method || "GET",
        headers: cleanHeaders(init.headers),
        body: init.body ?? undefined,
        signal: controller.signal,
        redirect: init.redirect || "follow",
      });
    } catch (error) {
      inflight.delete(key);
      throw new Error(error?.message || "Network request failed");
    }

    const headers = [];
    response.headers.forEach((value, name) => headers.push([name, value]));

    // Pump the body after the renderer has the status line.
    setImmediate(async () => {
      try {
        if (response.body) {
          const reader = response.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            send("net-fetch:chunk", { id, chunk: value });
          }
        }
        send("net-fetch:end", { id });
      } catch (error) {
        send("net-fetch:error", {
          id,
          message: controller.signal.aborted ? "Aborted" : error?.message || "Stream failed",
        });
      } finally {
        inflight.delete(key);
      }
    });

    return { status: response.status, statusText: response.statusText, headers };
  });

  ipcMain.on("net-fetch:abort", (event, id) => {
    const controller = inflight.get(keyFor(event, id));
    if (controller) controller.abort();
  });
}

module.exports = { registerRendererFetchProxy, validateRequest, cleanHeaders };
