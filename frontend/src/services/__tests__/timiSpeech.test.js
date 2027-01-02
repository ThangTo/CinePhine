import { createSpeech, isTimiName, serviceFailure, webSpeech } from "../timiSpeech";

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

test("words that stay the same for a moment count as a pause", () => {
  jest.useFakeTimers();
  let rec;
  class Recognition {
    constructor() { rec = this; }
    start() {}
    abort() {}
  }
  const controller = new AbortController(), preview = jest.fn();
  webSpeech(Recognition, controller.signal, preview, 7000).catch(() => {});
  const hear = transcript => rec.onresult({ results: [[{ transcript }]] });
  hear("phim nào");
  jest.advanceTimersByTime(200);
  hear("phim nào hợp");
  jest.advanceTimersByTime(200);
  expect(preview).not.toHaveBeenCalledWith(expect.anything(), true);
  jest.advanceTimersByTime(200);
  expect(preview).toHaveBeenLastCalledWith("phim nào hợp", true);
  controller.abort();
  jest.useRealTimers();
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
    await expect(speech.listen(jest.fn(), 7000, retry)).rejects.toMatchObject({ name: "AbortError" });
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

  const start = async accept => {
    const ctx = { state: "running", audioWorklet: { addModule: jest.fn() },
      createMediaStreamSource: () => ({ connect() {}, disconnect() {} }) };
    const preview = jest.fn();
    const result = createSpeech(ctx, new AbortController().signal, jest.fn()).listen(preview, 7000, jest.fn(), accept);
    result.catch(() => {});
    await flush();
    return { result, preview };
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

  test("words appear while the user is still speaking, and the full sentence is returned", async () => {
    replies = ["Tua", "Tua tới", "Tua tới 10 giây"];
    const { result, preview } = await start();
    await hear(900, 0.1);
    expect(preview).toHaveBeenLastCalledWith("Tua", false);
    await hear(900, 0.1);
    expect(preview).toHaveBeenLastCalledWith("Tua tới", false);
    expect(tracks[0].stop).not.toHaveBeenCalled();
    await hear(400, 0);
    expect(preview).toHaveBeenLastCalledWith("Tua tới 10 giây", true);
    await hear(400, 0);
    await expect(result).resolves.toBe("Tua tới 10 giây");
    // Nothing is transcribed again once the last words are covered.
    expect(requests).toHaveLength(3);
  });

  test("a command right after film dialogue is heard on its own, even while the dialogue is still being checked", async () => {
    // The worker is slow: it answers only when told to.
    const waiting = [];
    window.Worker.prototype.postMessage = function (data) {
      if (data.base) return this.onmessage({ data: { ready: true } });
      requests.push(data.samples.length);
      waiting.push(text => this.onmessage({ data: { text } }));
    };
    const { result } = await start(text => text === "Dừng phim");
    await hear(600, 0.1);
    await hear(1000, 0);
    await hear(600, 0.2);
    waiting.shift()("Em yêu anh");
    await hear(400, 0);
    waiting.shift()("Dừng phim");
    await hear(500, 0);
    await expect(result).resolves.toBe("Dừng phim");
    // Neither request mixes the two sentences.
    expect(requests).toHaveLength(2);
    expect(Math.max(...requests)).toBeLessThan(2000 * 16);
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
  });

  test("a turn with only rejected words ends as no-speech", async () => {
    replies = ["Em yêu anh"];
    const { result } = await start(() => false);
    await hear(600, 0.1);
    await hear(6500, 0);
    await expect(result).rejects.toThrow("no-speech");
  });

  test("silence for the whole turn ends as no-speech", async () => {
    const { result } = await start();
    await hear(7100, 0);
    await expect(result).rejects.toThrow("no-speech");
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
  });

  test("speech that is still running at the time limit is transcribed", async () => {
    replies = ["Mở phim", "Mở phim Mai"];
    const { result } = await start();
    await hear(6000, 0);
    await hear(1100, 0.1);
    await expect(result).resolves.toBe("Mở phim Mai");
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

// What the local engine wrote for the wake phrase and for film scenes that fooled the wake model.
test.each(["Hay ti me.", "Hai, mỹ,", "Hate me.", "Hate to me.", "Hatime.", "Hay thì mỹ", "Hai,", "Hay timi.",
  "Hatimi.", "Hay tây mỹ.", "Hai, mỹ, tôi không.", "Hey Timi", "Ê Timi ơi"])("%s is the wake phrase", text => {
  expect(isTimiName(text)).toBe(true);
});
test.each(["", "Du bố", "Cho cưa đông hơn nữa.", "He, was the story with cris? It is.", "Bốn nữa kim cô.",
  "Kỳ lạ.", "Hai người đi đâu đấy?", "Hay mình về đi", "He told me.", "Let's cool, let's cool.",
  "Một couple is anyway by hearted."])("%s is not the wake phrase", text => {
  expect(isTimiName(text)).toBe(false);
});

describe("checking the wake phrase", () => {
  const original = { Worker: window.Worker, node: global.AudioWorkletNode };
  const ctx = { state: "running", audioWorklet: { addModule: jest.fn() },
    createMediaStreamSource: () => ({ connect() {}, disconnect() {} }) };
  let mic, reply, requests, progress, ready;

  beforeEach(() => {
    jest.useFakeTimers();
    window.SpeechRecognition = class {};
    requests = [];
    mic = null;
    ready = true;
    progress = jest.fn();
    window.Worker = class {
      postMessage(data) {
        if (data.base) return ready && this.onmessage({ data: { progress: 50, ready: true } });
        requests.push(data.samples);
        this.onmessage({ data: reply });
      }
      terminate() {}
    };
    global.AudioWorkletNode = class {
      constructor() { mic = this; this.port = { close: jest.fn() }; }
      disconnect() {}
    };
  });
  afterEach(() => {
    jest.useRealTimers();
    delete window.SpeechRecognition;
    window.Worker = original.Worker;
    global.AudioWorkletNode = original.node;
  });
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const check = async speech => {
    const result = speech.heardName();
    await flush();
    jest.advanceTimersByTime(400);
    return result;
  };

  test("only the recent sound decides, and loading it shows no setup bar", async () => {
    const speech = createSpeech(ctx, new AbortController().signal, progress);
    speech.watch({});
    speech.warm();
    await flush();
    mic.port.onmessage({ data: new Float32Array(640).fill(0.1) });
    reply = { text: "Kỳ lạ." };
    await expect(check(speech)).resolves.toBe(false);
    reply = { text: "Hay timi." };
    await expect(check(speech)).resolves.toBe(true);
    // Quiet sound is raised, the latest block sits at the end.
    expect(requests[0][requests[0].length - 1]).toBeCloseTo(0.6);
    expect(requests[0][0]).toBe(0);
    expect(progress).not.toHaveBeenCalled();
  });

  test("the call goes through while the engine is not ready or has failed", async () => {
    ready = false;
    const speech = createSpeech(ctx, new AbortController().signal, progress);
    speech.watch({});
    await expect(check(speech)).resolves.toBe(true);
    ready = true;
    const other = createSpeech(ctx, new AbortController().signal, progress);
    other.watch({});
    other.warm();
    await flush();
    reply = { error: "broken" };
    await expect(check(other)).resolves.toBe(true);
  });

  test("a call during another check keeps its own sound and waits for the worker", async () => {
    const pending = [];
    window.Worker = class {
      postMessage(data) {
        if (data.base) return this.onmessage({ data: { ready: true } });
        pending.push({ samples: data.samples, answer: text => this.onmessage({ data: { text } }) });
      }
      terminate() {}
    };
    const speech = createSpeech(ctx, new AbortController().signal, progress);
    speech.watch({});
    speech.warm();
    await flush();
    const say = level => mic.port.onmessage({ data: new Float32Array(640).fill(level) });
    say(0.6);
    const film = check(speech);
    await flush();
    await flush();
    say(-0.6);
    const call = check(speech);
    await flush();
    await flush();
    // The film moves on while the first check is still running.
    for (let i = 0; i < 100; i++) say(0.3);
    expect(pending).toHaveLength(1);
    pending[0].answer("Kỳ lạ.");
    await expect(film).resolves.toBe(false);
    await flush();
    expect(pending[1].samples[pending[1].samples.length - 1]).toBeCloseTo(-0.6);
    pending[1].answer("Hay timi.");
    await expect(call).resolves.toBe(true);
  });

  test("unwatching closes the tap", async () => {
    const speech = createSpeech(ctx, new AbortController().signal, progress);
    speech.warm();
    await flush();
    speech.watch({});
    speech.unwatch();
    expect(mic.port.close).toHaveBeenCalled();
  });
});
