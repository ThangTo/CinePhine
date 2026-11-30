import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ChristmasAdvent, { ADVENT_TIERS, vnCalendar } from "./ChristmasAdvent";
import cursorEffectService from "services/cursorEffect.service";
import movieService from "services/movie.service";

const mockState = { user: null };
const mockUpdateUser = jest.fn();
const mockOpenAuthModal = jest.fn();
jest.mock("hooks/useAuth", () => ({
  __esModule: true,
  default: () => ({ user: mockState.user, openAuthModal: mockOpenAuthModal, updateUser: mockUpdateUser }),
}));
jest.mock("services/movie.service", () => ({ __esModule: true, default: { getByGenre: jest.fn() } }));
jest.mock("services/cursorEffect.service", () => ({
  __esModule: true,
  default: {
    getChristmasAdvent: jest.fn(),
    openChristmasAdvent: jest.fn(),
    equip: jest.fn(),
  },
}));
jest.mock("effects/christmas", () => ({ __esModule: true, ChristmasEffectFactory: jest.fn(() => () => {}) }), { virtual: true });
jest.mock("react-router-dom", () => ({ useNavigate: () => jest.fn() }), { virtual: true });

const DEC_12 = Date.parse("2026-12-12T05:00:00Z");

beforeAll(() => {
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} });
  HTMLCanvasElement.prototype.getContext = () => null;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockState.user = null;
  jest.spyOn(Date, "now").mockReturnValue(DEC_12);
  cursorEffectService.equip.mockResolvedValue({ cursorEffectId: "christmas" });
  movieService.getByGenre.mockResolvedValue({ data: [{ id: "m1", title: "Ở Nhà Một Mình" }] });
});

afterEach(() => jest.restoreAllMocks());

const advent = (extra = {}) => ({
  success: true, year: 2026, season: "open", day: 12, doorCount: 25, effectDoors: 7,
  doors: [1, 2, 3, 4, 5].map((day) => ({ day, tier: "do", coins: 10, pick: day })),
  openedCount: 5, effectUnlocked: false, ...extra,
});

test("vnCalendar follows Vietnam time at the season boundaries", () => {
  expect(vnCalendar(Date.parse("2026-11-30T16:59:59Z"))).toEqual({ year: 2026, season: "before", day: null });
  expect(vnCalendar(Date.parse("2026-11-30T17:00:00Z"))).toEqual({ year: 2026, season: "open", day: 1 });
  expect(vnCalendar(Date.parse("2026-12-25T16:59:59Z"))).toEqual({ year: 2026, season: "open", day: 25 });
  expect(vnCalendar(Date.parse("2026-12-25T17:00:00Z"))).toEqual({ year: 2026, season: "after", day: 26 });
  expect(vnCalendar(Date.parse("2026-12-31T16:59:59Z"))).toEqual({ year: 2026, season: "after", day: 31 });
  expect(vnCalendar(Date.parse("2027-01-05T00:00:00Z"))).toEqual({ year: 2027, season: "before", day: null });
});

test("tiers add up to 100% and match the contract", () => {
  expect(Object.values(ADVENT_TIERS).reduce((sum, tier) => sum + tier.chance, 0)).toBe(100);
  expect(ADVENT_TIERS.vang.coins).toBe(50);
});

test("guest sees the launcher and 25 doors; today's door asks to log in", () => {
  render(<ChristmasAdvent />);
  const launcher = screen.getByRole("button", { name: "Lịch Mùa Vọng" });
  fireEvent.click(launcher);
  const dialog = screen.getByRole("dialog");
  expect(dialog.querySelectorAll(".advent-door")).toHaveLength(25);
  fireEvent.click(screen.getByRole("button", { name: /Ô số 12, hôm nay/ }));
  expect(screen.getByText("Đăng nhập để mở quà")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
  expect(mockOpenAuthModal).toHaveBeenCalledWith("login");
  expect(cursorEffectService.openChristmasAdvent).not.toHaveBeenCalled();
});

test("member opens today's door: +20 xu, coin update, door states", async () => {
  const member = { _id: "u1", coin: 100 };
  mockState.user = member;
  cursorEffectService.getChristmasAdvent.mockResolvedValue(advent());
  cursorEffectService.openChristmasAdvent.mockResolvedValue({
    ...advent({ doors: [...advent().doors, { day: 12, tier: "bac", coins: 20, pick: 2 }], openedCount: 6 }),
    door: { day: 12, tier: "bac", coins: 20, pick: 2 },
    alreadyOpened: false, coinBalance: 120, newlyUnlocked: false,
  });
  render(<ChristmasAdvent />);
  fireEvent.click(screen.getByRole("button", { name: "Lịch Mùa Vọng" }));

  expect(await screen.findByRole("button", { name: /Ô số 5, đã mở/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: /Ô số 8, đã qua/ }).disabled).toBe(true);
  expect(screen.getByRole("button", { name: /Ô số 20, chưa đến ngày/ }).disabled).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: /Ô số 12, hôm nay/ }));
  expect(await screen.findByText("+20 xu", { selector: ".advent-reward-tier b" }, { timeout: 2000 })).toBeTruthy();
  expect(cursorEffectService.openChristmasAdvent).toHaveBeenCalledTimes(1);
  expect(mockUpdateUser).toHaveBeenCalledWith({ ...member, coin: 120 });
  expect(await screen.findByText("Ở Nhà Một Mình")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Ô số 12, đã mở/ })).toBeTruthy();
});

test("an unlocked cursor effect can be equipped right away", async () => {
  const member = { _id: "u1", coin: 0 };
  mockState.user = member;
  cursorEffectService.getChristmasAdvent.mockResolvedValue(advent({ openedCount: 6 }));
  cursorEffectService.openChristmasAdvent.mockResolvedValue({
    ...advent({ effectUnlocked: true }),
    door: { day: 12, tier: "do", coins: 10, pick: 0 },
    alreadyOpened: false, coinBalance: 10, newlyUnlocked: true,
  });
  render(<ChristmasAdvent />);
  fireEvent.click(screen.getByRole("button", { name: "Lịch Mùa Vọng" }));
  fireEvent.click(await screen.findByRole("button", { name: /Ô số 12, hôm nay/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Trang bị ngay" }, { timeout: 2000 }));
  expect(cursorEffectService.equip).toHaveBeenCalledWith("christmas");
  await waitFor(() => expect(mockUpdateUser).toHaveBeenCalledWith({ ...member, cursorEffectId: "christmas" }));
});

test("a failed open shows a friendly retry", async () => {
  mockState.user = { _id: "u1", coin: 0 };
  cursorEffectService.getChristmasAdvent.mockResolvedValue(advent());
  cursorEffectService.openChristmasAdvent.mockRejectedValue(new Error("boom"));
  jest.spyOn(console, "warn").mockImplementation(() => {});
  render(<ChristmasAdvent />);
  fireEvent.click(screen.getByRole("button", { name: "Lịch Mùa Vọng" }));
  fireEvent.click(await screen.findByRole("button", { name: /Ô số 12, hôm nay/ }));
  expect(await screen.findByText(/nắp hộp quà bị kẹt/, {}, { timeout: 2000 })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
});
