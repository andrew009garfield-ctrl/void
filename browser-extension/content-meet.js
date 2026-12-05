// Runs on meet.google.com. Reads Meet's own live captions (which the user can
// already see) and keeps a speaker-labelled transcript for the Void app.
// In a window the extension opened for a calendar meeting (Assistant mode) it
// also joins the call: mic and camera off, as a guest with the assistant's name.
// Meet's markup is not a public API and changes without notice; every selector
// below has a fallback, and the popup says when nothing is being read.
(function () {
  const { SegmentCollector, parseCaptionBlock } = self.VoidSegments;
  const MEETING_PATH = /^\/[a-z]{3}-[a-z]{4}-[a-z]{3}(\/|$)/i;
  const DRAFT_KEY = "draft";
  const TICK_MS = 1000;
  const SAVE_EVERY_MS = 10000;
  const JOIN_RETRY_MS = 4000;
  const LEAVE_AFTER_END_MS = 15 * 60 * 1000;
  const ANNOUNCEMENT =
    "Void Assistant has joined to take notes from the live captions. " +
    "Ask the host to remove it if you'd rather it left.";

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
  let assistant = null; // { name, title, end } when this window was opened by the extension
  let lastJoinAttempt = 0;
  let announced = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const state = () => ({
    inCall: isInCall(),
    recording,
    captionsSeen,
    segments: collector.snapshot().length,
    title: meetingTitle(),
    startedAt,
    assistant: Boolean(assistant),
  });

  function isInCall() {
    return Boolean(document.querySelector('button[aria-label*="Leave call" i]'));
  }

  function meetingTitle() {
    if (assistant && assistant.title) return assistant.title;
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
      // The assistant is not a person in the call, so it never counts as "you".
      selfName: assistant ? assistant.name : undefined,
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
    if (body.segments.length === 0) {
      if (assistant) chrome.runtime.sendMessage({ type: "assistant-done" });
      return { sent: false, reason: "empty" };
    }
    const reply = await chrome.runtime.sendMessage({ type: "upload", payload: body });
    if (reply?.ok) {
      chrome.storage.local.remove(DRAFT_KEY);
      startedAt = null;
      collector.open.clear();
      collector.done.length = 0;
      if (assistant) chrome.runtime.sendMessage({ type: "assistant-done" });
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

  // ---- Assistant: pre-join screen -------------------------------------------

  function setNativeValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(proto.prototype, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function clickByLabel(pattern) {
    const el = [...document.querySelectorAll("button[aria-label]")].find((b) =>
      pattern.test(b.getAttribute("aria-label") || "")
    );
    if (el) el.click();
    return Boolean(el);
  }

  function prejoin() {
    // Always join silent: turn the microphone and camera off if they are on.
    clickByLabel(/turn off microphone/i);
    clickByLabel(/turn off camera/i);

    const nameInput = document.querySelector(
      'input[aria-label="Your name" i], input[placeholder="Your name" i]'
    );
    if (nameInput && nameInput.value !== assistant.name) {
      nameInput.focus();
      setNativeValue(nameInput, assistant.name);
      return; // let Meet enable the join button before clicking it
    }

    if (Date.now() - lastJoinAttempt < JOIN_RETRY_MS) return;
    const join = [...document.querySelectorAll("button")].find((b) =>
      /^(ask to join|join now|join)$/i.test((b.innerText || "").trim())
    );
    if (join) {
      lastJoinAttempt = Date.now();
      join.click();
    }
  }

  async function announce() {
    if (announced) return;
    announced = true;
    try {
      await sleep(2500);
      if (!clickByLabel(/chat with everyone/i)) return;
      await sleep(900);
      const box = document.querySelector('textarea[aria-label*="Send a message" i]');
      if (!box) return;
      box.focus();
      setNativeValue(box, ANNOUNCEMENT);
      await sleep(250);
      clickByLabel(/send a message/i);
      await sleep(400);
      clickByLabel(/chat with everyone/i); // close the panel again
    } catch {
      // The announcement is best effort; the badge and the guest name still show.
    }
  }

  function leaveCall() {
    clickByLabel(/leave call/i);
  }

  let wasInCall = false;
  setInterval(() => {
    const inCall = isInCall();

    if (assistant && !inCall) prejoin();

    if (inCall && !wasInCall && !userStopped) {
      if (assistant) {
        start();
        announce();
      } else {
        chrome.storage.sync.get({ autoStart: true }).then(({ autoStart }) => {
          if (autoStart) start();
        });
      }
    }
    if (!inCall && wasInCall && recording) finish();
    wasInCall = inCall;

    if (assistant && inCall && Date.now() > assistant.end + LEAVE_AFTER_END_MS) leaveCall();

    if (!recording) return;
    readCaptions();
    collector.flushIdle(Date.now());
    if (Date.now() - lastSave >= SAVE_EVERY_MS) saveDraft();
    if (!captionsSeen) tryEnableCaptions();
  }, TICK_MS);

  addEventListener("pagehide", () => {
    if (recording) saveDraft();
  });

  chrome.runtime.sendMessage({ type: "assistant-info" }).then((info) => {
    if (info && info.assistant) assistant = info;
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
