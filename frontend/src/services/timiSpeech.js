export function checkActive(signal) {
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
}

const base = process.env.REACT_APP_TIMI_ASR_BASE ||
  "https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84";
const assets = (process.env.PUBLIC_URL || "") + "/timi/";
const key = "timi_stt_engine";
// In 16 kHz samples: a sentence ends after 700 ms of silence. Words are written down every 800 ms
// while the user speaks, and once more 240 ms into a pause so they are ready when the sentence ends.
const END = 11200, STEP = 12800, PAUSE = 3840, TAIL = 3200;
const QUIET = 300; // ms without new words from the browser's own engine, which tells nothing about pauses
const NAME_TAIL = 350; // ms, the wake model can fire just before the name ends
const NAME_SAMPLES = 37600; // 2 s before the wake model fired plus the tail, at 16 kHz
export const serviceFailure = code =>
  ["network", "service-not-allowed", "language-not-supported"].includes(code);

export function webSpeech(Recognition, signal, preview, timeout) {
  return new Promise((resolve, reject) => {
    const rec = new Recognition();
    rec.lang = "vi-VN";
    rec.interimResults = true;
    rec.continuous = false;
    let final = "", heard = false, quiet;
    const abort = () => finish("aborted");
    const timer = setTimeout(() => {
      try { rec.stop(); } catch { finish("aborted"); }
    }, timeout);
    const limit = setTimeout(() => finish("no-speech"), timeout + 1500);
    function finish(code) {
      clearTimeout(timer);
      clearTimeout(limit);
      clearTimeout(quiet);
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
      const text = join(results);
      preview(text);
      clearTimeout(quiet);
      if (text) quiet = setTimeout(() => preview(text, true), QUIET);
    };
    rec.onerror = e => finish(e.error);
    rec.onend = () => finish(final.trim() ? null : heard ? "unclear" : "no-speech");
    signal.addEventListener("abort", abort);
    try { rec.start(); } catch (e) { finish(e.name); }
  });
}

// Keep the microphone open until the transcriber finds words or time runs out. Sounds
// without words, such as Timi's own chime, must not end the user's turn.
async function hear(ctx, signal, timeout, transcribe, preview, accept) {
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
    // The current sentence starts at "from" and, once silence follows it, stops at "end".
    // "heardTo" is how far the latest "words" reach.
    let length = 0, from = 0, end = 0, lastVoice = 0, heardTo = 0, words = "", pending = null;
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
      function check(to) {
        heardTo = to;
        pending = transcribe(samples.slice(from, to)).then(text => {
          pending = null;
          words = text;
          // The second value: the user has been silent since these words, so they may be all there is.
          if (words) preview(words, to - lastVoice >= PAUSE);
        });
        pending.catch(e => { close(); reject(e); });
        return pending;
      }
      const accepted = () => words && (!accept || accept(words));
      // Drop a sentence that was not for Timi and go on with what came after it.
      function next() {
        from = heardTo = end;
        if (lastVoice <= end) lastVoice = 0;
        end = 0;
        words = "";
      }
      async function finish() {
        close();
        try {
          await pending;
          if (signal.aborted) return abort();
          if (end && heardTo < end) await check(end);
          if (end && !accepted()) next();
          if (!end && length > heardTo && (!words || heardTo < lastVoice)) await check(length);
          resolve(accepted() ? words : "");
        } catch (e) { reject(e); }
      }
      signal.addEventListener("abort", abort);
      mic.port.onmessage = ({ data }) => {
        samples.set(data, length);
        length += data.length;
        const power = data.reduce((sum, n) => sum + n * n, 0) / data.length;
        if (power > 0.0001) {
          if (!lastVoice) heardTo = length;
          lastVoice = length;
        }
        if (length >= timeout * 16) return finish();
        if (!lastVoice) return;
        // ponytail: loudness only decides when to check, Silero in the worker decides what is speech.
        const silence = length - lastVoice;
        if (!end && silence >= END) end = lastVoice + TAIL;
        if (pending) return;
        if (end) {
          if (heardTo < end) check(end);
          else if (accepted()) {
            close();
            resolve(words);
          } else next();
        } else if (heardTo < lastVoice + TAIL && (silence >= PAUSE || (!silence && length - heardTo >= STEP))) check(length);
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

// The local engine has no word for "Timi": "Hey Timi" comes out as "Hay ti mi", "Hai mỹ", "Hate me"
// or just "Hai". Film dialogue almost never takes that shape.
export function isTimiName(text) {
  const words = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z ]/g, "").trim();
  return /^h[ae][iyt]( ?[a-z ]{0,5}?m[iey]\b|$)|\bt[hr]?[iy] ?m[iy]\b/.test(words);
}

