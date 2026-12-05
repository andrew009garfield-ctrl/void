const test = require("node:test");
const assert = require("node:assert/strict");
const { SegmentCollector, parseCaptionBlock } = require("../lib/segments");

test("a growing caption becomes one segment", () => {
  const c = new SegmentCollector();
  c.update("b1", "Priya", "Hel", 0);
  c.update("b1", "Priya", "Hello wor", 500);
  c.update("b1", "Priya", "Hello world", 900);
  c.flushIdle(4500);
  assert.deepEqual(c.snapshot(), [{ speaker: "Priya", text: "Hello world", at: 0 }]);
});

test("a speaker change in the same block closes the first segment", () => {
  const c = new SegmentCollector();
  c.update("b1", "Priya", "Morning", 0);
  c.update("b1", "Sam", "Hi all", 1000);
  c.flushAll();
  assert.deepEqual(
    c.snapshot().map((s) => s.speaker),
    ["Priya", "Sam"]
  );
});

test("a re-rendered finished block is not duplicated", () => {
  const c = new SegmentCollector();
  c.update("b1", "Priya", "Let us start", 0);
  c.remove("b1");
  c.update("b2", "Priya", "Let us start the review", 2000);
  c.flushAll();
  assert.equal(c.snapshot().length, 1);
  assert.equal(c.snapshot()[0].text, "Let us start the review");
});

test("idle flush leaves recent blocks open", () => {
  const c = new SegmentCollector();
  c.update("b1", "A", "talking", 0);
  c.flushIdle(1000);
  assert.equal(c.done.length, 0);
  assert.equal(c.snapshot().length, 1);
});

test("parseCaptionBlock splits name and speech", () => {
  assert.deepEqual(parseCaptionBlock("Priya\nHello there\nand welcome"), {
    speaker: "Priya",
    text: "Hello there and welcome",
  });
  assert.equal(parseCaptionBlock("only one line"), null);
});
