import { tetLeaf } from "utils/lunarNewYear";

/** A tear-off calendar leaf under the home banner's buttons, counting down to Tết. */
export default function TetCalendarLeaf() {
  const leaf = tetLeaf(Date.now());
  if (!leaf) return null;
  const { name, daysLeft, day } = leaf;
  return (
    <p className="tet-leaf">
      <span className="tet-leaf-page">
        <small>{daysLeft ? "Còn" : day > 10 ? "Giêng" : "Mùng"}</small>
        <b>{daysLeft || day}</b>
      </span>
      <span>
        {daysLeft ? "ngày nữa là Tết" : "Chúc mừng năm mới"}
        <strong>{name}</strong>
      </span>
    </p>
  );
}
