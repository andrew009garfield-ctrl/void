// Pure conversion of a browser-extension upload into a Void meeting note.
// Kept free of Electron imports so it can be unit-tested directly.
const MAX_SEGMENTS = 20000;
const MAX_TEXT_CHARS = 4000;
const MAX_NAME_CHARS = 120;
const MAX_PARTICIPANTS = 500;

function clip(value, max) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const PLATFORM_LABELS = { meet: "Google Meet", teams: "Microsoft Teams", zoom: "Zoom" };

/**
 * Turns an extension upload into the arguments Void stores for a meeting note.
 * Pure so it can be tested without a database. Throws a VALIDATION error for
 * anything malformed; unknown fields are ignored.
 */
function buildMeetingNote(payload) {
  const fail = (message) => {
    const err = new Error(message);
    err.code = "VALIDATION";
    return err;
  };
  if (!payload || typeof payload !== "object") throw fail("Body must be an object");
  if (!Array.isArray(payload.segments)) throw fail("segments must be an array");
  if (payload.segments.length > MAX_SEGMENTS) throw fail("Too many segments");

  const startedAt = Number.isFinite(payload.startedAt) ? payload.startedAt : Date.now();
  const endedAt = Number.isFinite(payload.endedAt) ? payload.endedAt : startedAt;
  const selfName = clip(payload.selfName, MAX_NAME_CHARS).toLowerCase();

  const segments = [];
  for (const raw of payload.segments) {
    const text = clip(raw?.text, MAX_TEXT_CHARS);
    if (!text) continue;
    const speakerName = clip(raw?.speaker, MAX_NAME_CHARS) || "Unknown";
    const isSelf = speakerName.toLowerCase() === "you" || speakerName.toLowerCase() === selfName;
    segments.push({
      text,
      source: isSelf ? "mic" : "system",
      timestamp: Number.isFinite(raw?.at) ? raw.at : startedAt,
      // Void treats the speaker id "you" as the local user and draws it on the left.
      speaker: isSelf ? "you" : `ext:${speakerName.toLowerCase()}`,
      speakerName,
      speakerLocked: true,
      speakerLockSource: "manual",
    });
  }
  if (segments.length === 0) throw fail("No transcript text to save");

  const platform = PLATFORM_LABELS[payload.platform] ? payload.platform : null;
  const label = platform ? PLATFORM_LABELS[platform] : "Meeting";
  const title = clip(payload.title, 200) || `${label} ${new Date(startedAt).toLocaleDateString()}`;

  const names = new Set(segments.map((s) => s.speakerName));
  for (const n of Array.isArray(payload.participants)
    ? payload.participants.slice(0, MAX_PARTICIPANTS)
    : []) {
    const name = clip(n, MAX_NAME_CHARS);
    if (name) names.add(name);
  }
  names.delete("Unknown");
  const participants = [...names].map((displayName) => ({
    email: "",
    displayName,
    responseStatus: null,
    self: displayName.toLowerCase() === "you" || displayName.toLowerCase() === selfName,
  }));

  const url = typeof payload.url === "string" ? payload.url.slice(0, 500) : "";
  const content = [
    `Recorded from ${label} by the Void browser extension${url ? ` (${url})` : ""}.`,
    "",
    "Use Generate notes to turn the transcript into a summary with decisions and actions.",
  ].join("\n");

  return {
    title,
    content,
    transcript: JSON.stringify(segments),
    participants: JSON.stringify(participants),
    durationSeconds: Math.max(0, Math.round((endedAt - startedAt) / 1000)),
  };
}

module.exports = { buildMeetingNote };
