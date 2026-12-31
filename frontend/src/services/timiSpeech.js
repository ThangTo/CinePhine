export function checkActive(signal) {
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
}

const base = process.env.REACT_APP_TIMI_ASR_BASE ||
  "https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84";
const assets = (process.env.PUBLIC_URL || "") + "/timi/";
const key = "timi_stt_engine";
export const serviceFailure = code =>
  ["network", "service-not-allowed", "language-not-supported"].includes(code);

export function webSpeech(Recognition, signal, preview, timeout) {
  return new Promise((resolve, reject) => {
    const rec = new Recognition();
    rec.lang = "vi-VN";
    rec.interimResults = true;
    rec.continuous = false;
    let final = "";
    const abort = () => finish("aborted");
    const timer = setTimeout(() => {
      try { rec.stop(); } catch { finish("aborted"); }
    }, timeout);
    const limit = setTimeout(() => finish("no-speech"), timeout + 1500);
    function finish(code) {
      clearTimeout(timer);
      clearTimeout(limit);
      signal.removeEventListener("abort", abort);
      rec.onresult = rec.onerror = rec.onend = null;
      if (code) {
        try { rec.abort(); } catch {}
        reject(new Error(code));
      } else resolve(final.trim());
    }
    rec.onresult = e => {
      const results = Array.from(e.results);
      const join = rows => rows.map(row => row[0].transcript).join(" ").trim();
      final = join(results.filter(row => row.isFinal));
      preview(join(results));
    };
    rec.onerror = e => finish(e.error);
    rec.onend = () => finish();
    signal.addEventListener("abort", abort);
    try { rec.start(); } catch (e) { finish(e.name); }
  });
}

async function record(ctx, signal, timeout) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let source, mic;
  try {
    checkActive(signal);
    if (ctx.state !== "running") throw Error("audio-locked");
    source = ctx.createMediaStreamSource(stream);
    mic = new AudioWorkletNode(ctx, "timi-mic");
    const samples = new Float32Array(Math.ceil(timeout * 16) + 640);
    let length = 0, lastVoice = 0;
    await new Promise(resolve => {
      const timer = setTimeout(end, timeout);
      function end() {
        clearTimeout(timer);
        signal.removeEventListener("abort", end);
        mic.port.onmessage = null;
        resolve();
      }
      signal.addEventListener("abort", end);
      mic.port.onmessage = ({ data }) => {
        samples.set(data, length);
        length += data.length;
        // ponytail: stop on a quiet tail, Silero filters non-speech in the final pass.
        const power = data.reduce((sum, n) => sum + n * n, 0) / data.length;
        if (power > 0.0001) lastVoice = length;
        if (length >= timeout * 16 || (lastVoice && length - lastVoice >= 11200)) end();
      };
      source.connect(mic);
    });
    checkActive(signal);
    return samples.slice(0, length);
  } finally {
    stream.getTracks().forEach(t => t.stop());
    source?.disconnect();
    mic?.disconnect();
    mic?.port.close();
  }
}

// One instance per enabled session. Only one turn can use the worker at a time.
export function createSpeech(ctx, signal, progress) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let local = !Recognition, worker, loaded = false, worklet;
  try { local ||= sessionStorage.getItem(key) === "tinyasr"; } catch {}
  signal.addEventListener("abort", () => worker?.terminate(), { once: true });

  function request(data, timeout) {
    checkActive(signal);
    return new Promise((resolve, reject) => {
      const abort = () => finish("aborted");
      const timer = setTimeout(() => finish("timeout"), timeout);
      function finish(error, value) {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        worker.onmessage = worker.onerror = null;
        if (error) {
          worker.terminate();
          loaded = false;
          reject(new Error(error));
        } else resolve(value);
      }
      signal.addEventListener("abort", abort);
      worker.onerror = () => finish("worker");
      worker.onmessage = ({ data }) => {
        if (data.error) return finish(data.error);
        if (data.progress != null) progress(data.progress);
        if (data.ready || typeof data.text === "string") finish(null, data.text);
      };
      worker.postMessage(data, data.samples ? [data.samples.buffer] : []);
    });
  }

  async function prepare() {
    if (!local || loaded) return;
    progress(0);
    try {
      worklet ||= ctx.audioWorklet.addModule(assets + "mic.js");
      await worklet;
      checkActive(signal);
      worker = new Worker(assets + "asr.js");
      await request({ base: base.replace(/\/$/, "") }, 120000);
      loaded = true;
      try { sessionStorage.setItem(key, "tinyasr"); } catch {}
    } finally {
      if (!signal.aborted) progress(null);
    }
  }

  async function listen(preview, timeout, processing, onRetry) {
    checkActive(signal);
    if (!local) {
      try {
        const text = await webSpeech(Recognition, signal, preview, timeout);
        if (text) {
          try { sessionStorage.setItem(key, "webspeech"); } catch {}
        }
        return text;
      } catch (e) {
        if (!serviceFailure(e.message)) throw e;
        local = true;
        preview("");
        await prepare();
        checkActive(signal);
        await onRetry?.();
      }
    }
    await prepare();
    checkActive(signal);
    const samples = await record(ctx, signal, timeout);
    processing();
    return request({ samples }, 15000);
  }
  return { prepare, listen };
}
