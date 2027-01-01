import { act, fireEvent, render, screen } from "@testing-library/react";
import LuckyRain from "../LuckyRain";
import cursorEffectService from "services/cursorEffect.service";

const mockUpdateUser = jest.fn();
let mockUser = { _id: "u1", coin: 5 };
jest.mock("hooks/useAuth", () => ({ __esModule: true, default: () => ({ user: mockUser, updateUser: mockUpdateUser }) }));
jest.mock("services/cursorEffect.service", () => ({
  __esModule: true,
  default: { pingLuckyRain: jest.fn(), startLuckyRain: jest.fn(), claimLuckyRain: jest.fn() },
}));

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
const tick = async (ms) => {
  await flush();
  for (let left = ms; left > 0; left -= 1000) {
    act(() => { jest.advanceTimersByTime(1000); });
    await flush();
  }
};
const setVisible = (state) => Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
const bags = ["do", "chuc", "vang"];

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockUser = { _id: "u1", coin: 5 };
  setVisible("visible");
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: true });
  cursorEffectService.startLuckyRain.mockResolvedValue({ bags });
  cursorEffectService.claimLuckyRain.mockResolvedValue({ coins: 6, caught: 2, gift: null, coinBalance: 11 });
});
afterEach(() => jest.useRealTimers());

test("counts only while the page is visible, and offers the rain when ready", async () => {
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: false });
  render(<LuckyRain />);
  await tick(0);
  expect(cursorEffectService.pingLuckyRain).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button")).toBeNull();
  setVisible("hidden");
  await tick(120000);
  expect(cursorEffectService.pingLuckyRain).toHaveBeenCalledTimes(1);
  setVisible("visible");
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: true });
  await tick(60000);
  expect(screen.getByRole("button", { name: /Lộc tới rồi/ })).toBeTruthy();
});

test("guests are never counted", async () => {
  mockUser = null;
  render(<LuckyRain />);
  await tick(60000);
  expect(cursorEffectService.pingLuckyRain).not.toHaveBeenCalled();
});

test("stops counting once today's rain is claimed", async () => {
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: false, claimed: true });
  render(<LuckyRain />);
  await tick(180000);
  expect(cursorEffectService.pingLuckyRain).toHaveBeenCalledTimes(1);
});

test("pauses the film, counts down, rains for 10s, pays what was caught, then resumes", async () => {
  const video = document.body.appendChild(document.createElement("video"));
  Object.defineProperty(video, "paused", { value: false });
  video.pause = jest.fn();
  video.play = jest.fn(() => Promise.resolve());
  render(<LuckyRain />);
  await tick(0);
  fireEvent.click(screen.getByRole("button", { name: /Lộc tới rồi/ }));
  await tick(0);
  expect(video.pause).toHaveBeenCalled();
  expect(screen.getByText("3")).toBeTruthy();
  await tick(3000);
  const falling = screen.getAllByRole("button", { name: /Bao lì xì/ });
  expect(falling).toHaveLength(3);
  fireEvent.pointerDown(falling[0]);
  fireEvent.click(falling[0]); // the same tap also fires click
  fireEvent.pointerDown(falling[2]);
  await tick(10000);
  expect(cursorEffectService.claimLuckyRain).toHaveBeenCalledWith([0, 2]);
  expect(screen.getByText("+6 xu")).toBeTruthy();
  expect(mockUpdateUser).toHaveBeenCalledWith({ _id: "u1", coin: 11 });
  fireEvent.click(screen.getByRole("button", { name: "Nhận lộc" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(video.play).toHaveBeenCalled();
  video.remove();
});

test("a failed claim can be retried with the same bags", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  cursorEffectService.claimLuckyRain.mockRejectedValueOnce(new Error("offline"));
  render(<LuckyRain />);
  await tick(0);
  fireEvent.click(screen.getByRole("button", { name: /Lộc tới rồi/ }));
  await tick(0);
  await tick(3000);
  fireEvent.pointerDown(screen.getAllByRole("button", { name: /Bao lì xì/ })[1]);
  await tick(10000);
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  await tick(0);
  expect(cursorEffectService.claimLuckyRain.mock.calls).toEqual([[[1]], [[1]]]);
  expect(screen.getByText("+6 xu")).toBeTruthy();
});
