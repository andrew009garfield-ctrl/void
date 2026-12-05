const test = require("node:test");
const assert = require("node:assert/strict");
const { shapeUpcomingEvents, platformOf } = require("../../src/helpers/extensionEvents");

const NOW = Date.parse("2026-12-05T10:00:00Z");
const row = (over) => ({
  id: "e1",
  summary: "Standup",
  start_time: "2026-12-05 10:05:00",
  end_time: "2026-12-05 10:30:00",
  is_all_day: 0,
  status: "confirmed",
  self_response_status: "accepted",
  hangout_link: "https://meet.google.com/abc-defg-hij",
  conference_data: null,
  ...over,
});

test("keeps a normal meeting with its platform", () => {
  const [e] = shapeUpcomingEvents([row()], NOW);
  assert.equal(e.platform, "meet");
  assert.equal(e.title, "Standup");
  assert.equal(e.start, Date.parse("2026-12-05T10:05:00Z"));
});

test("skips declined, cancelled, all-day, linkless and ended events", () => {
  const rows = [
    row({ id: "a", self_response_status: "declined" }),
    row({ id: "b", status: "cancelled" }),
    row({ id: "c", is_all_day: 1 }),
    row({ id: "d", hangout_link: null }),
    row({ id: "e", end_time: "2026-12-05 09:30:00" }),
  ];
  assert.deepEqual(shapeUpcomingEvents(rows, NOW), []);
});

test("reads a link from conference_data", () => {
  const conference = JSON.stringify({
    entryPoints: [{ entryPointType: "video", uri: "https://zoom.us/j/123" }],
  });
  const [e] = shapeUpcomingEvents([row({ hangout_link: null, conference_data: conference })], NOW);
  assert.equal(e.platform, "zoom");
});

test("sorts by start and flags unknown platforms", () => {
  const rows = [
    row({ id: "late", start_time: "2026-12-05 11:00:00", end_time: "2026-12-05 11:30:00" }),
    row({ id: "soon", hangout_link: "https://example.com/call" }),
  ];
  const out = shapeUpcomingEvents(rows, NOW);
  assert.deepEqual(out.map((e) => e.id), ["soon", "late"]);
  assert.equal(out[0].platform, null);
  assert.equal(platformOf("not a url"), null);
});
