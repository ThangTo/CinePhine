import React, { useContext } from "react";
import ThemeContext from "contexts/ThemeContext";
import SnowmanLoader from "./SnowmanLoader";
import GhostLoader from "./GhostLoader";
import TetLoader from "./TetLoader";

const SEASON_LOADERS = {
  snowman: <SnowmanLoader showTrail />,
  ghost: <GhostLoader />,
  envelope: <TetLoader />,
};

const BARS = [0, 1, 2].map((i) => (
  <span key={i} className={`w-1.5 ${i === 1 ? "h-8" : "h-6"} bg-primaryColor rounded-full animate-bounce`} style={{ animationDelay: `${-i * 0.2}s` }} />
));

/** Three small bars: inside buttons, inputs and other tight spots. Content areas use PageSpinner. */
export const BarSpinner = ({ message = "Đang xử lý...", className = "" }) => (
  <span role="status" aria-label={message} className={`inline-flex items-center justify-center ${className}`}>
    <span className="loading-bars flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
      {BARS}
    </span>
  </span>
);

/** The loader for every content area, centred and dressed for the season; `compact` is the size for a section. */
export const PageSpinner = ({ message = "Đang tải...", className = "", compact = false }) => {
  const loader = SEASON_LOADERS[useContext(ThemeContext)?.theme.loader];
  return (
    <div data-page-loader role="status" aria-live="polite" className={`flex flex-col items-center justify-center ${compact ? "loader-compact" : ""} ${className}`}>
      {loader || <span className="loading-bars flex h-8 items-center gap-1.5" aria-hidden="true">{BARS}</span>}
      <span className="sr-only">{message}</span>
    </div>
  );
};

export default function LoadingState({ message = "Đang tải...", className = "min-h-dvh bg-bgColor text-white", compact = false }) {
  return <div className={`flex items-center justify-center ${className}`}><PageSpinner message={message} compact={compact} /></div>;
}
