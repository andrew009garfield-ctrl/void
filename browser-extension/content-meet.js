// Runs on meet.google.com. Reads Meet's own live captions (which the user can
// already see) and keeps a speaker-labelled transcript for the Void app.
// Meet's markup is not a public API and changes without notice; every selector
// below has a fallback, and the popup says when nothing is being read.
(function () {
  const { SegmentCollector, parseCaptionBlock } = self.VoidSegments;
  const MEETING_PATH = /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\/|$)/i;
  const DRAFT_KEY = "draft";
  const TICK_MS = 1000;
  const SAVE_EVERY_MS = 10000;

  if (!MEETING_PATH.test(location.pathname)) return;

  const collector = new SegmentCollector();
  const blockIds = new WeakMap();
  let nextBlockId = 1;
  let startedAt = null;
  let recording = false;
  let userStopped = false;
  let lastSave = 0;
  let captionsSeen = false;
  let badge = null;

  const state = () => ({
    inCall: isInCall(),
    recording,
    captionsSeen,
    segments: collector.snapshot().length,
    title: meetingTitle(),
    startedAt,
  });

  function isInCall() {
    return Boolean(document.querySelector('button[aria-label*="Leave call" i]'));
  }

  function meetingTitle() {
    const fromTab = document.title.replace(/^Meet\s*[-–—]\s*/i, "").trim();
    return fromTab && !/^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(fromTab) ? fromTab : "";
  }

  function captionRegion() {
    return (
      document.querySelector('div[role="region"][aria-label*="aption" i]') ||
      document.querySelector('[aria-live="polite"][class*="aption" i]') ||
      null
    );
  }

  function captionBlocks(region) {
    // Each speaker's caption is a child group holding an avatar and the text.
    const blocks = [];
    for (const el of region.querySelectorAll("div")) {
      if (el.querySelector("img") && (el.innerText || "").includes("\n")) {
        // Keep the innermost group, not every ancestor that also matches.
        if (![...el.querySelectorAll("div")].some((d) => d.querySelector("img") && d !== el)) {
          blocks.push(el);
        }
      }
    }
    return blocks;
  }

  function readCaptions() {
    const region = captionRegion();
    if (!region) return;
    const seen = new Set();
    for (const block of captionBlocks(region)) {
      const parsed = parseCaptionBlock(block.innerText);
      if (!parsed) continue;
      captionsSeen = true;
      if (!blockIds.has(block)) blockIds.set(block, nextBlockId++);
      const id = blockIds.get(block);
      seen.add(id);
      collector.update(id, parsed.speaker, parsed.text, Date.now());
    }
    for (const id of [...collector.open.keys()]) {
      if (!seen.has(id)) collector.remove(id);
    }
  }

  function tryEnableCaptions() {
    if (captionRegion()) return;
    const button = [...document.querySelectorAll("button[aria-label]")].find((b) =>
      /turn on captions/i.test(b.getAttribute("aria-label") || "")
    );
    if (button) button.click();
  }

  function payload() {
    collector.flushAll();
    const segments = collector
      .snapshot()
      .map((s) => ({ speaker: s.speaker, text: s.text, at: s.at }));
    const participants = [...new Set(segments.map((s) => s.speaker))];
    return {
      platform: "meet",
      title: meetingTitle(),
      url: location.origin + location.pathname,
      startedAt,
      endedAt: Date.now(),
      participants,
      segments,
    };
  }

  function saveDraft() {
    lastSave = Date.now();
    chrome.storage.local.set({ [DRAFT_KEY]: { ...payload(), savedAt: Date.now() } });
  }

  function start() {
    if (recording) return;
    recording = true;
    userStopped = false;
    startedAt = startedAt || Date.now();
    showBadge();
    tryEnableCaptions();
  }

  async function finish() {
    if (!recording) return { sent: false, reason: "not-recording" };
    recording = false;
    hideBadge();
    const body = payload();
    if (body.segments.length === 0) return { sent: false, reason: "empty" };
    const reply = await chrome.runtime.sendMessage({ type: "upload", payload: body });
    if (reply?.ok) {
      chrome.storage.local.remove(DRAFT_KEY);
      startedAt = null;
      collector.open.clear();
      collector.done.length = 0;
      return { sent: true };
    }
    // Keep the draft so the popup can retry once Void is reachable.
    saveDraft();
    return { sent: false, reason: reply?.error || "failed" };
  }

  function showBadge() {
    if (badge) return;
    badge = document.createElement("div");
    badge.textContent = "Void is taking notes from captions";
    badge.style.cssText =
      "position:fixed;left:12px;bottom:84px;z-index:2147483647;padding:6px 10px;" +
      "border-radius:8px;background:#1f1d33;color:#ece8da;font:12px/1.2 system-ui,sans-serif;" +
      "box-shadow:0 2px 8px rgba(0,0,0,.35);pointer-events:none";
    document.documentElement.appendChild(badge);
  }

  function hideBadge() {
    if (badge) badge.remove();
    badge = null;
  }

  let wasInCall = false;
  setInterval(() => {
    const inCall = isInCall();
    if (inCall && !wasInCall && !userStopped) {
      chrome.storage.sync.get({ autoStart: true }).then(({ autoStart }) => {
        if (autoStart) start();
      });
    }
    if (!inCall && wasInCall && recording) finish();
    wasInCall = inCall;
    if (!recording) return;
    readCaptions();
    collector.flushIdle(Date.now());
    if (Date.now() - lastSave >= SAVE_EVERY_MS) saveDraft();
    if (!captionsSeen) tryEnableCaptions();
  }, TICK_MS);

  addEventListener("pagehide", () => {
    if (recording) saveDraft();
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "state") {
      sendResponse(state());
    } else if (message?.type === "start") {
      start();
      sendResponse(state());
    } else if (message?.type === "stop") {
      userStopped = true;
      finish().then(sendResponse);
      return true;
    }
    return undefined;
  });
})();
