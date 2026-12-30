import { quickCommand, runCommand, splitCommands, selectIndex } from "../timiCommands";
import http from "../../lib/axios";
jest.mock("../../lib/axios", () => ({ post: jest.fn() }));

test("basic controls do not need a command API call", async () => {
  expect(quickCommand("Tua lùi 2 phút 30 giây").payload.seconds).toBe(-150);
  expect(quickCommand("Đừng dừng phim")).toBeNull();
  expect(quickCommand("Mở phim Trục Ngọc")).toBeNull();
  expect(quickCommand("Chuyển sang tập 10").payload.episode_number).toBe(10);
  const navigate = jest.fn();
  await runCommand("Về trang chủ", { history: [] }, navigate, new AbortController().signal);
  expect(navigate).toHaveBeenCalledWith("/");
  expect(http.post).not.toHaveBeenCalled();
});

test("Vietnamese numbers, filler words and negation", async () => {
  expect(quickCommand("Tua cho anh một phút ba mươi giây nhé.").payload.seconds).toBe(90);
  expect(quickCommand("Chuyển tập hai mươi mốt.").payload.episode_number).toBe(21);
  expect(quickCommand("Đừng tắt tiếng")).toBeNull();
  const session = {pending:{choices:[{}],path:window.location.href,until:Date.now()+10000}};
  expect(await runCommand("đừng",session,jest.fn(),new AbortController().signal)).toMatch(/hủy/);
  expect(session.pending).toBeNull();
});

test("preserve movie names and comments when sequencing instructions", () => {
  const parts = splitCommands("Mở tập 10 Trục Ngọc, chuyển sang lồng tiếng, tua qua 2 phút đầu rồi mở toàn màn hình");
  expect(parts).toHaveLength(4);
  expect(quickCommand(parts[1]).payload.audio_type).toBe("long-tieng");
  expect(quickCommand(parts[2]).payload.time).toBe(120);
  expect(quickCommand(parts[3]).action).toBe("VOICE_CMD_FULLSCREEN");
  expect(splitCommands("Mở phim Anh và Em")).toHaveLength(1);
  expect(splitCommands("Bình luận Hai người dừng lại rồi mở cửa")).toHaveLength(1);
  expect(selectIndex("mo phim thu hai di")).toBe(1);
});

test("run controls in sequence and stop after a failed action", async () => {
  const sequence = [];
  const describe = e => Object.assign(e.detail, {
    video: { readyState: 4, paused: true, pause: () => sequence.push("pause") },
    context: { movie_id:"a",current_episode:1 }, adjust: { MUTE: () => sequence.push("mute") },
    toggleFullscreen: async () => false,
  });
  window.addEventListener("TIMI_PLAYER",describe);
  try {
    const signal = new AbortController().signal;
    await expect(runCommand("Dừng phim rồi mở toàn màn hình và tắt tiếng", {}, jest.fn(), signal)).rejects.toThrow(/toàn màn hình/);
    expect(sequence).toEqual(["pause"]);
    await runCommand("Dừng phim rồi tắt tiếng", {}, jest.fn(), signal);
    expect(sequence).toEqual(["pause","pause","mute"]);
  } finally { window.removeEventListener("TIMI_PLAYER",describe); }
});
