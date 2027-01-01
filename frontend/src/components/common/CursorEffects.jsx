/**
 * CursorEffects — Main canvas + provider wrapper.
 * Đặt ở App.js level, chạy toàn trang.
 */
import React, { useContext, useRef } from "react";
import ThemeContext from "contexts/ThemeContext";
import { CursorEffectProvider } from "contexts/CursorEffectContext";

// Import effects để trigger register
import "effects/glitter";
import "effects/galaxy";
import "effects/firefly";
import "effects/crystal";
import "effects/sakura";
import "effects/halloween";
import "effects/christmas";
import { TET_EFFECT_ID } from "effects/tet";

const CursorEffects = ({ activeEffectId }) => {
  const canvasRef = useRef(null);

  // A theme with its own trail replaces the equipped effect, so two never run at once.
  // Tết's own effect is the exception: it takes the place of the theme's petals (see ThemeDecorations).
  const themeHasTrail = useContext(ThemeContext)?.theme.decorations.cursorTrail;

  const isResting = themeHasTrail && activeEffectId !== TET_EFFECT_ID;
  if (isResting || !activeEffectId || activeEffectId === "none") return null;

  return (
    <CursorEffectProvider activeEffectId={activeEffectId} canvasRef={canvasRef}>
      <canvas
        ref={canvasRef}
        data-effect={activeEffectId}
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: "100vw",
          height: "100dvh",
          pointerEvents: "none",
          zIndex: 99998,
          mixBlendMode: "screen",
        }}
        aria-hidden="true"
      />
    </CursorEffectProvider>
  );
};

export default CursorEffects;
