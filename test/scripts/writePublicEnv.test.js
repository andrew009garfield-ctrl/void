const test = require("node:test");
const assert = require("node:assert/strict");
const dotenv = require("dotenv");
const { buildPublicEnv } = require("../../scripts/write-public-env");

const SOURCE = [
  "VITE_FIREBASE_API_KEY=AIza-public",
  "GROQ_API_KEY=gsk_private",
  "GEMINI_API_KEY='private gemini'",
  "DEEPGRAM_API_KEY=dg_private # trailing comment",
  "GOOGLE_CALENDAR_CLIENT_ID=abc.apps.googleusercontent.com",
  'FIREBASE_GOOGLE_CLIENT_SECRET="GOCSPX-desktop"',
  "export VOID_LOG_LEVEL=info",
  "EMPTY_PUBLIC=",
].join("\n");

test("keeps only allowlisted keys", () => {
  const parsed = dotenv.parse(buildPublicEnv(SOURCE));
  assert.equal(parsed.VITE_FIREBASE_API_KEY, "AIza-public");
  assert.equal(parsed.GOOGLE_CALENDAR_CLIENT_ID, "abc.apps.googleusercontent.com");
  assert.equal(parsed.FIREBASE_GOOGLE_CLIENT_SECRET, "GOCSPX-desktop");
  assert.equal(parsed.VOID_LOG_LEVEL, "info");
});

test("never copies personal provider keys", () => {
  const out = buildPublicEnv(SOURCE);
  for (const secret of [
    "GROQ_API_KEY",
    "GEMINI_API_KEY",
    "DEEPGRAM_API_KEY",
    "gsk_private",
    "dg_private",
    "private gemini",
  ]) {
    assert.ok(!out.includes(secret), `${secret} leaked`);
  }
});

test("handles a missing .env", () => {
  assert.deepEqual(dotenv.parse(buildPublicEnv("")), {});
});
