const test = require("node:test");
const assert = require("node:assert/strict");

async function load() {
  return import("../../src/lib/rendererFetch.ts");
}

test("proxies only cross-origin http(s) calls to non-Google-auth hosts", async () => {
  const { shouldProxy } = await load();
  const page = "null"; // file:// pages have an opaque origin
  assert.equal(shouldProxy("https://api.groq.com/openai/v1/chat", page), true);
  assert.equal(shouldProxy("http://127.0.0.1:11434/api/tags", page), true);
  assert.equal(shouldProxy("http://localhost:1234/v1/models", page), true);
  assert.equal(shouldProxy("./assets/x.json", page), false);
  assert.equal(shouldProxy("file:///C:/x.json", page), false);
  assert.equal(shouldProxy("blob:null/abc", page), false);
  assert.equal(shouldProxy("data:text/plain,hi", page), false);
  assert.equal(shouldProxy("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword", page), false);
  assert.equal(shouldProxy("https://securetoken.googleapis.com/v1/token", page), false);
  assert.equal(shouldProxy("https://void-app.firebaseapp.com/__/auth/handler", page), false);
  assert.equal(shouldProxy("https://generativelanguage.googleapis.com/v1beta/models", page), true);
  assert.equal(shouldProxy("http://localhost:5183/x", "http://localhost:5183"), false);
});

// Wire the renderer wrapper to a fake bridge that behaves like the main process.
function fakeApi({ status = 200, chunks = [], failStart = null, hold = false }) {
  const handlers = { chunk: [], end: [], error: [] };
  const calls = { start: [], abort: [] };
  return {
    calls,
    api: {
      netFetchStart: async (id, url, init) => {
        calls.start.push({ id, url, init });
        if (failStart) throw new Error(failStart);
        if (!hold) {
          setTimeout(() => {
            chunks.forEach((text) =>
              handlers.chunk.forEach((cb) => cb({ id, chunk: new TextEncoder().encode(text) }))
            );
            handlers.end.forEach((cb) => cb({ id }));
          }, 5);
        }
        return { status, statusText: "OK", headers: [["content-type", "text/event-stream"]] };
      },
      netFetchAbort: (id) => calls.abort.push(id),
      onNetFetchChunk: (cb) => (handlers.chunk.push(cb), () => {}),
      onNetFetchEnd: (cb) => (handlers.end.push(cb), () => {}),
      onNetFetchError: (cb) => (handlers.error.push(cb), () => {}),
    },
  };
}

test("returns a streaming Response built from proxied chunks", async () => {
  const { createProxiedFetch } = await load();
  const fake = fakeApi({ chunks: ["hello ", "world"] });
  const f = createProxiedFetch({
    api: fake.api,
    original: async () => assert.fail("must not use the browser fetch"),
    pageOrigin: "null",
  });
  const res = await f("https://api.test/v1/chat", {
    method: "POST",
    headers: { Authorization: "Bearer k", "Content-Type": "application/json" },
    body: '{"stream":true}',
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("content-type"), "text/event-stream");
  assert.equal(await res.text(), "hello world");
  const sent = fake.calls.start[0];
  assert.equal(sent.init.method, "POST");
  assert.equal(sent.init.body, '{"stream":true}');
  assert.equal(sent.init.headers.authorization, "Bearer k");
});

test("passes same-origin, relative and FormData requests to the browser fetch", async () => {
  const { createProxiedFetch } = await load();
  const fake = fakeApi({});
  const seen = [];
  const f = createProxiedFetch({
    api: fake.api,
    original: async (input) => (seen.push(String(input)), new Response("direct")),
    pageOrigin: "null",
  });
  await f("./assets/data.json");
  await f("https://api.test/upload", { method: "POST", body: new FormData() });
  assert.deepEqual(seen, ["./assets/data.json", "https://api.test/upload"]);
  assert.equal(fake.calls.start.length, 0);
});

test("does not send a body with GET", async () => {
  const { createProxiedFetch } = await load();
  const fake = fakeApi({ chunks: ["[]"] });
  const f = createProxiedFetch({ api: fake.api, original: async () => assert.fail("no"), pageOrigin: "null" });
  const res = await f(new Request("http://127.0.0.1:11434/api/tags"));
  assert.equal(await res.text(), "[]");
  assert.equal(fake.calls.start[0].init.body, undefined);
});

test("maps a failed connection to a TypeError without the IPC prefix", async () => {
  const { createProxiedFetch } = await load();
  const fake = fakeApi({
    failStart: "Error invoking remote method 'net-fetch:start': Error: connect ECONNREFUSED 127.0.0.1:11434",
  });
  const f = createProxiedFetch({ api: fake.api, original: async () => assert.fail("no"), pageOrigin: "null" });
  await assert.rejects(f("http://127.0.0.1:11434/api/tags"), (err) => {
    assert.ok(err instanceof TypeError);
    assert.match(err.message, /^connect ECONNREFUSED/);
    return true;
  });
});

test("aborting rejects with AbortError and tells the main process", async () => {
  const { createProxiedFetch } = await load();
  const fake = fakeApi({ hold: true });
  const f = createProxiedFetch({ api: fake.api, original: async () => assert.fail("no"), pageOrigin: "null" });
  const controller = new AbortController();
  const res = await f("https://api.test/stream", { signal: controller.signal });
  const reading = res.text();
  controller.abort();
  await assert.rejects(reading, (err) => err.name === "AbortError");
  assert.equal(fake.calls.abort.length, 1);

  const already = new AbortController();
  already.abort();
  await assert.rejects(f("https://api.test/x", { signal: already.signal }), (err) => err.name === "AbortError");
});

test("204 responses carry no body", async () => {
  const { createProxiedFetch } = await load();
  const fake = fakeApi({ status: 204 });
  const f = createProxiedFetch({ api: fake.api, original: async () => assert.fail("no"), pageOrigin: "null" });
  const res = await f("https://api.test/ping", { method: "DELETE" });
  assert.equal(res.status, 204);
  assert.equal(res.body, null);
});

test("an abort that lands while the request is starting still rejects with AbortError", async () => {
  const { createProxiedFetch } = await load();
  const controller = new AbortController();
  const f = createProxiedFetch({
    api: {
      ...fakeApi({}).api,
      netFetchStart: async () => {
        controller.abort();
        throw new Error("Aborted");
      },
    },
    original: async () => assert.fail("no"),
    pageOrigin: "null",
  });
  await assert.rejects(f("https://api.test/slow", { signal: controller.signal }), (err) => err.name === "AbortError");
});
