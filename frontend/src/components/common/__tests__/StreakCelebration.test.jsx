import { act, fireEvent, render, screen } from "@testing-library/react";

const mockNavigate = jest.fn();
const mockRefetch = jest.fn();
let mockPath = "/";
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate, useLocation: () => ({ pathname: mockPath }) }), { virtual: true });
jest.mock("hooks/useAuth", () => () => ({ user: { _id: "u1" }, getCurrentUser: mockRefetch }));

const StreakCelebration = require("../StreakCelebration").default;

const rewards = [{ days: 7, coins: 50, claimed: true }, { days: 30, coins: 200, claimed: false }];
const report = (earnedToday) => act(() => {
  window.dispatchEvent(new CustomEvent("watch-streak-updated", { detail: { earnedToday, rewards } }));
});
const wait = (ms) => { for (let i = 0; i < ms / 500; i += 1) act(() => { jest.advanceTimersByTime(500); }); };
const dialog = () => screen.queryByRole("dialog", { hidden: true });

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  mockPath = "/";
  mockNavigate.mockClear();
  mockRefetch.mockReset().mockResolvedValue({});
  HTMLDialogElement.prototype.showModal = jest.fn();
});
afterEach(() => { document.querySelectorAll("video").forEach((video) => video.remove()); jest.useRealTimers(); });

it("celebrates the badge and its coins once", () => {
  const { unmount } = render(<StreakCelebration />);
  report(null);
  wait(3000);
  expect(dialog()).toBeNull();

  report(7);
  wait(3000);
  expect(dialog().textContent).toContain("7 ngày liên tiếp");
  expect(dialog().textContent).toContain("+50 coin");
  expect(dialog().textContent).toContain("30 ngày để nhận 200 coin");
  expect(mockRefetch).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Tuyệt quá!"));
  expect(dialog()).toBeNull();

  unmount();
  render(<StreakCelebration />);
  report(7);
  wait(3000);
  expect(dialog()).toBeNull();
});

it("never covers a film that is playing", () => {
  mockPath = "/watch/1";
  const video = document.body.appendChild(document.createElement("video"));
  let paused = false;
  Object.defineProperty(video, "paused", { get: () => paused });
  render(<StreakCelebration />);
  report(7);
  wait(5000);
  expect(dialog()).toBeNull();

  paused = true;
  wait(3000);
  expect(dialog()).not.toBeNull();
});

it("leads to the badge shelf", () => {
  render(<StreakCelebration />);
  report(7);
  wait(3000);
  fireEvent.click(screen.getByText("Xem huy hiệu"));
  expect(mockNavigate).toHaveBeenCalledWith("/account?tabs=streak");
  expect(dialog()).toBeNull();
});
