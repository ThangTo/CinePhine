import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import blossomUrl from "assets/images/tet/hoa-mai.svg";
import "styles/tet-welcome.css";
import { greetingYear } from "utils/lunarNewYear";
import { BronzeDrum, Digit, FilmLeader, GATE_HOLE, Goat, MoonGate } from "./tetWelcomeArt";
import { GREET_AT, LEAVE_FOR, playGoat, playSky, TURN_AT } from "./tetWelcomeShow";

const TITLE = "Chúc mừng năm mới";
// Mai blossoms on the numerals: [digit, left %, top %, size %].
const BLOSSOMS = [[0, 12, 88, 30], [0, 34, 95, 20], [1, 82, 84, 24], [1, 92, 70, 15], [2, 74, 12, 26], [3, 34, 90, 30], [3, 52, 80, 18]];

const Blossoms = ({ digit }) => BLOSSOMS.filter(([on]) => on === digit).map(([, left, top, size], i) => (
  <img key={left} src={blossomUrl} alt="" className="tet-blossom" style={{ left: `${left}%`, top: `${top}%`, width: `${size}%`, "--i": digit * 2 + i }} />
));

function TetScene({ edition, phase }) {
  const [, zodiac, number] = edition.match(/^(.*) (\d+)$/);
  const [isStill, setIsStill] = useState(false);
  const stage = useRef(null);
  const sky = useRef(null);
  const goat = useRef(null);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || !stage.current.animate || !sky.current.getContext("2d")) {
      setIsStill(true);
      return undefined;
    }
    const stops = [playSky(sky.current), playGoat(goat.current, [...stage.current.querySelectorAll(".tet-cell")])];
    return () => stops.forEach((stop) => stop());
  }, []);

  // Leaving flies through the gate: the hole in the frame and the scene grow together from its centre.
  useLayoutEffect(() => {
    if (phase !== "leaving") return;
    const box = stage.current.querySelector(".tet-gate").getBoundingClientRect();
    const radius = Math.max(1, box.width * GATE_HOLE);
    const frame = stage.current.parentElement;
    Object.entries({
      "--gate-x": `${box.left + box.width / 2}px`,
      "--gate-y": `${box.top + box.height / 2}px`,
      "--gate-r": `${radius}px`,
      "--gate-zoom": Math.hypot(window.innerWidth, window.innerHeight) / radius,
    }).forEach(([name, value]) => frame.style.setProperty(name, value));
  }, [phase]);

  return (
    <div ref={stage} className={`tet-welcome ${isStill ? "is-still" : ""}`} style={{ "--turn": `${TURN_AT}s` }}>
      <BronzeDrum />
      <canvas ref={sky} aria-hidden="true" />
      <p className="tet-welcome-title">{TITLE}</p>
      <div className="tet-year">
        <span className="sr-only">{number}</span>
        <div className="tet-cell"><Digit value="2" /><Blossoms digit={0} /></div>
        <div className="tet-cell is-gate"><MoonGate /><Blossoms digit={1} /></div>
        <div className="tet-cell"><Digit value="2" /><Blossoms digit={2} /></div>
        <div className="tet-cell is-last"><Digit value="6" className="is-old" /><Digit value="7" className="is-new" /><Blossoms digit={3} /></div>
      </div>
      <p className="tet-welcome-wish"><b>Xuân {zodiac}</b> An khang thịnh vượng, vạn sự như ý</p>
      <div ref={goat} className="tet-goat-hop"><Goat /></div>
      <FilmLeader />
    </div>
  );
}

const tetWelcome = {
  edition: (now) => greetingYear(now)?.name || null,
  title: (edition) => `${TITLE} ${edition}`,
  enterLabel: "Mở cửa vào xem phim",
  greetAfter: GREET_AT * 1000,
  leaveFor: LEAVE_FOR * 1000,
  Scene: TetScene,
};
export default tetWelcome;
