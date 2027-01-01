import { useEffect, useRef, useState } from "react";
import { tetLeaf } from "utils/lunarNewYear";

const MAI = [0, 72, 144, 216, 288];

const Mai = ({ x, y, size }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    {MAI.map((turn) => <ellipse key={turn} cy="-5.6" rx="4.300" ry="5.200" fill="#ffd64a" stroke="#e29a12" strokeWidth=".7" transform={`rotate(${turn})`} />)}
    <circle r="2.600" fill="#e0641e" />
  </g>
);

const Coin = ({ x, y }) => (
  <g transform={`translate(${x} ${y})`}>
    <ellipse cy="2.500" rx="11" ry="6" fill="#b87412" />
    <ellipse rx="11" ry="6" fill="url(#lucky-gold)" stroke="#fff0b8" strokeWidth=".8" />
    <path d="M-2.600 -1.500h5.200v3h-5.200z" fill="#a9660c" />
  </g>
);

/** Three red envelopes in a fan over a few gold coins. */
const Art = () => (
  <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="lucky-red" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f4434c" /><stop offset=".55" stopColor="#d01f2d" /><stop offset="1" stopColor="#9d101d" /></linearGradient>
      <linearGradient id="lucky-flap" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff6a66" /><stop offset="1" stopColor="#c81a29" /></linearGradient>
      <linearGradient id="lucky-gold" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffeaa0" /><stop offset=".5" stopColor="#f7c445" /><stop offset="1" stopColor="#d98f17" /></linearGradient>
    </defs>
    <ellipse cx="50" cy="94" rx="38" ry="5" fill="#000" opacity=".28" />
    <g transform="rotate(-19 50 92)"><rect x="27" y="20" width="42" height="62" rx="6" fill="#a81422" stroke="url(#lucky-gold)" strokeWidth="1.600" /><path d="M28 27Q48 46 68 27" stroke="url(#lucky-gold)" strokeWidth="1.600" /></g>
    <g transform="rotate(18 50 92)"><rect x="31" y="20" width="42" height="62" rx="6" fill="url(#lucky-gold)" stroke="#fff0b8" strokeWidth="1.200" /><path d="M32 27Q52 46 72 27" stroke="#c07a12" strokeWidth="1.600" /></g>
    <rect x="27" y="18" width="46" height="70" rx="7" fill="url(#lucky-red)" stroke="url(#lucky-gold)" strokeWidth="2" />
    <path d="M28 25Q28 19 34 19H66Q72 19 72 25Q62 47 50 47T28 25Z" fill="url(#lucky-flap)" stroke="url(#lucky-gold)" strokeWidth="1.600" />
    <path d="M32 74Q50 66 68 74M32 79Q50 71 68 79" stroke="#ffd46a" strokeWidth="1.300" strokeLinecap="round" opacity=".55" />
    <circle cx="50" cy="48" r="12" fill="url(#lucky-gold)" stroke="#fff0b8" strokeWidth="1.200" />
    <g transform="translate(50 48.500) scale(.72)">{MAI.map((turn) => <ellipse key={turn} cy="-6" rx="4.400" ry="5.600" fill="#c81a29" transform={`rotate(${turn})`} />)}<circle r="2.800" fill="#ffe28a" /></g>
    <path d="M32 27V60" stroke="#fff" strokeWidth="2.600" strokeLinecap="round" opacity=".28" />
    <Coin x={25} y={88} /><Coin x={72} y={89} /><Coin x={29} y={82} />
    <Mai x={78} y={76} size={1.150} /><Mai x={88} y={87} size={.75} />
  </svg>
);

/** Days of rain so far towards the season's cursor effect. */
export const LuckyDays = ({ days, needDays }) => (
  <p className="lucky-days">
    <span aria-hidden="true">{Array.from({ length: needDays }, (_, i) => <i key={i} className={i < days ? "is-done" : ""} />)}</span>
    {days}/{needDays} ngày nhận hiệu ứng chuột Lộc Xuân
  </p>
);

const headline = (leaf) => {
  if (!leaf) return "Lì xì may mắn";
  if (leaf.daysLeft) return `Còn ${leaf.daysLeft} ngày tới Tết`;
  return leaf.day <= 10 ? `Mùng ${leaf.day} Tết` : "Tháng Giêng an lành";
};

