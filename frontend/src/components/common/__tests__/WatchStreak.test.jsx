import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("hooks/useAuth", () => jest.fn(), { virtual: true });
jest.mock("services/user.service", () => ({
  __esModule: true,
  default: {
    getStreak: jest.fn(),
    getStreakCalendar: jest.fn(),
  },
}), { virtual: true });
jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}), { virtual: true });

const useAuth = require("hooks/useAuth");
const userService = require("services/user.service").default;
const WatchStreak = require("../WatchStreak").default;

describe("WatchStreak", () => {
  beforeEach(() => {
    useAuth.mockReturnValue({ isAuthenticated: true });
    userService.getStreak.mockResolvedValue({
      currentStreak: 3,
      longestStreak: 5,
      isActiveToday: true,
      todayProgress: 10,
      lastQualifiedWatchDate: new Date().toISOString(),
      rewards: [{ days: 7, coins: 50, claimed: false }],
    });
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.clearAllMocks();
    delete global.fetch;
  });

  it("loads streak data through the shared auth-aware user service", async () => {
    render(<WatchStreak compact />);

    await waitFor(() => {
      expect(userService.getStreak).toHaveBeenCalledTimes(1);
    });

    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("the header card marks the streak days of this week", async () => {
    const { container } = render(<WatchStreak compact />);
    fireEvent.click(await screen.findByRole("button", { name: "Chuỗi 3 ngày" }));
    const currentWeekDay = (new Date().getDay() + 6) % 7;
    expect(container.querySelectorAll('[data-streak-qualified="true"]')).toHaveLength(Math.min(3, currentWeekDay + 1));
  });

  describe("account page calendar", () => {
    const months = {
      "2027-01": { month: "2027-01", today: "2027-01-02", firstMonth: "2026-12", days: [{ date: "2027-01-01", minutes: 25, qualified: true }] },
      "2026-12": {
        month: "2026-12", today: "2027-01-02", firstMonth: "2026-12",
        days: [{ date: "2026-12-30", minutes: 65, qualified: true }, { date: "2026-12-31", minutes: 4, qualified: false }],
      },
    };
    beforeEach(() => {
      userService.getStreakCalendar.mockImplementation(async (month) => months[month || "2027-01"]);
    });

    it("shows a whole month and walks back to the first one with history", async () => {
      const { container } = render(<WatchStreak />);
      expect(await screen.findByText("Tháng 1, 2027", { selector: "[role=combobox] span" })).toBeTruthy();
      expect(container.querySelectorAll("[data-streak-qualified]")).toHaveLength(31);
      expect(container.querySelectorAll('[data-streak-qualified="true"]')).toHaveLength(1);
      expect(screen.getByRole("button", { name: "Tháng sau" }).disabled).toBe(true);

      fireEvent.click(screen.getByRole("button", { name: "Tháng trước" }));
      expect(await screen.findByText("Tháng 12, 2026", { selector: "[role=combobox] span" })).toBeTruthy();
      await screen.findByLabelText("30/12: đã xem 65 phút");
      expect(screen.getByLabelText("31/12: mới xem 4 phút")).toBeTruthy();
      expect(screen.getByText(/1 ngày đạt/)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Tháng trước" }).disabled).toBe(true);

      fireEvent.click(screen.getByRole("combobox", { name: "Chọn tháng" }));
      fireEvent.click(screen.getByRole("option", { name: "Tháng 1, 2027" }));
      expect(await screen.findByText("Tháng 1, 2027", { selector: "[role=combobox] span" })).toBeTruthy();
    });

    it("says so when the history cannot be loaded, and can try again", async () => {
      userService.getStreakCalendar.mockRejectedValueOnce(new Error("offline"));
      render(<WatchStreak />);
      fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
      expect(await screen.findByText("Tháng 1, 2027", { selector: "[role=combobox] span" })).toBeTruthy();
    });
  });

  it("opens from a button that says the streak, and reports today only once", async () => {
    render(<WatchStreak compact />);
    fireEvent.click(await screen.findByRole("button", { name: "Chuỗi 3 ngày" }));

    const card = screen.getByRole("dialog", { name: "Chuỗi xem phim" });
    expect(card.textContent.match(/hôm nay/gi)).toHaveLength(1);
    expect(card.textContent).toContain("Còn 4 ngày");
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says how many minutes are left while today is unfinished", async () => {
    userService.getStreak.mockResolvedValue({ currentStreak: 3, longestStreak: 5, isActiveToday: false, todayProgress: 4 });
    render(<WatchStreak compact />);
    fireEvent.click(await screen.findByRole("button", { name: "Chuỗi 3 ngày" }));
    expect(screen.getByText(/Xem thêm 6 phút/)).toBeTruthy();
  });

  const rewards = [[7, 50], [30, 200], [100, 500], [365, 2000]].map(([days, coins]) => ({ days, coins, claimed: days === 7 }));

  it("names the coins of the next milestone, unless they were already paid", async () => {
    userService.getStreak.mockResolvedValue({ currentStreak: 12, longestStreak: 12, isActiveToday: true, rewards });
    const { unmount } = render(<WatchStreak compact />);
    fireEvent.click(await screen.findByRole("button", { name: "Chuỗi 12 ngày" }));
    expect(screen.getByText("Còn 18 ngày để nhận 200 coin")).toBeTruthy();
    unmount();

    userService.getStreak.mockResolvedValue({ currentStreak: 2, longestStreak: 12, isActiveToday: true, rewards });
    render(<WatchStreak compact />);
    fireEvent.click(await screen.findByRole("button", { name: "Chuỗi 2 ngày" }));
    expect(screen.getByText("Còn 5 ngày tới mốc 7")).toBeTruthy();
  });

  it("the account page shows every badge and which ones are earned", async () => {
    userService.getStreakCalendar.mockResolvedValue({ month: "2027-01", today: "2027-01-02", firstMonth: "2027-01", days: [] });
    userService.getStreak.mockResolvedValue({ currentStreak: 2, longestStreak: 12, isActiveToday: true, rewards });
    render(<WatchStreak />);
    const shelf = await screen.findByRole("list", { name: "Huy hiệu chuỗi xem" });
    await waitFor(() => expect(shelf.querySelectorAll('[data-earned="true"]')).toHaveLength(1));
    expect(shelf.children).toHaveLength(4);
    expect(shelf.textContent).toContain("Đã nhận");
    expect(shelf.textContent).toContain("2.000 coin");
  });
});
