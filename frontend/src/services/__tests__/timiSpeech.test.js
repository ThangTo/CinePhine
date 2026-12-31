import { createSpeech, serviceFailure, webSpeech } from "../timiSpeech";

test("recognition only commits final text once", async () => {
  let rec;
  class Recognition {
    constructor() { rec = this; }
    start() {}
  }
  const preview = jest.fn();
  const result = webSpeech(Recognition, new AbortController().signal, preview, 7000);
  rec.onresult({results: [Object.assign([{transcript:"Tua"}], {isFinal:true}), [{transcript:"lùi"}]]});
  expect(preview).toHaveBeenCalledWith("Tua lùi");
  rec.onend();
  expect(rec.onend).toBeNull();
  await expect(result).resolves.toBe("Tua");
});

test("only service errors should switch engines", () => {
  expect(["network", "service-not-allowed", "language-not-supported"].every(serviceFailure)).toBe(true);
  expect(["aborted", "audio-capture", "not-allowed", "no-speech"].some(serviceFailure)).toBe(false);
});

test("working Web Speech loads no worker and cancellation does not retry", async () => {
  window.SpeechRecognition = class { start() {} abort() {} };
  const c = new AbortController();
  const speech = createSpeech(null, c.signal, jest.fn());
  await speech.prepare();
  const result = speech.listen(jest.fn(), 7000);
  c.abort();
  await expect(result).rejects.toThrow("aborted");
  delete window.SpeechRecognition;
});

test("a service failure switches once and disabling during the retry cue stops capture", async () => {
  const c = new AbortController();
  const retry = jest.fn(() => c.abort());
  const original = window.Worker;
  window.SpeechRecognition = class {
    start() { this.onerror({ error: "network" }); this.onend?.(); }
    abort() {}
  };
  window.Worker = class {
    postMessage() { this.onmessage({ data: { ready: true } }); }
    terminate() {}
  };
  try {
    const speech = createSpeech({ audioWorklet: { addModule: jest.fn() } }, c.signal, jest.fn());
    await expect(speech.listen(jest.fn(), 7000, jest.fn(), retry)).rejects.toMatchObject({ name: "AbortError" });
    expect(retry).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("timi_stt_engine")).toBe("tinyasr");
  } finally {
    sessionStorage.removeItem("timi_stt_engine");
    window.Worker = original;
    delete window.SpeechRecognition;
  }
});

describe("listening with the local engine", () => {
  const original = { Worker: window.Worker, node: global.AudioWorkletNode, media: navigator.mediaDevices };
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  let mic, replies, requests, tracks;

  beforeEach(() => {
    replies = [];
    requests = [];
    tracks = [{ stop: jest.fn() }];
    window.Worker = class {
      postMessage(data) {
        if (data.base) return this.onmessage({ data: { ready: true } });
        requests.push(data.samples.length);
        this.onmessage({ data: { text: replies.shift() || "" } });
      }
      terminate() {}
    };
    global.AudioWorkletNode = class {
      constructor() { mic = this; this.port = { close() {} }; }
      disconnect() {}
    };
    Object.defineProperty(navigator, "mediaDevices", { configurable: true,
      value: { getUserMedia: async () => ({ getTracks: () => tracks }) } });
  });
  afterEach(() => {
    sessionStorage.removeItem("timi_stt_engine");
    window.Worker = original.Worker;
    global.AudioWorkletNode = original.node;
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: original.media });
  });

  const start = async () => {
    const ctx = { state: "running", audioWorklet: { addModule: jest.fn() },
      createMediaStreamSource: () => ({ connect() {}, disconnect() {} }) };
    const processing = jest.fn();
    const result = createSpeech(ctx, new AbortController().signal, jest.fn()).listen(jest.fn(), 7000, processing);
    result.catch(() => {});
    await flush();
    return { result, processing };
  };
  // The microphone sends 40 ms blocks of 640 samples.
  const hear = async (ms, level) => {
    for (let t = 0; t < ms; t += 40) {
      mic.port.onmessage?.({ data: new Float32Array(640).fill(level) });
      await flush();
    }
  };

  test("Timi's own chime does not end the turn before the user speaks", async () => {
    replies = ["", "Dừng phim"];
    const { result } = await start();
    await hear(320, 0.2);
    await hear(2500, 0);
    expect(tracks[0].stop).not.toHaveBeenCalled();
    await hear(800, 0.1);
    await hear(800, 0);
    await expect(result).resolves.toBe("Dừng phim");
    // The second request holds the new speech, without the chime.
    expect(requests).toHaveLength(2);
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
  });

  test("silence for the whole turn ends as no-speech without a thinking state", async () => {
    const { result, processing } = await start();
    await hear(7100, 0);
    await expect(result).rejects.toThrow("no-speech");
    expect(processing).not.toHaveBeenCalled();
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
  });

  test("speech that is still running at the time limit is transcribed", async () => {
    replies = ["Mở phim Mai"];
    const { result, processing } = await start();
    await hear(6000, 0);
    await hear(1100, 0.1);
    await expect(result).resolves.toBe("Mở phim Mai");
    expect(processing).toHaveBeenCalledTimes(1);
  });
});

test("Web Speech separates silence from words it could not confirm", async () => {
  let rec;
  class Recognition { constructor() { rec = this; } start() {} abort() {} }
  const listen = () => webSpeech(Recognition, new AbortController().signal, jest.fn(), 7000);
  const silent = listen();
  rec.onend();
  await expect(silent).rejects.toThrow("no-speech");
  const unclear = listen();
  rec.onresult({ results: [[{ transcript: "ừm" }]] });
  rec.onend();
  await expect(unclear).rejects.toThrow("unclear");
});
