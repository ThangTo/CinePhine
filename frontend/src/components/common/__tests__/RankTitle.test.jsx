import { render } from "@testing-library/react";
import ThemeContext from "contexts/ThemeContext";
import { getTopRankTier } from "utils/userPrestige";
import RankTitle from "../RankTitle";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));

const show = (currentTheme, props) => render(
  <ThemeContext.Provider value={{ currentTheme }}><RankTitle {...props} /></ThemeContext.Provider>
).container.textContent;

test("rank titles follow the Tết exam ranks, and only for Tết", () => {
  expect([1, 2, 3].map((rank) => show("tet", { tier: getTopRankTier(rank) }))).toEqual(["Trạng Nguyên", "Bảng Nhãn", "Thám Hoa"]);
  expect(show("default", { tier: getTopRankTier(1) })).toBe("Quán quân");
  expect(show("default", { tier: getTopRankTier(1), full: true })).toBe("Quán quân rạp");
});
