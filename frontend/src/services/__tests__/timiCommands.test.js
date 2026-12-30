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
