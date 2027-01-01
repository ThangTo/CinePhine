import React from "react";

/** Page loader for Tết: a lucky envelope bobs while gold coins hop out of it. */
export default function TetLoader() {
  return (
    <svg className="tet-loader" viewBox="0 0 120 130" fill="none" aria-hidden="true">
      <ellipse cx="60" cy="123" rx="30" ry="4.5" fill="#000" opacity=".35" />
      <g className="tet-loader-body">
        <path d="M32 54L60 30L88 54Z" fill="#9c1420" stroke="#f5c24b" strokeWidth="2" strokeLinejoin="round" />
        {[46, 60, 74].map((x, i) => (
          <g key={x} className="tet-loader-coin" style={{ animationDelay: `${i * -0.5}s` }}>
            <circle cx={x} cy="62" r="9" fill="#f5c24b" stroke="#c98a1b" strokeWidth="1.6" />
            <rect x={x - 2.8} y="59.2" width="5.6" height="5.6" fill="#9c1420" />
          </g>
        ))}
        <rect x="32" y="54" width="56" height="62" rx="5" fill="#d3202e" stroke="#f5c24b" strokeWidth="2" />
        <path d="M33 56Q60 78 87 56" stroke="#f5c24b" strokeWidth="2" />
        <circle cx="60" cy="90" r="13" stroke="#f5c24b" strokeWidth="2" />
        {[0, 72, 144, 216, 288].map((turn) => <ellipse key={turn} cx="60" cy="84.5" rx="3.4" ry="4.6" fill="#ffd65c" transform={`rotate(${turn} 60 90)`} />)}
        <circle cx="60" cy="90" r="2.4" fill="#c98a1b" />
      </g>
    </svg>
  );
}
