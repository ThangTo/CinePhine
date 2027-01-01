import { speak } from "../timiAudio";
import http from "../../lib/axios";
jest.mock("../../lib/axios", () => ({ post: jest.fn() }));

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
  });

  test("every reply uses Timi's own voice, even where the browser has a Vietnamese one", async () => {
    await speak("Em gợi ý Mai. Bạn chọn phim thứ mấy?", player, signal);
    expect(http.post.mock.calls[0][1]).toEqual({ text: "Em gợi ý Mai. Bạn chọn phim thứ mấy?" });
    expect(player.src).toBe("https://voice/clip.mp3");
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  test("without a clip it moves on at once, the words are on the screen", async () => {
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