// The golden goat is given in this year's first seven days only; the server checks the days again.
const GOAT_YEAR = "Đinh Mùi 2027";
const isGoatWeek = (leaf) => leaf?.name === GOAT_YEAR && leaf.day >= 1 && leaf.day <= 7;

/** What the envelope promises right now: [bubble line, sentence in the panel]. */
const promise = ({ guest, state, leaf }) => {
  if (guest && isGoatWeek(leaf)) return ["Đăng nhập nhận Dê Vàng", "Đăng nhập để rước chú Dê Vàng kỷ niệm đặc biệt về nhà, chỉ tặng từ mùng 1 đến mùng 7 Tết."];
  if (guest) return ["Đăng nhập săn lì xì", "Đăng nhập để mỗi ngày được hứng một trận mưa lì xì, có xu và quà."];
  if (state?.claimed) return ["Mai lại có lộc", "Hôm nay bạn đã nhận lộc rồi. Mai quay lại hứng tiếp nhé!"];
  if (!state?.need) return ["Lì xì mỗi ngày", "Mỗi ngày trong mùa Tết có một trận mưa lì xì dành cho bạn."];
  const minutes = Math.max(1, Math.ceil((state.need - state.seconds) / 60));
  return [`Lì xì sau ${minutes} phút`, `Ở lại thêm ${minutes} phút nữa là có mưa lì xì. Đang xem phim cũng được tính.`];
};

const readyTip = ({ goatReady, failed }) => {
  if (goatReady) return ["Dê Vàng tới chơi!", failed ? "Chưa rước được, bấm lại nhé" : "Bấm để rước dê về"];
  return ["Lộc tới rồi!", failed ? "Chưa mở được, bấm lại nhé" : "Bấm để hứng lì xì"];
};

/**
 * Tết's launcher in the bottom left corner, where the other seasons keep theirs.
 * One tap takes the goat or starts the rain when either is ready; before that it opens a small panel.
 */
export default function LuckyFab({ guest, state, ready, goatReady, loading, failed, onStart, onLogin }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => { if (!root.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const leaf = tetLeaf(Date.now());
  const [line, sentence] = promise({ guest, state, leaf });
  const [tip, hint] = ready ? readyTip({ goatReady, failed }) : [headline(leaf), line];
  const showPanel = open && !ready;

  return (
    <div className="lucky-fab" ref={root}>
      {showPanel && (
        <div className="lucky-panel" role="dialog" aria-label="Lì xì ngày Tết">
          {leaf && (
            <p className="tet-leaf">
              <span className="tet-leaf-page">
                <small>{leaf.daysLeft ? "Còn" : leaf.day > 10 ? "Giêng" : "Mùng"}</small>
                <b>{leaf.daysLeft || leaf.day}</b>
              </span>
              <span>{leaf.daysLeft ? "ngày nữa là Tết" : "Chúc mừng năm mới"}<strong>{leaf.name}</strong></span>
            </p>
          )}
          <p>{sentence}</p>
          {!guest && state?.need > 0 && !state.claimed && (
            <span className="lucky-progress" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, state.seconds / state.need)})` }} /></span>
          )}
          {!guest && state?.needDays > 0 && !state.effectOwned && <LuckyDays days={state.days} needDays={state.needDays} />}
          {leaf?.name === GOAT_YEAR && leaf.daysLeft > 0 && <p className="lucky-soon">Mùng 1 đến mùng 7 nhớ ghé đây rước chú Dê Vàng kỷ niệm đặc biệt về nhà nhé.</p>}
          {guest && <button type="button" onClick={onLogin}>Đăng nhập</button>}
        </div>
      )}
      <button
        type="button"
        className={`lucky-fab-btn${ready ? " is-ready" : ""}`}
        aria-expanded={ready ? undefined : showPanel}
        disabled={loading}
        onClick={ready ? onStart : () => setOpen(!open)}
      >
        <Art />
        <span className="lucky-fab-tip">
          {tip}
          <small>{hint}</small>
        </span>
      </button>
    </div>
  );
}
