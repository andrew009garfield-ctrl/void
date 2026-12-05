// Turns Meet's live caption updates into finished, speaker-labelled segments.
// Captions grow in place ("Hel" -> "Hello wor" -> "Hello world"), so a caption
// block is held open until it goes quiet, is removed, or the meeting ends.
(function (root) {
  const IDLE_MS = 3000;

  class SegmentCollector {
    constructor() {
      this.open = new Map(); // blockId -> { speaker, text, at, changedAt }
      this.done = [];
    }

    // Called whenever a caption block's text is read. Returns nothing.
    update(blockId, speaker, text, now) {
      const clean = String(text || "").replace(/\s+/g, " ").trim();
      const who = String(speaker || "").replace(/\s+/g, " ").trim() || "Unknown";
      if (!clean) return;
      const current = this.open.get(blockId);
      if (current && current.speaker === who) {
        if (current.text !== clean) {
          current.text = clean;
          current.changedAt = now;
        }
        return;
      }
      if (current) this._close(blockId);
      this.open.set(blockId, { speaker: who, text: clean, at: now, changedAt: now });
    }

    remove(blockId) {
      this._close(blockId);
    }

    flushIdle(now) {
      for (const [id, block] of [...this.open]) {
        if (now - block.changedAt >= IDLE_MS) this._close(id);
      }
    }

    flushAll() {
      for (const id of [...this.open.keys()]) this._close(id);
    }

    _close(blockId) {
      const block = this.open.get(blockId);
      if (!block) return;
      this.open.delete(blockId);
      const last = this.done[this.done.length - 1];
      // Meet can re-render a block that already finished; keep one copy.
      if (last && last.speaker === block.speaker && block.text.startsWith(last.text)) {
        last.text = block.text;
        return;
      }
      if (last && last.speaker === block.speaker && last.text.startsWith(block.text)) return;
      this.done.push({ speaker: block.speaker, text: block.text, at: block.at });
    }

    // Finished segments plus anything still open, without closing it.
    snapshot() {
      const pending = [...this.open.values()].map((b) => ({
        speaker: b.speaker,
        text: b.text,
        at: b.at,
      }));
      return [...this.done, ...pending];
    }
  }

  // Splits a caption block's visible text into speaker and spoken text.
  // Meet renders the name on the first line and the speech below it.
  function parseCaptionBlock(innerText) {
    const lines = String(innerText || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return null;
    return { speaker: lines[0], text: lines.slice(1).join(" ") };
  }

  const api = { SegmentCollector, parseCaptionBlock, IDLE_MS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.VoidSegments = api;
})(typeof self !== "undefined" ? self : this);
