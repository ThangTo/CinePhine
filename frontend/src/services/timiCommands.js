import http from "../lib/axios";
import replies from "./timiReplies.json";

export const fold = text => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d").replace(/[.,!?;:]+/g, " ").replace(/\s+/g, " ").trim();

export const cmd = (name, payload = {}) => ({ action: "VOICE_CMD_" + name, payload });

const actions = [
  [/^(?:tam )?dung(?: phim| lai| video)?$|^khoan da$/, "PAUSE"],
  [/^(?:bat|phat|xem|mo)(?: phim| lai| tiep| phim len)?$|^tiep tuc(?: chieu| phat)?$/, "PLAY"],
  [/^(?:chuyen |qua |sang )?tap (?:tiep theo|sau|ke tiep)$/, "NEXT_EPISODE"],
  [/^(?:quay lai |ve |chuyen )?tap truoc$/, "PREV_EPISODE"],
  [/^(?:tat tieng|tat am|im lang)$/, "MUTE"],
  [/^(?:bat|mo) (?:lai )?tieng$/, "UNMUTE"],
  [/^(?:tang |mo )?(?:am luong |loa )?(?:toi da|max)$/, "MAX_VOLUME"],
  [/^tang (?:am luong|tieng|loa|them mot chut)$/, "VOLUME_UP"],
  [/^(?:giam|ha) (?:am luong|tieng|loa)$/, "VOLUME_DOWN"],
  [/^(?:mo |bat |phong to )?toan man hinh$/, "FULLSCREEN"],
];

export function quickCommand(transcript) {
  const text = fold(transcript).replace(/^(?:hey )?timi (?:oi )?/, "")
    .replace(/^(?:hay |lam on )/, "").replace(/(?: (?:giup|cho) (?:anh|em|toi|minh))?(?: (?:nhe|di|nha))?$/, "");
  for (const [pattern, name] of actions) if (pattern.test(text)) return cmd(name);
  const page = text.match(/^(?:mo |ve |vao )?(trang chu|trang ca nhan|tai khoan|trang tim kiem)$/);
  if (page) return cmd("NAVIGATE", {
    destination: page[1] === "trang chu" ? "HOME" : page[1] === "trang tim kiem" ? "SEARCH" : "PROFILE",
  });
  if (/^(?:cuon|keo) (?:len|xuong)$/.test(text)) return cmd("SCROLL", { direction: text.endsWith("len") ? "UP" : "DOWN" });
  const ep = text.match(/^(?:(?:chuyen|mo|qua) )?(?:sang )?tap (\d{1,4})$/);
  if (ep && Number(ep[1])) return cmd("CHANGE_EPISODE", { episode_number: Number(ep[1]) });
  const audio = text.match(/^(?:(?:chuyen|doi|mo) )?(?:sang )?(?:ban )?(vietsub|phu de|long tieng|thuyet minh)$/);
  if (audio) return cmd("CHANGE_AUDIO", { audio_type: audio[1] === "phu de" ? "vietsub" : audio[1].replace(" ", "-") });
  const place = text.match(/^(?:tua )?(?:ve |toi |den |quay lai )?(dau|giua|cuoi) phim$/);
  if (place) return cmd("SEEK_TO", { fraction: { dau: 0, giua: 0.5, cuoi: 0.9 }[place[1]] });
  const time = text.match(/^(?:tua )?(lui |lai |tien |toi |qua |quay lai )?(?:(\d+) phut ?)?(?:(\d+) giay)?(?: dau)?$/);
  if (time && (text.startsWith("tua ") || time[1])) {
    const seconds = Number(time[2] || 0) * 60 + Number(time[3] || 0);
    if (seconds > 0) return cmd(text.endsWith(" dau") ? "SEEK_TO" : "SEEK",
      text.endsWith(" dau") ? { time: seconds } : { seconds: /lui|lai/.test(text) ? -seconds : seconds });
  }
  return null;
}

function execute({ action, payload = {} }, navigate, video) {
  const name = action.slice("VOICE_CMD_".length);
  if (name === "NAVIGATE") {
    const search = payload.search_query ? "?q=" + encodeURIComponent(payload.search_query) : "";
    const url = { HOME: "/", SEARCH: "/search" + search, PROFILE: "/account" }[payload.destination];
    if (typeof url === "string") navigate(url);
  } else if (name === "NAVIGATE_TO_WATCH" && /^[a-f\d]{24}$/i.test(payload.id)) {
    const params = new URLSearchParams();
    if (payload.ep) params.set("ep", payload.ep);
    if (payload.audio) params.set("audio", payload.audio);
    navigate("/watch/" + payload.id + (params.size ? "?" + params : ""));
  } else if (name === "SCROLL") {
    window.scrollBy({ top: window.innerHeight * (payload.direction === "UP" ? -0.7 : 0.7), behavior: "smooth" });
  } else if (name === "REFRESH_DATA") {
    window.dispatchEvent(new CustomEvent(action));
  } else {
    if (!video) return "Bạn cần mở phim trước nhé!";
    if (name === "SEEK_TO") {
      const time = payload.time ?? video.duration * payload.fraction;
      if (!Number.isFinite(time)) return "Phim chưa sẵn sàng để tua.";
      video.currentTime = time;
    } else {
      const event = { NEXT_EPISODE: "VOICE_CMD_NEXT_EP", PREV_EPISODE: "VOICE_CMD_PREV_EP" }[name] || action;
      window.dispatchEvent(new CustomEvent(event, { detail: payload }));
    }
  }
  return replies[name];
}

export async function runCommand(text, history, navigate, signal) {
  const video = window.location.pathname.startsWith("/watch/") && document.querySelector("video");
  const quick = quickCommand(text);
  if (quick) return execute(quick, navigate, video) || "Dạ được ạ!";
  const context = {
    current_path: window.location.pathname,
    is_video_playing: Boolean(video),
    video_duration: Math.floor(video?.duration) || null,
  };
  const { data } = await http.post("/ai/command", {
    transcript: text, context, history,
  }, { signal, timeout: 30000, meta: { requiresAuth: true } });
  signal.throwIfAborted();
  let reply = data.reply;
  for (const item of data.commands || []) reply = execute(item, navigate, video) || reply;
  return reply;
}
