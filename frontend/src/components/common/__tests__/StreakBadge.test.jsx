import { render } from "@testing-library/react";
import ThemeContext from "contexts/ThemeContext";
import StreakBadge from "../StreakBadge";

const show = (days, currentTheme) =>
  render(<ThemeContext.Provider value={{ currentTheme }}><StreakBadge days={days} /></ThemeContext.Provider>).container;

describe("StreakBadge", () => {
  it("shows the highest milestone the best streak has reached", () => {
    expect(show(6, "default").textContent).toBe("");
    expect(show(7, "default").textContent).toBe("Bén LửaKỷ lục 7 ngày");
    expect(show(99, "default").textContent).toContain("Giữ Lửa");
    expect(show(400, "default").textContent).toContain("Lửa Huyền Thoại");
  });

  it("takes the words of the season", () => {
    expect(show(24, "tet").textContent).toContain("Nụ Mai");
    expect(show(24, "christmas").textContent).toContain("Hạt Tuyết");
    expect(show(24, "halloween").textContent).toContain("Mầm Bí");
  });

  it("tells other viewers how to earn it", () => {
    expect(show(46, "default").firstChild.title).toBe("Xem phim 30 ngày liên tiếp để có huy hiệu này");
  });
});
