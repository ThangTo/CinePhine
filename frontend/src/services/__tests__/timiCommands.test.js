import { quickCommand, runCommand } from "../timiCommands";
import http from "../../lib/axios";
jest.mock("../../lib/axios", () => ({ post: jest.fn() }));

test("basic controls do not need a command API call", async () => {
  expect(quickCommand("Tua lùi 2 phút 30 giây").payload.seconds).toBe(-150);
  expect(quickCommand("Đừng dừng phim")).toBeNull();
  expect(quickCommand("Mở phim Trục Ngọc")).toBeNull();
  expect(quickCommand("Chuyển sang tập 10").payload.episode_number).toBe(10);
  const navigate = jest.fn();
  await runCommand("Về trang chủ", [], navigate, new AbortController().signal);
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
