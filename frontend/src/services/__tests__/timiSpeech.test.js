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
