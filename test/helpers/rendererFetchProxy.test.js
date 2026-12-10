const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const {
  registerRendererFetchProxy,
  validateRequest,
  cleanHeaders,
} = require("../../src/helpers/rendererFetchProxy");

// A tiny stand-in for ipcMain + a renderer's webContents.
function createBridge({ fetchImpl, trusted = true }) {
  const handlers = new Map();
  const listeners = new Map();
  const sent = [];
  const sender = Object.assign(new EventEmitter(), {
    id: 7,
    isDestroyed: () => false,
    send: (channel, payload) => sent.push([channel, payload]),
  });
  const ipcMain = {
    handle: (channel, fn) => handlers.set(channel, fn),
    on: (channel, fn) => listeners.set(channel, fn),
  };
  registerRendererFetchProxy({ ipcMain, fetchImpl, isTrustedSender: () => trusted });
  const event = { sender };
  return {
    sent,
    start: (request) => handlers.get("net-fetch:start")(event, request),
    abort: (id) => listeners.get("net-fetch:abort")(event, id),
  };
}

const streamOf = (...parts) =>
  new ReadableStream({
    start(controller) {
      parts.forEach((part) => controller.enqueue(new TextEncoder().encode(part)));
      controller.close();
    },
  });

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

test("rejects non-http protocols and unsupported bodies", () => {
  assert.throws(() => validateRequest("file:///etc/passwd", {}), /Blocked protocol/);
  assert.throws(() => validateRequest("ftp://host/x", {}), /Blocked protocol/);
  assert.throws(() => validateRequest("not a url", {}), /Invalid URL/);
  assert.throws(() => validateRequest("https://a.test", { body: { x: 1 } }), /Unsupported/);
  assert.doesNotThrow(() => validateRequest("http://127.0.0.1:11434/api/tags", {}));
});

test("strips headers the browser owns", () => {
  assert.deepEqual(
    cleanHeaders({ Authorization: "Bearer k", Origin: "null", Cookie: "a=b", Host: "x" }),
    { Authorization: "Bearer k" }
  );
});

test("streams the body back in order after returning the status line", async () => {
  const bridge = createBridge({
    fetchImpl: async () =>
      new Response(streamOf("data: one\n\n", "data: two\n\n"), {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      }),
  });
  const head = await bridge.start({ id: "r1", url: "https://api.test/v1/chat", init: { method: "POST", body: "{}" } });
  assert.equal(head.status, 200);
  assert.deepEqual(head.headers, [["content-type", "text/event-stream"]]);
  await settle();
  const chunks = bridge.sent.filter(([ch]) => ch === "net-fetch:chunk").map(([, p]) => Buffer.from(p.chunk).toString());
  assert.deepEqual(chunks, ["data: one\n\n", "data: two\n\n"]);
  assert.equal(bridge.sent.at(-1)[0], "net-fetch:end");
});

test("forwards method, headers and body to the fetch implementation", async () => {
  let seen;
  const bridge = createBridge({
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return new Response("ok");
    },
  });
  await bridge.start({
    id: "r2",
    url: "http://127.0.0.1:11434/api/chat",
    init: { method: "POST", headers: { "Content-Type": "application/json", Origin: "null" }, body: '{"a":1}' },
  });
  assert.equal(seen.url, "http://127.0.0.1:11434/api/chat");
  assert.equal(seen.init.method, "POST");
  assert.deepEqual(seen.init.headers, { "Content-Type": "application/json" });
  assert.equal(seen.init.body, '{"a":1}');
});

test("refuses untrusted senders and blocked URLs before fetching", async () => {
  let called = false;
  const fetchImpl = async () => {
    called = true;
    return new Response("x");
  };
  const untrusted = createBridge({ fetchImpl, trusted: false });
  await assert.rejects(untrusted.start({ id: "a", url: "https://a.test", init: {} }), /Untrusted/);
  const trusted = createBridge({ fetchImpl });
  await assert.rejects(trusted.start({ id: "b", url: "file:///C:/secret", init: {} }), /Blocked protocol/);
  await assert.rejects(trusted.start({ url: "https://a.test" }), /request id/);
  assert.equal(called, false);
});

test("surfaces a failed connection as a rejected start", async () => {
  const bridge = createBridge({
    fetchImpl: async () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:11434");
    },
  });
  await assert.rejects(
    bridge.start({ id: "r3", url: "http://127.0.0.1:11434/api/tags", init: {} }),
    /ECONNREFUSED/
  );
});

test("abort cancels the in-flight request and reports it", async () => {
  let signal;
  const bridge = createBridge({
    fetchImpl: async (_url, init) => {
      signal = init.signal;
      return new Response(
        new ReadableStream({
          start(controller) {
            init.signal.addEventListener("abort", () => controller.error(new Error("aborted")));
          },
        })
      );
    },
  });
  await bridge.start({ id: "r4", url: "https://a.test/stream", init: {} });
  bridge.abort("r4");
  await settle();
  assert.equal(signal.aborted, true);
  assert.deepEqual(bridge.sent.at(-1), ["net-fetch:error", { id: "r4", message: "Aborted" }]);
});