// One instance per enabled session. Only one turn can use the worker at a time.
export function createSpeech(ctx, signal, progress) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let local = !Recognition, worker, loaded = false, worklet, loading, showProgress = false;
  const recent = new Float32Array(NAME_SAMPLES);
  let stream, ear, queue = Promise.resolve();
  try { local ||= sessionStorage.getItem(key) === "tinyasr"; } catch {}
  signal.addEventListener("abort", () => { worker?.terminate(); unwatch(); }, { once: true });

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
        if (data.progress != null && showProgress) progress(data.progress);
        if (data.ready || typeof data.text === "string") finish(null, data.text);
      };
      worker.postMessage(data, data.samples ? [data.samples.buffer] : []);
    });
  }

  // The worker answers one request at a time: a wake check may still run when a turn starts.
  function transcribe(samples, timeout) {
    const result = queue.then(async () => {
      if (!loaded) await load();
      return request({ samples }, timeout);
    });
    queue = result.catch(() => {});
    return result;
  }

  function load() {
    loading ||= (async () => {
      worklet ||= ctx.audioWorklet.addModule(assets + "mic.js");
      await worklet;
      checkActive(signal);
      worker = new Worker(assets + "asr.js");
      await request({ base: base.replace(/\/$/, "") }, 120000);
      loaded = true;
      attach();
    })().finally(() => { loading = null; });
    return loading;
  }

  async function prepare() {
    if (!local || loaded) return;
    showProgress = true;
    progress(0);
    try {
      await load();
      try { sessionStorage.setItem(key, "tinyasr"); } catch {}
    } finally {
      showProgress = false;
      if (!signal.aborted) progress(null);
    }
  }

  // Load the engine quietly, only to check the wake phrase.
  function warm() {
    if (!loaded) load().catch(e => console.warn("[Timi] Wake check unavailable:", e.message));
  }

  function attach() {
    if (!stream || !loaded || ear) return;
    try {
      const source = ctx.createMediaStreamSource(stream);
      const mic = new AudioWorkletNode(ctx, "timi-mic");
      mic.port.onmessage = ({ data }) => {
        recent.copyWithin(0, data.length);
        recent.set(data, recent.length - data.length);
      };
      source.connect(mic);
      ear = { source, mic };
    } catch (e) {
      console.warn("[Timi] Wake check unavailable:", e.message);
    }
  }

  // Keep the last moments of the microphone the wake model listens to.
  function watch(wakeStream) {
    unwatch();
    stream = wakeStream;
    attach();
  }

  function unwatch() {
    stream = null;
    if (!ear) return;
    ear.mic.port.onmessage = null;
    ear.source.disconnect();
    ear.mic.disconnect();
    ear.mic.port.close();
    ear = null;
    recent.fill(0);
  }

  // Whether the sound that woke Timi really was its name. When it cannot tell, the call counts.
  async function heardName() {
    if (!loaded || !ear) return true;
    await new Promise(resolve => setTimeout(resolve, NAME_TAIL));
    if (!loaded || !ear) return true;
    const peak = recent.reduce((max, n) => Math.max(max, Math.abs(n)), 0);
    if (!peak) return true;
    const gain = Math.min(10, 0.6 / peak);
    try {
      return isTimiName(await transcribe(recent.map(n => n * gain), 5000));
    } catch (e) {
      console.warn("[Timi] Wake check failed:", e.message);
      return true;
    }
  }

  async function listen(preview, timeout, onRetry, accept) {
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
    return hear(ctx, signal, timeout, samples => transcribe(samples, 15000), preview, accept);
  }
  return { prepare, listen, warm, watch, unwatch, heardName };
}
