import React, { useContext, useId } from "react";
import ThemeContext from "contexts/ThemeContext";
import { timiSkins } from "./timiSkins";
import "styles/timi-orb.css";

// Eight equal puffs around a middle one: an even, round cloud.
const PUFFS = Array.from({ length: 8 }, (_, i) => {
  const angle = ((i + 0.5) * Math.PI) / 4;
  return [50 + 27 * Math.cos(angle), 50 + 24 * Math.sin(angle)].map((n) => Number(n.toFixed(2)));
});

const Cloud = ({ grow = 0, ...props }) => (
  <g {...props}>
    {PUFFS.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={17 + grow} />)}
    <ellipse cx="50" cy="50" rx={34 + grow} ry={31 + grow} />
  </g>
);

const skinStyle = (colors = {}) =>
  Object.fromEntries(Object.entries(colors).map(([name, value]) => [`--skin-${name}`, value]));

// Timi everywhere on the site, dressed for the current theme (see timiSkins). Phases: off, idle, loading, listening, thinking, speaking, error.
const TimiOrb = ({ phase, size = 40 }) => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const theme = useContext(ThemeContext)?.currentTheme;
  const dressed = Object.prototype.hasOwnProperty.call(timiSkins, theme);
  const { colors, Costume } = dressed ? timiSkins[theme] : {};
  const url = (name) => `url(#${id}${name})`;

  return (
    <span className="timi-orb" data-phase={phase} data-skin={dressed ? theme : "default"} style={{ "--orb-size": `${size}px`, ...skinStyle(colors) }} aria-hidden="true">
      <span className="timi-orb-halo" />
      <svg className="timi-orb-body" viewBox="0 0 100 100">
        <defs>
          <linearGradient id={`${id}skin`} x1="0.35" y1="0" x2="0.6" y2="1">
            <stop offset="0.1" className="timi-light" />
            <stop offset="1" className="timi-color" />
          </linearGradient>
          <radialGradient id={`${id}puff`} cx="0.42" cy="0.34" r="0.66">
            <stop offset="0.45" className="timi-light" />
            <stop offset="1" className="timi-color" />
          </radialGradient>
          <radialGradient id={`${id}belly`}>
            <stop offset="0.55" className="timi-light" />
            <stop offset="1" className="timi-light" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${id}warm`}>
            <stop offset="0" className="timi-deep" stopOpacity="0.75" />
            <stop offset="1" className="timi-deep" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}shape`}>
            {PUFFS.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="17" />)}
            <ellipse cx="50" cy="50" rx="34" ry="31" />
          </clipPath>
          <mask id={`${id}rim`} x="-10" y="-10" width="120" height="120" maskUnits="userSpaceOnUse">
            <Cloud grow={7} fill="#fff" />
            <Cloud grow={4} fill="#000" />
          </mask>
        </defs>

        <rect className="timi-orb-rim" x="-10" y="-10" width="120" height="120" mask={url("rim")} />
        <Cloud fill={url("skin")} />
        <g clipPath={url("shape")}>
          {PUFFS.map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="17" fill={url("puff")} opacity="0.55" />)}
          <ellipse cx="50" cy="48" rx="40" ry="36" fill={url("belly")} />
          <ellipse cx="68" cy="86" rx="42" ry="32" fill={url("warm")} />
        </g>

        <g className="timi-orb-face">
          <g className="timi-orb-eyes">
            <ellipse cx="37" cy="48" rx="5" ry="6.8" />
            <ellipse cx="63" cy="48" rx="5" ry="6.8" />
            <circle cx="39" cy="45.4" r="1.9" fill="#fff" />
            <circle cx="65" cy="45.4" r="1.9" fill="#fff" />
          </g>
          <path className="timi-orb-asleep" d="M31 49q6 5 12 0M57 49q6 5 12 0" />
          <path className="timi-orb-smile" d="M44 58q6 6 12 0" />
          <ellipse className="timi-orb-mouth" cx="50" cy="60" rx="5" ry="4.6" />
          <ellipse className="timi-orb-cheek" cx="27" cy="58" rx="5.5" ry="3.6" />
          <ellipse className="timi-orb-cheek" cx="73" cy="58" rx="5.5" ry="3.6" />
        </g>

        {Costume && <g className="timi-orb-costume"><Costume /></g>}
      </svg>
    </span>
  );
};

export default TimiOrb;
