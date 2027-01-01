import { useContext } from "react";
import ThemeContext from "contexts/ThemeContext";

const TET_TITLES = { 1: "Trạng Nguyên", 2: "Bảng Nhãn", 3: "Thám Hoa" };

/** Name of a top-three rank, in the words of the current season. */
export default function RankTitle({ tier, full = false }) {
  const isTet = useContext(ThemeContext)?.currentTheme === "tet";
  return isTet ? TET_TITLES[tier.rank] : full ? tier.title : tier.shortTitle;
}
