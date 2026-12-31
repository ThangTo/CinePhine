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
    let final = "", heard = false;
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
      heard ||= !!join(results);
      preview(join(results));
    };
    rec.onerror = e => finish(e.error);
    rec.onend = () => finish(final.trim() ? null : heard ? "unclear" : "no-speech");
    signal.addEventListener("abort", abort);
    try { rec.start(); } catch (e) { finish(e.name); }
  });
}

// Keep the microphone open until the transcriber finds words or time runs out. Sounds
// without words, such as Timi's own chime, must not end the user's turn.
async function hear(ctx, signal, timeout, transcribe, processing) {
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
    let length = 0, from = 0, lastVoice = 0, pending = null;
    const text = await new Promise((resolve, reject) => {
      const timer = setTimeout(finish, timeout);
      function close() {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        mic.port.onmessage = null;
      }
      function abort() {
        close();
        reject(new Error("aborted"));
      }
      function check() {
        const chunk = samples.slice(from, length);
        from = length;
        lastVoice = 0;
        pending = transcribe(chunk).then(words => {
          pending = null;
          if (words) {
            close();
            resolve(words);
          }
          return words;
        });
        pending.catch(e => { close(); reject(e); });
        return pending;
      }
      async function finish() {
        close();
        try {
          if (await pending) return;
          if (signal.aborted) return abort();
          if (lastVoice) processing();
          resolve(length > from ? await check() : "");
        } catch (e) { reject(e); }
      }
      signal.addEventListener("abort", abort);
      mic.port.onmessage = ({ data }) => {
        samples.set(data, length);
        length += data.length;
        const power = data.reduce((sum, n) => sum + n * n, 0) / data.length;
        if (power > 0.0001) lastVoice = length;
        if (length >= timeout * 16) finish();
        // ponytail: loudness only decides when to check, Silero in the worker decides what is speech.
        else if (!pending && lastVoice && length - lastVoice >= 11200) check();
      };
      source.connect(mic);
    });
    if (!text) throw Error("no-speech");
    return text;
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
    return hear(ctx, signal, timeout, samples => request({ samples }, 15000), processing);
  }
  return { prepare, listen };
}
