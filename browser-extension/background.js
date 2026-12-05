// Talks to the Void desktop app over loopback. The app listens on one of ten
// ports (8220-8229); the pairing token the user pasted in the popup is the only
// credential, and meeting text is the only thing ever sent to it.
const PORTS = Array.from({ length: 10 }, (_, i) => 8220 + i);
const POLL_ALARM = "assistant-poll";
const JOIN_LEAD_MS = 90 * 1000; // open the call this long before it starts
const DAY_MS = 24 * 60 * 60 * 1000;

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

// ---- Assistant mode: join calendar meetings by itself -----------------------

async function ensureAlarm() {
  const { assistantMode } = await chrome.storage.sync.get({ assistantMode: false });
  const existing = await chrome.alarms.get(POLL_ALARM);
  if (assistantMode && !existing) chrome.alarms.create(POLL_ALARM, { periodInMinutes: 0.5 });
  if (!assistantMode && existing) chrome.alarms.clear(POLL_ALARM);
}

async function pollCalendar() {
  const { assistantMode } = await chrome.storage.sync.get({ assistantMode: false });
  if (!assistantMode) return;
  const reply = await call("/v1/events/upcoming?minutes=10");
  if (!reply.ok || !Array.isArray(reply.data)) return;

  const now = Date.now();
  const { joinedEvents = {}, jobs = {} } = await chrome.storage.local.get([
    "joinedEvents",
    "jobs",
  ]);
  for (const id of Object.keys(joinedEvents)) {
    if (now - joinedEvents[id] > DAY_MS) delete joinedEvents[id];
  }

  for (const event of reply.data) {
    if (event.platform !== "meet") continue; // Zoom and Teams are not supported yet
    if (joinedEvents[event.id]) continue;
    if (event.start - now > JOIN_LEAD_MS || event.end <= now) continue;
    joinedEvents[event.id] = now;
    // A small unfocused window keeps the page awake; a hidden tab would be
    // throttled by the browser and stop reading captions.
    const win = await chrome.windows.create({
      url: event.url,
      focused: false,
      width: 520,
      height: 360,
    });
    const tabId = win.tabs?.[0]?.id;
    if (tabId !== undefined) {
      jobs[tabId] = { eventId: event.id, title: event.title, end: event.end, windowId: win.id };
    }
  }
  await chrome.storage.local.set({ joinedEvents, jobs });
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === POLL_ALARM) pollCalendar();
});
chrome.runtime.onInstalled.addListener(ensureAlarm);
chrome.runtime.onStartup.addListener(ensureAlarm);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.assistantMode) ensureAlarm();
});

async function assistantInfoFor(tabId) {
  const { assistantMode, assistantName } = await chrome.storage.sync.get({
    assistantMode: false,
    assistantName: "Void Assistant",
  });
  if (!assistantMode) return { assistant: false };
  const { jobs = {} } = await chrome.storage.local.get("jobs");
  const job = jobs[tabId];
  if (!job) return { assistant: false };
  return { assistant: true, name: assistantName || "Void Assistant", ...job };
}

async function closeJob(tabId) {
  const { jobs = {} } = await chrome.storage.local.get("jobs");
  const job = jobs[tabId];
  if (!job) return;
  delete jobs[tabId];
  await chrome.storage.local.set({ jobs });
  chrome.windows.remove(job.windowId).catch(() => {});
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { jobs = {} } = await chrome.storage.local.get("jobs");
  if (jobs[tabId]) {
    delete jobs[tabId];
    chrome.storage.local.set({ jobs });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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
  if (message?.type === "assistant-info" && sender.tab) {
    assistantInfoFor(sender.tab.id).then(sendResponse);
    return true;
  }
  if (message?.type === "assistant-done" && sender.tab) {
    closeJob(sender.tab.id).then(() => sendResponse({ ok: true }));
    return true;
  }
  return undefined;
});
