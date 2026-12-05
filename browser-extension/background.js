// Talks to the Void desktop app over loopback. The app listens on one of ten
// ports (8220-8229); the pairing token the user pasted in the popup is the only
// credential, and meeting text is the only thing ever sent.
const PORTS = Array.from({ length: 10 }, (_, i) => 8220 + i);

async function findVoid() {
  const { port } = await chrome.storage.local.get("port");
  const order = port ? [port, ...PORTS.filter((p) => p !== port)] : PORTS;
  for (const candidate of order) {
    try {
      const res = await fetch(`http://127.0.0.1:${candidate}/v1/health`, {
        signal: AbortSignal.timeout(800),
      });
      const body = await res.json();
      if (body?.app === "void") {
        await chrome.storage.local.set({ port: candidate });
        return candidate;
      }
    } catch {
      // not this port
    }
  }
  return null;
}

async function call(path, init = {}) {
  const { token } = await chrome.storage.sync.get("token");
  if (!token) return { ok: false, error: "not-paired" };
  const port = await findVoid();
  if (!port) return { ok: false, error: "void-not-running" };
  try {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    });
    if (res.status === 401) return { ok: false, error: "bad-token" };
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: body?.message || `http-${res.status}` };
    return { ok: true, data: body.data ?? body };
  } catch {
    return { ok: false, error: "void-not-running" };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "upload") {
    call("/v1/meetings", { method: "POST", body: JSON.stringify(message.payload) }).then(
      sendResponse
    );
    return true;
  }
  if (message?.type === "ping") {
    call("/v1/ping").then(sendResponse);
    return true;
  }
  return undefined;
});
