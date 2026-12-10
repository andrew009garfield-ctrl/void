// Routes cross-origin fetches through the main process (see
// src/helpers/rendererFetchProxy.js). With webSecurity on, the browser would
// block AI providers and local servers that send no CORS headers; the main
// process has no such limit.
//
// Same-origin requests, Firebase / Google auth hosts (they speak CORS and set
// up their own credentials), non-http(s) URLs and body types the proxy cannot
// carry (FormData, streams) keep using the browser's fetch.

type ProxyApi = {
  netFetchStart: (
    id: string,
    url: string,
    init: { method?: string; headers?: Record<string, string>; body?: string | Uint8Array; redirect?: string }
  ) => Promise<{ status: number; statusText: string; headers: [string, string][] }>;
  netFetchAbort: (id: string) => void;
  onNetFetchChunk: (cb: (p: { id: string; chunk: Uint8Array }) => void) => () => void;
  onNetFetchEnd: (cb: (p: { id: string }) => void) => () => void;
  onNetFetchError: (cb: (p: { id: string; message: string }) => void) => () => void;
};

const DIRECT_HOST_SUFFIXES = [
  "identitytoolkit.googleapis.com",
  "securetoken.googleapis.com",
  "firestore.googleapis.com",
  "firebaseapp.com",
  "firebaseio.com",
  "apis.google.com",
  "accounts.google.com",
];
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);

export function shouldProxy(url: string, pageOrigin: string): boolean {
  let parsed: URL;
  try {
    // No base: a file:// page has the opaque origin "null", which is no valid
    // base, and relative URLs never need the proxy.
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (parsed.origin === pageOrigin) return false;
  return !DIRECT_HOST_SUFFIXES.some((suffix) => parsed.host.endsWith(suffix));
}

async function readBody(
  input: RequestInfo | URL,
  init: RequestInit | undefined
): Promise<{ body?: string | Uint8Array; supported: boolean }> {
  const raw = init?.body ?? (input instanceof Request ? await input.clone().arrayBuffer() : undefined);
  if (raw == null) return { supported: true };
  if (typeof raw === "string") return { body: raw, supported: true };
  if (raw instanceof ArrayBuffer) return { body: new Uint8Array(raw), supported: true };
  if (ArrayBuffer.isView(raw)) {
    return { body: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength), supported: true };
  }
  if (raw instanceof Blob) return { body: new Uint8Array(await raw.arrayBuffer()), supported: true };
  if (raw instanceof URLSearchParams) return { body: raw.toString(), supported: true };
  return { supported: false };
}

export function createProxiedFetch(opts: {
  api: ProxyApi;
  original: typeof fetch;
  pageOrigin: string;
}): typeof fetch {
  const { api, original, pageOrigin } = opts;
  const streams = new Map<string, ReadableStreamDefaultController<Uint8Array>>();
  let counter = 0;

  api.onNetFetchChunk(({ id, chunk }) => streams.get(id)?.enqueue(chunk));
  api.onNetFetchEnd(({ id }) => {
    streams.get(id)?.close();
    streams.delete(id);
  });
  api.onNetFetchError(({ id, message }) => {
    streams.get(id)?.error(new TypeError(message));
    streams.delete(id);
  });

  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!shouldProxy(url, pageOrigin)) return original(input, init);

    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const bodyless = method === "GET" || method === "HEAD";
    const { body, supported } = bodyless ? { body: undefined, supported: true } : await readBody(input, init);
    if (!supported) return original(input, init);

    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    if (signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");

    const headers: Record<string, string> = {};
    new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined)).forEach(
      (value, key) => {
        headers[key] = value;
      }
    );
    const id = `nf-${Date.now().toString(36)}-${++counter}`;
    // Register before the request starts so no early chunk is dropped.
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        streams.set(id, controller);
      },
      cancel() {
        streams.delete(id);
        api.netFetchAbort(id);
      },
    });

    const onAbort = () => {
      api.netFetchAbort(id);
      streams.get(id)?.error(new DOMException("The operation was aborted.", "AbortError"));
      streams.delete(id);
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const head = await api.netFetchStart(id, url, { method, headers, body, redirect: init?.redirect });
      if (signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");
      return new Response(NULL_BODY_STATUSES.has(head.status) ? null : stream, {
        status: head.status,
        statusText: head.statusText,
        headers: head.headers,
      });
    } catch (error) {
      streams.delete(id);
      signal?.removeEventListener("abort", onAbort);
      if (error instanceof DOMException) throw error;
      if (signal?.aborted) throw new DOMException("The operation was aborted.", "AbortError");
      throw new TypeError(
        error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "") : "Network request failed"
      );
    }
  };
}

/** Installs the proxy over window.fetch when the Electron bridge is present. */
export function installRendererFetch(): void {
  const api = (window as unknown as { electronAPI?: Partial<ProxyApi> }).electronAPI;
  if (!api?.netFetchStart || !api.netFetchAbort || !api.onNetFetchChunk) return;
  window.fetch = createProxiedFetch({
    api: api as ProxyApi,
    original: window.fetch.bind(window),
    pageOrigin: window.location.origin,
  });
}
