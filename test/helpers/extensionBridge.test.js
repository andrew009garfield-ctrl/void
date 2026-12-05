const test = require("node:test");
const assert = require("node:assert/strict");
const { buildMeetingNote } = require("../../src/helpers/extensionMeetingNote");

const base = { platform: "meet", title: "Weekly sync", startedAt: 1000, endedAt: 61000 };

test("builds a meeting note with named speakers and duration", () => {
  const note = buildMeetingNote({
    ...base,
    segments: [
      { speaker: "You", text: "Hello team", at: 2000 },
      { speaker: "Priya", text: "Hi, ready", at: 3000 },
    ],
    participants: ["Priya", "Sam"],
  });
  assert.equal(note.title, "Weekly sync");
  assert.equal(note.durationSeconds, 60);
  const segments = JSON.parse(note.transcript);
  assert.equal(segments[0].source, "mic");
  assert.equal(segments[1].source, "system");
  assert.equal(segments[1].speakerName, "Priya");
  assert.equal(segments[0].speaker, "you");
  assert.equal(segments[1].speaker, "ext:priya");
  const names = JSON.parse(note.participants).map((p) => p.displayName);
  assert.deepEqual(names.sort(), ["Priya", "Sam", "You"]);
});

test("drops empty text and rejects an empty transcript", () => {
  assert.throws(
    () => buildMeetingNote({ ...base, segments: [{ speaker: "A", text: "   " }] }),
    /No transcript text/
  );
});

test("rejects a non-array segments field", () => {
  assert.throws(() => buildMeetingNote({ ...base, segments: "nope" }), /segments must be an array/);
});

test("falls back to a platform title and clips long text", () => {
  const note = buildMeetingNote({
    platform: "teams",
    startedAt: 1000,
    segments: [{ speaker: "A", text: "x".repeat(9000) }],
  });
  assert.match(note.title, /^Microsoft Teams /);
  assert.equal(JSON.parse(note.transcript)[0].text.length, 4000);
});
