import { inTurn, speak } from "../timiAudio";
import http from "../../lib/axios";
jest.mock("../../lib/axios", () => ({ post: jest.fn(), defaults: { baseURL: "https://api/v1" } }));

describe("reading the reply out loud", () => {
  const signal = new AbortController().signal;
  let player;
  beforeEach(() => {
    http.post.mockReset().mockResolvedValue({ data: { audioUrl: "https://voice/clip.mp3" } });
    window.speechSynthesis = { getVoices: () => [{ lang: "vi-VN" }], cancel: jest.fn(), speak: jest.fn() };
    player = { pause() {}, play: jest.fn(async () => { setTimeout(() => player.onended?.()); }) };
  });
  afterEach(() => {
    expect(window.speechSynthesis.speak).not.toHaveBeenCalled();
    delete window.speechSynthesis;
    delete window.GestureEvent;
  });

  test("every reply uses Timi's own voice, even where the browser has a Vietnamese one", async () => {
    await speak("Em gợi ý Mai. Bạn chọn phim thứ mấy?", player, signal);
    expect(http.post).not.toHaveBeenCalled();
    expect(player.src).toBe("https://api/v1/ai/tts?text=" + encodeURIComponent("Em gợi ý Mai. Bạn chọn phim thứ mấy?"));
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  test("Safari, which cannot play a clip still being made, waits for the stored one", async () => {
    window.GestureEvent = function GestureEvent() {};
    await speak("Em gợi ý Mai. Bạn chọn phim thứ mấy?", player, signal);
    expect(http.post.mock.calls[0][1]).toEqual({ text: "Em gợi ý Mai. Bạn chọn phim thứ mấy?" });
    expect(player.src).toBe("https://voice/clip.mp3");
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  test("a clip loaded ahead is played as it is, not loaded again", async () => {
    const set = jest.fn();
    const ready = { play: jest.fn(async () => { setTimeout(() => ready.onended()); }), pause: jest.fn() };
    const src = `${http.defaults.baseURL}/ai/tts?text=${encodeURIComponent("Phần sau.")}`;
    Object.defineProperty(ready, "src", { get: () => src, set });
    await speak("Phần sau.", ready, signal);
    expect(set).not.toHaveBeenCalled();
    expect(ready.play).toHaveBeenCalledTimes(1);
  });

  test("sentences are spoken one after another, the next one already loading", async () => {
    const order = [];
    const ahead = { play: jest.fn(async () => { order.push("second"); setTimeout(() => ahead.onended()); }), pause: jest.fn() };
    const RealAudio = window.Audio;
    window.Audio = jest.fn(src => Object.assign(ahead, { src }));
    let end;
    player.play = jest.fn(async () => { order.push("first"); end = () => player.onended(); });
    try {
      const say = inTurn(player, signal);
      say("Đợi em xíu.");
      const all = say("Đó là Mai.");
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(order).toEqual(["first"]);
      expect(window.Audio).toHaveBeenCalledTimes(1);
      end();
      await all;
      expect(order).toEqual(["first", "second"]);
      await say("");
    } finally { window.Audio = RealAudio; }
  });

  test("without a clip it moves on at once, the words are on the screen", async () => {
    window.GestureEvent = function GestureEvent() {};
    http.post.mockRejectedValue(Error("down"));
    await speak("Bạn chọn phim thứ mấy?", player, signal);
    expect(player.play).not.toHaveBeenCalled();
  });

  test("a clip that cannot play does not hold up the conversation", async () => {
    player.play = jest.fn(async () => { throw Error("blocked"); });
    await speak("Bạn chọn phim thứ mấy?", player, signal);
    player.play = jest.fn(async () => { setTimeout(() => player.onerror?.()); });
    await speak("Bạn chọn phim thứ mấy?", player, signal);
  });
});
