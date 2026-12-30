// TinyASR C API (Apache-2.0), https://github.com/dkaraush/tinyasr
// Single-threaded WASM keeps cross-origin HLS sources usable without COEP.
const files = [
  ["web/tinyasr.wasm", 885977, "/q9nT4W2b/gCQzl/PBDxA9Xu+S/64ndJBgHqRa8usOc="],
  ["models/silero_vad.onnx.gz", 1936861, "T0/QlPfQWoUtA3xcGQyR/SwLhwR/T3iNpjrXMi5/vBM="],
  ["models/vi.tzf.gz", 36794081, "MYHdXiOCxEf7CeIEuQ3UP1z5PUTasy7iC7KxYs7hObs="],
];
const total = files.reduce((sum, [, size]) => sum + size, 0);
let api, model, loaded = 0;

async function download(base, [name, size, hash]) {
  const url = base + "/" + name;
  const cache = await self.caches?.open("timi-vi-v1").catch(() => null);
  const hit = await cache?.match(url).catch(() => null);
  const response = hit || await fetch(url, { credentials: "omit" });
  if (!response.ok) throw Error("Download failed");
  const reader = response.body.getReader();
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes.set(value, offset);
    offset += value.length;
    const progress = Math.floor((loaded + offset) * 99 / total);
    if (progress !== Math.floor((loaded + offset - value.length) * 99 / total)) postMessage({ progress });
  }
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (offset !== size || btoa(String.fromCharCode(...digest)) !== hash) {
    if (hit) {
      await cache.delete(url);
      return download(base, [name, size, hash]);
    }
    throw Error("Invalid model version");
  }
  if (!hit) await cache?.put(url, new Response(bytes)).catch(() => {});
  loaded += size;
  if (!name.endsWith(".gz")) return bytes;
  const stream = new Response(bytes).body.pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function put(bytes) {
  const p = api.tinyasr_alloc(bytes.byteLength);
  new Uint8Array(api.memory.buffer, p, bytes.byteLength).set(bytes);
  return p;
}

async function init(base) {
  const wasm = await download(base, files[0]);
  const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } });
  api = instance.exports;
  const vad = await download(base, files[1]);
  const vi = await download(base, files[2]);
  const a = put(vi), b = put(vad);
  model = api.tinyasr_load(a, vi.length, b, vad.length, 0, 0);
  api.tinyasr_dealloc(a, vi.length);
  api.tinyasr_dealloc(b, vad.length);
  if (!model) throw Error("Invalid model");
  postMessage({ progress: 100, ready: true });
}

function transcribe(samples) {
  const lang = put(new TextEncoder().encode("vi\0"));
  const file = api.tinyasr_file_new(model, lang, 1, 0, 0);
  api.tinyasr_dealloc(lang, 3);
  if (!file) throw Error("Invalid session");
  const audio = put(new Uint8Array(samples.buffer));
  try {
    api.tinyasr_file_push(file, audio, samples.length);
    api.tinyasr_file_finish(file);
    const words = [];
    for (let p; (p = api.tinyasr_file_next(file));) {
      const mem = new Uint8Array(api.memory.buffer);
      const json = new TextDecoder().decode(mem.subarray(p, mem.indexOf(0, p)));
      for (const word of JSON.parse(json)) words.push(word.text);
    }
    return words.join(" ").trim();
  } finally {
    api.tinyasr_dealloc(audio, samples.byteLength);
    api.tinyasr_file_free(file);
  }
}

onmessage = async ({ data }) => {
  try {
    if (data.base) await init(data.base);
    else postMessage({ text: transcribe(data.samples) });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
