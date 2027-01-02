import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import TimiOrb from "./TimiOrb";

const GLIDE = 420; // ms
const LINGER = 600; // ms the pointer stays after the last press
const PRESS = 180;

// Where Timi floats, so the pointer seems to leave from there.
const home = () => {
  const box = document.querySelector("[data-timi-orb] .timi-orb")?.getBoundingClientRect();
  return box ? [box.left + box.width / 2, box.top + box.height / 2] : [window.innerWidth / 2, window.innerHeight];
};

// Timi's own mouse: services/timiScreen.js says where it goes through TIMI_POINTER events.
const TimiPointer = () => {
  const [shown, setShown] = useState(false);
  const [pressed, setPressed] = useState(false);
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  useEffect(() => {
    let isOut = false, hide, release;
    const follow = ({ detail }) => {
      if (detail.press) {
        setPressed(true);
        clearTimeout(release);
        release = setTimeout(() => setPressed(false), PRESS);
      } else if (detail.end) {
        clearTimeout(hide);
        hide = setTimeout(() => { isOut = false; setShown(false); }, LINGER);
      } else {
        clearTimeout(hide);
        if (!isOut) [x, y].forEach((value, i) => value.jump(home()[i]));
        isOut = true;
        setShown(true);
        const move = reduceMotion ? { duration: 0 } : { duration: GLIDE / 1000, ease: [0.3, 0.8, 0.3, 1] };
        animate(x, detail.x, move);
        animate(y, detail.y, move);
        detail.time = GLIDE;
      }
    };
    window.addEventListener("TIMI_POINTER", follow);
    return () => {
      window.removeEventListener("TIMI_POINTER", follow);
      clearTimeout(hide);
      clearTimeout(release);
    };
  }, [reduceMotion, x, y]);

  if (!shown) return null;
  // Only what is inside the fullscreen element can be seen while there is one.
  return createPortal(
    <motion.div data-timi-pointer data-pressed={pressed} aria-hidden="true" style={{ x, y }} className="pointer-events-none fixed left-0 top-0 z-[2147483000]">
      <div className={`relative origin-top-left transition-transform duration-100 ${pressed ? "scale-[0.82]" : ""}`}>
        {/* The tip of the arrow is the point being pressed. */}
        <svg viewBox="0 0 96 96" className="absolute -left-[6.7px] -top-[2px] h-8 w-8 max-w-none drop-shadow-[0_2px_2px_rgba(0,0,0,0.4)]">
          <path
            d="M17 18C17 8 27 4 34 10L76 47C83 54 79 67 70 67C56 67 49 69 42 77L36 83C29 91 17 87 17 76Z"
            fill="#ffd043" stroke="#000" strokeWidth="6" strokeLinejoin="round"
          />
        </svg>
        {/* Far enough out that a seasonal hat leaves the arrow in sight. */}
        <div className="absolute left-[18px] top-[23px] drop-shadow-[0_2px_3px_rgba(0,0,0,0.4)]">
          <TimiOrb phase="idle" size={40} />
        </div>
      </div>
    </motion.div>,
    document.fullscreenElement || document.body,
  );
};

export default TimiPointer;
