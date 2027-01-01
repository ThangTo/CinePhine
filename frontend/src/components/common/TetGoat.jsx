import React from "react";

const WOOL = [[30, 30], [38, 22], [50, 19], [62, 22], [70, 30]];

/** Tết 2027 mascot: a little goat in a turban and red áo dài. Hovering its button makes it offer a lucky envelope. */
export default function TetGoat() {
  return (
    <svg className="tet-goat" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <path d="M27 98Q25 70 42 65H58Q75 70 73 98Z" fill="#c81e2c" />
      <path d="M50 67Q53 80 62 98" stroke="#f5c24b" strokeWidth="1.8" />
      <path d="M40 66Q50 73 60 66L59 71Q50 77 41 71Z" fill="#f5c24b" />
      <g stroke="#b9773a" strokeWidth="7.5" strokeLinecap="round">
        <path d="M33 25Q20 10 11 20Q5 29 14 34" />
        <path d="M67 25Q80 10 89 20Q95 29 86 34" />
      </g>
      <path d="M25 14.5L22 20M16 15L16 21M11 21L16 24M75 14.5L78 20M84 15L84 21M89 21L84 24" stroke="#8a5222" strokeWidth="1.6" strokeLinecap="round" />
      <ellipse cx="18" cy="46" rx="11" ry="6" fill="#f2dcc2" transform="rotate(18 18 46)" />
      <ellipse cx="82" cy="46" rx="11" ry="6" fill="#f2dcc2" transform="rotate(-18 82 46)" />
      <ellipse cx="17.5" cy="46.5" rx="6.5" ry="3" fill="#f0a08e" transform="rotate(18 17.5 46.5)" />
      <ellipse cx="82.5" cy="46.5" rx="6.5" ry="3" fill="#f0a08e" transform="rotate(-18 82.5 46.5)" />
      <ellipse cx="50" cy="46" rx="25" ry="23" fill="#fff8ec" />
      <ellipse cx="50" cy="57" rx="13" ry="9.5" fill="#f9e3ca" />
      <g className="tet-goat-eyes">
        <ellipse cx="38.5" cy="45" rx="4" ry="5" fill="#3a1b12" />
        <ellipse cx="61.5" cy="45" rx="4" ry="5" fill="#3a1b12" />
        <circle cx="40" cy="43" r="1.6" fill="#fff" />
        <circle cx="63" cy="43" r="1.6" fill="#fff" />
      </g>
      <ellipse cx="31.5" cy="53.5" rx="4.6" ry="3" fill="#ff9d8c" opacity=".8" />
      <ellipse cx="68.5" cy="53.5" rx="4.6" ry="3" fill="#ff9d8c" opacity=".8" />
      <path d="M46.8 53.5H53.2L50 56.6Z" fill="#b5544a" />
      <path d="M45 59.5Q47.5 62.5 50 59.5Q52.5 62.5 55 59.5" stroke="#8a4a3c" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M46 66Q50 76 54 66Z" fill="#fff8ec" />
      {WOOL.map(([x, y]) => <circle key={x} cx={x} cy={y + 4} r="7" fill="#fff8ec" />)}
      <path d="M27 31Q28 11 50 10.5Q72 11 73 31Q50 21 27 31Z" fill="#17695c" />
      <path d="M28 24Q50 11.5 72 24M30.5 18.5Q50 7 69.5 18.5" stroke="#0f4f46" strokeWidth="1.8" />
      <circle cx="50" cy="20" r="4" fill="#f5c24b" />
      <circle cx="50" cy="20" r="1.8" fill="#c81e2c" />
      <g className="tet-goat-gift">
        <rect x="62" y="70" width="17" height="23" rx="2.5" fill="#e5303c" stroke="#f5c24b" strokeWidth="1.5" />
        <path d="M62.5 72Q70.5 82 78.5 72" stroke="#f5c24b" strokeWidth="1.5" />
        <circle cx="70.5" cy="83.5" r="3.4" fill="#f5c24b" />
        <ellipse cx="62" cy="86" rx="5" ry="4.2" fill="#fff8ec" />
      </g>
    </svg>
  );
}
