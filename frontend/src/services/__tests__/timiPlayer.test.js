import { chooseEpisode, control } from "../timiPlayer";
import { quickCommand, splitCommands } from "../timiCommands";
jest.mock("../../lib/axios", () => ({ post: jest.fn() }));

test("episode checks use actual variants, never the default fallback episode", () => {
  const player = { change: jest.fn(), context: { current_episode: 1, audio_type: "vietsub" },
    episodes: [{ episode: 1, audioType: "vietsub" }, { episode: 2, audioType: "long-tieng" }] };
  expect(chooseEpisode(player,"NEXT_EPISODE",{})).toEqual({ target:2,voice:"long-tieng" });
  expect(() => chooseEpisode(player,"CHANGE_AUDIO",{audio_type:"long-tieng"})).toThrow();
  expect(() => chooseEpisode(player,"CHANGE_EPISODE",{episode_number:100})).toThrow();
});

describe("leaving fullscreen by voice", () => {
  const run = async (isFullscreen, video = {}, toggled = true) => {
    const toggleFullscreen = jest.fn(async () => toggled);
    const describePlayer = e => Object.assign(e.detail, {
      video, toggleFullscreen, adjust: {}, context: { movie_id: "a", current_episode: 1, is_fullscreen: isFullscreen } });
    window.addEventListener("TIMI_PLAYER", describePlayer);
    try {
      return { reply: await control("EXIT_FULLSCREEN", {}, new AbortController().signal), toggleFullscreen };
    } finally { window.removeEventListener("TIMI_PLAYER", describePlayer); }
  };

  test("recognizes the command alone and inside a sequence", () => {
    for (const text of ["Tắt toàn màn hình", "Thoát toàn màn hình nhé", "Thoát khỏi chế độ toàn màn hình"])
      expect([text, quickCommand(text)?.action]).toEqual([text, "VOICE_CMD_EXIT_FULLSCREEN"]);
    expect(quickCommand("Mở toàn màn hình").action).toBe("VOICE_CMD_FULLSCREEN");
    expect(splitCommands("Dừng phim rồi thoát toàn màn hình")).toHaveLength(2);
  });

  test("exits only when the player is fullscreen", async () => {
    expect((await run(true)).toggleFullscreen).toHaveBeenCalledTimes(1);
    expect((await run(false)).toggleFullscreen).not.toHaveBeenCalled();
    await expect(run(true, {}, false)).rejects.toThrow(/thoát/);
  });

  // Browsers only allow real fullscreen right after a click or a key press, and speech is neither.
  test("fills the window when the browser refuses fullscreen, and leaves it again", async () => {
    const fillWindow = jest.fn();
    const toggleFullscreen = jest.fn(async () => false);
    const context = { movie_id: "a", current_episode: 1 };
    const describePlayer = e => Object.assign(e.detail, { video: {}, adjust: {}, toggleFullscreen, fillWindow, context });
    window.addEventListener("TIMI_PLAYER", describePlayer);
    try {
      const { signal } = new AbortController();
      expect(await control("FULLSCREEN", {}, signal)).toMatch(/kín cửa sổ/);
      expect(fillWindow).toHaveBeenLastCalledWith(true);
      Object.assign(context, { is_fullscreen: true, is_filled: true });
      toggleFullscreen.mockClear();
      await control("EXIT_FULLSCREEN", {}, signal);
      expect(fillWindow).toHaveBeenLastCalledWith(false);
      expect(toggleFullscreen).not.toHaveBeenCalled();
    } finally { window.removeEventListener("TIMI_PLAYER", describePlayer); }
  });

  test("uses the native exit for the iOS video player", async () => {
    const video = { webkitDisplayingFullscreen: true, webkitExitFullscreen: jest.fn() };
    const { toggleFullscreen } = await run(true, video);
    expect(video.webkitExitFullscreen).toHaveBeenCalledTimes(1);
    expect(toggleFullscreen).not.toHaveBeenCalled();
  });
});

test("a film counts as audible only while it plays with sound", () => {
  const { isFilmAudible } = require("../timiPlayer");
  const context = { is_video_playing: true, is_muted: false, volume: 1 };
  let state = null;
  const answer = e => { if (state) e.detail.context = state; };
  window.addEventListener("TIMI_PLAYER", answer);
  try {
    expect(isFilmAudible()).toBe(false);
    state = context;
    expect(isFilmAudible()).toBe(true);
    for (const change of [{ is_video_playing: false }, { is_muted: true }, { volume: 0 }]) {
      state = { ...context, ...change };
      expect(isFilmAudible()).toBe(false);
    }
  } finally { window.removeEventListener("TIMI_PLAYER", answer); }
});
