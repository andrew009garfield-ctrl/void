const $ = (id) => document.getElementById(id);
const REASONS = {
  "not-paired": "Not paired. Paste the pairing code from Void (Integrations).",
  "void-not-running": "Void isn't running. Open the Void app and try again.",
  "bad-token": "Pairing code rejected. Copy a fresh one from Void.",
  empty: "Nothing was captured. Turn on captions in Meet and try again.",
};
const say = (text, kind = "") => {
  $("status").textContent = text;
  $("status").className = kind;
};

async function meetTab() {
  const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
  return active && /^https:\/\/meet\.google\.com\//.test(active.url || "") ? active : null;
}

async function pageState(tab) {
  try {
    return await chrome.tabs.sendMessage(tab.id, { type: "state" });
  } catch {
    return null; // not a meeting page, or the page needs a reload
  }
}

async function refresh() {
  const { token } = await chrome.storage.sync.get("token");
  const { autoStart } = await chrome.storage.sync.get({ autoStart: true });
  $("auto").checked = autoStart;
  const { assistantMode, assistantName } = await chrome.storage.sync.get({
    assistantMode: false,
    assistantName: "Void Assistant",
  });
  $("assistant").checked = assistantMode;
  $("assistantFields").hidden = !assistantMode;
  if (document.activeElement !== $("assistantName")) $("assistantName").value = assistantName;
  $("pair").hidden = Boolean(token);

  const ping = await chrome.runtime.sendMessage({ type: "ping" });
  if (ping?.ok) say("Connected to Void.", "good");
  else say(REASONS[ping?.error] || "Can't reach Void.", "bad");

  const { draft } = await chrome.storage.local.get("draft");
  const hasDraft = Boolean(draft && draft.segments && draft.segments.length);
  $("draftBox").hidden = !hasDraft;
  if (hasDraft) {
    $("draftInfo").textContent = `Unsent meeting: ${draft.title || "Google Meet"} (${draft.segments.length} lines).`;
  }

  $("meeting").hidden = true;
  const tab = await meetTab();
  if (!tab) return;
  const s = await pageState(tab);
  $("meeting").hidden = false;
  if (!s) {
    $("meetingInfo").textContent = "Reload this Meet tab so the extension can attach.";
    $("toggle").hidden = true;
    return;
  }
  $("toggle").hidden = false;
  $("toggle").textContent = s.recording ? "Stop and send to Void" : "Start taking notes";
  $("meetingInfo").textContent = !s.inCall
    ? "Join the call to begin."
    : s.recording
      ? s.captionsSeen
        ? `Reading captions: ${s.segments} lines so far.`
        : "No captions yet. Turn on captions in Meet (the CC button)."
      : "Not taking notes in this call.";
}

$("save").addEventListener("click", async () => {
  const token = $("token").value.trim();
  if (!token) return;
  await chrome.storage.sync.set({ token });
  $("token").value = "";
  refresh();
});

$("auto").addEventListener("change", () =>
  chrome.storage.sync.set({ autoStart: $("auto").checked })
);

$("assistant").addEventListener("change", async () => {
  await chrome.storage.sync.set({ assistantMode: $("assistant").checked });
  $("assistantFields").hidden = !$("assistant").checked;
});

$("assistantName").addEventListener("change", () => {
  const name = $("assistantName").value.trim().slice(0, 40) || "Void Assistant";
  $("assistantName").value = name;
  chrome.storage.sync.set({ assistantName: name });
});

$("toggle").addEventListener("click", async () => {
  const tab = await meetTab();
  if (!tab) return;
  const s = await pageState(tab);
  if (s?.recording) {
    const r = await chrome.tabs.sendMessage(tab.id, { type: "stop" });
    if (r?.sent) say("Sent to Void as a meeting note.", "good");
    else say(`Not sent: ${REASONS[r?.reason] || r?.reason}`, "bad");
  } else {
    await chrome.tabs.sendMessage(tab.id, { type: "start" });
  }
  setTimeout(refresh, 400);
});

$("sendDraft").addEventListener("click", async () => {
  const { draft } = await chrome.storage.local.get("draft");
  if (!draft) return;
  const r = await chrome.runtime.sendMessage({ type: "upload", payload: draft });
  if (r?.ok) {
    await chrome.storage.local.remove("draft");
    say("Sent to Void as a meeting note.", "good");
  } else {
    say(`Not sent: ${REASONS[r?.error] || r?.error}`, "bad");
  }
  refresh();
});

refresh();
