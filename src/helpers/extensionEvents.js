// Pure shaping of calendar rows for the browser extension's auto-join. Kept
// free of Electron imports so it can be unit-tested directly.

const PLATFORM_HOSTS = [
  { platform: "meet", test: (h) => h === "meet.google.com" },
  { platform: "zoom", test: (h) => h === "zoom.us" || h.endsWith(".zoom.us") },
  {
    platform: "teams",
    test: (h) => h === "teams.microsoft.com" || h === "teams.live.com",
  },
];

function platformOf(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return PLATFORM_HOSTS.find((p) => p.test(host))?.platform ?? null;
  } catch {
    return null;
  }
}

// Google events carry hangout_link or conference_data; Microsoft events store
// their join URL in hangout_link as well (see microsoftCalendarManager).
function joinUrlOf(row) {
  const link = typeof row.hangout_link === "string" ? row.hangout_link.trim() : "";
  if (link) return link;
  if (!row.conference_data) return null;
  try {
    const data = JSON.parse(row.conference_data);
    const uri = data?.entryPoints
      ?.find((ep) => ep.entryPointType === "video" && typeof ep.uri === "string" && ep.uri.trim())
      ?.uri?.trim();
    return uri || null;
  } catch {
    return null;
  }
}

function toMs(value) {
  // SQLite datetimes are UTC without a zone suffix.
  const text = String(value || "");
  const ms = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text.replace(" ", "T")}Z`);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Meetings the assistant should join: has a link, is not declined or
 * cancelled, not all-day, and has not ended. Sorted by start time.
 */
function shapeUpcomingEvents(rows, now = Date.now()) {
  const out = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row.is_all_day) continue;
    if (row.status === "cancelled") continue;
    if (String(row.self_response_status || "").toLowerCase() === "declined") continue;
    const url = joinUrlOf(row);
    if (!url) continue;
    const start = toMs(row.start_time);
    const end = toMs(row.end_time);
    if (start === null || end === null || end <= now) continue;
    out.push({
      id: String(row.id),
      title: row.summary || "",
      start,
      end,
      url,
      platform: platformOf(url),
    });
  }
  return out.sort((a, b) => a.start - b.start);
}

module.exports = { shapeUpcomingEvents, platformOf, joinUrlOf };
