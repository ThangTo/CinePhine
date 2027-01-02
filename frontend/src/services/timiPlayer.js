import { checkActive } from "./timiSpeech";
import { getEpisodeNumber } from "utils/episodeSelection";
import replies from "./timiReplies.json";

export function playerState() {
  const detail = {};
  window.dispatchEvent(new CustomEvent("TIMI_PLAYER", { detail }));
  return detail;
}

export function isFilmAudible() {
  const { context: c } = playerState();
  return !!c && c.is_video_playing && !c.is_muted && c.volume > 0;
}

export async function waitForPlayer(predicate, signal, timeout = 10000) {
  const end = Date.now() + timeout;
  do {
    checkActive(signal);
    const player = playerState();
    if (player.context && predicate(player)) return player;
    await new Promise(resolve => setTimeout(resolve, 80));
  } while (Date.now() < end);
  throw Error("Phim chưa sẵn sàng. Bạn kiểm tra lại nhé.");
}

// "1 5" is what is left of "1.5" and "1,5", and "một phẩy năm" becomes "1 phay 5".
function readRate(text) {
  if (/\b(?:binh thuong|mac dinh|goc|chuan)$/.test(text)) return 1;
  if (/\bgap doi$/.test(text)) return 2;
  const said = text.replace(/\blam\b/g, "5").match(/(?:^| )x?(\d)(?:( ruoi)|(?: (?:phay|cham))? (\d) ?(\d)?)? ?(?:x|lan)?$/);
  return said && Number(said[1] + "." + (said[2] ? 5 : (said[3] || 0) + (said[4] || "")));
}

// Takes text already folded, without fillers, and with its numbers in digits.
export function playerSetting(text) {
  if (/^(?:bo qua|tua qua|qua) (?:(?:doan|phan) )?(?:gioi thieu|intro|mo dau)(?: phim)?$/.test(text)) return ["SKIP_INTRO", {}];
  const sound = text.match(/^(?:(tang|giam|ha|van|de|chinh|dat|cho|mo|bat) )?(?:am luong|tieng|loa)\b(.*)$/);
  if (sound) {
    const [, verb, rest] = sound;
    const level = rest.replace(/\b1 tram\b/, "100").replace(/\b(?:1 )?nua$/, "50")
      .match(/^((?: (?:len|xuong|con|ve|o|muc|den|toi|thanh|them|bot|khoang))*) (\d{1,3}) ?(?:%|phan tram)?$/);
    if (level) {
      const less = /^(?:giam|ha)$/.test(verb) || / bot/.test(level[1]);
      const relative = / (?:them|bot)/.test(level[1]) || (/^(?:tang|giam|ha)$/.test(verb) && !level[1]);
      return ["SET_VOLUME", relative ? { change: less ? -level[2] : Number(level[2]) } : { value: Number(level[2]) }];
    }
    if (/^ (?:to|lon)(?: (?:len|hon|ra))?(?: (?:1 )?chut)?$/.test(rest)) return ["VOLUME_UP", {}];
    if (/^ (?:nho|be)(?: (?:lai|hon|xuong|di))?(?: (?:1 )?chut)?$/.test(rest)) return ["VOLUME_DOWN", {}];
  }
  const verb = "(?:(?:tang|giam|chinh|dat|de|doi|chuyen|phat|chay|xem|chieu|cho) )*";
  if (new RegExp("^" + verb + "toc do\\b").test(text)) {
    const rate = readRate(text);
    if (rate) return ["SET_SPEED", { value: rate }];
    if (/^(tang|giam) toc do(?: (?:phat|phim|len|xuong|(?:1 )?chut))*$/.test(text)) return ["SET_SPEED", { change: text.startsWith("tang") ? 0.25 : -0.25 }];
  }
  const pace = text.match(/^(?:phat|chay|chieu|cho phim chay)(?: phim)? (nhanh|cham) (?:hon|len|lai)(?: (?:1 )?chut)?$/);
  if (pace) return ["SET_SPEED", { change: pace[1] === "nhanh" ? 0.25 : -0.25 }];
  const quality = text.match(new RegExp("^" + verb + "(?:chat luong|do phan giai)(?: (?:phim|hinh|video|sang|len|xuong|thanh|ve|o|muc))* (\\d{3,4}) ?p?$")) ||
    text.match(new RegExp("^" + verb + "(?:chat luong|do phan giai)(?: (?:phim|hinh|video|sang|len|xuong|thanh|ve|o|muc))* (cao nhat|net nhat|thap nhat|(?:tu|4) dong|auto)$"));
  if (quality) return ["SET_QUALITY", { value: { "cao nhat": "MAX", "net nhat": "MAX", "thap nhat": "MIN", "tu dong": "Auto", "4 dong": "Auto", auto: "Auto" }[quality[1]] || quality[1] + "p" }];
  return null;
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, Math.round(value * 100) / 100));

function applyVolume(p, { value, change }) {
  const level = change ? p.context.volume + change / 100 : value / 100;
  if (!Number.isFinite(level)) throw Error("Bạn muốn âm lượng bao nhiêu phần trăm?");
  p.setVolume(clamp(level, 0, p.maxVolume));
}

function applySpeed(p, { value, change }) {
  const speed = change ? p.video.playbackRate + change : value;
  if (!Number.isFinite(speed)) throw Error("Bạn muốn tốc độ bao nhiêu?");
  p.setSpeed(clamp(speed, 0.5, 2));
}

function applyQuality(p, { value }) {
  const allowed = p.qualities.filter(q => q !== "Auto" && !p.isPremiumQuality(q));
  const wanted = value === "MAX" ? allowed[0] : value === "MIN" ? allowed[allowed.length - 1]
    : p.qualities.find(q => q.toLowerCase() === String(value).toLowerCase());
  if (!wanted) throw Error("Phim này không có chất lượng đó.");
  if (p.setQuality(wanted) === false) throw Error("Chất lượng " + wanted + " cần tài khoản Premium.");
  return wanted === "Auto" ? "Đã để chất lượng tự động." : "Đã chọn chất lượng " + wanted + ".";
}

function skipIntro(p) {
  if (!Number.isFinite(p.introEnd)) throw Error("Tập này chưa có mốc đoạn giới thiệu.");
  if (p.video.currentTime >= p.introEnd) throw Error("Phim đã qua đoạn giới thiệu rồi.");
  p.video.currentTime = p.introEnd;
}

const epNumber = ep => getEpisodeNumber(ep) || 1;
export function chooseEpisode(player, name, payload) {
  const { current_episode: current, audio_type: audio } = player.context;
  const step = { NEXT_EPISODE: 1, PREV_EPISODE: -1 }[name] || 0;
  const target = name === "CHANGE_EPISODE" ? Number(payload.episode_number) : current + step;
  const variants = (player.episodes || []).filter(ep => epNumber(ep) === target);
  if (!variants.length || !player.change) {
    if (step) throw Error(step > 0 ? "Chưa có tập tiếp theo." : "Không có tập trước.");
    throw Error("Tập này chưa có trên CinePhine.");
  }
  const requested = name === "CHANGE_AUDIO" ? payload.audio_type : audio;
  const match = variants.find(ep => ep.audioType === requested);
  if (name === "CHANGE_AUDIO" && (!requested || !match)) throw Error("Tập này chưa có bản tiếng đó.");
  return { target, voice: (match || variants[0]).audioType };
}

export async function control(name, payload, signal) {
  const p = playerState();
  const { video, context: c } = p;
  if (!c) throw Error("Bạn cần mở phim trước nhé!");
  if (["CHANGE_AUDIO", "CHANGE_EPISODE", "NEXT_EPISODE", "PREV_EPISODE"].includes(name)) {
    const { target, voice } = chooseEpisode(p, name, payload);
    if (c.current_episode === target && c.audio_type === voice) return "Bạn đang xem đúng bản này rồi.";
    p.change(target, voice);
    await waitForPlayer(({ context: next }) => next.movie_id === c.movie_id &&
      next.current_episode === target && (!voice || next.audio_type === voice), signal);
    return replies[name] || (name === "CHANGE_AUDIO" ? "Đã đổi bản tiếng." : "Đã chuyển sang tập " + target + ".");
  }
  if (!video) throw Error("Trình phát này chưa hỗ trợ lệnh đó.");
  if (name === "PLAY") {
    if (c.is_buffering) return "Phim đang tải.";
    if (video.paused && !await p.play()) throw Error("Bạn bấm phát trên trình phát nhé.");
  } else if (name === "PAUSE") {
    video.pause();
    if (!video.paused) throw Error("Chưa thể dừng phim.");
  } else if (name === "SEEK" || name === "SEEK_TO") {
    const time = name === "SEEK" ? video.currentTime + Number(payload.seconds)
      : payload.time ?? video.duration * payload.fraction;
    if (!Number.isFinite(time) || !Number.isFinite(video.duration)) throw Error("Phim chưa sẵn sàng để tua.");
    video.currentTime = Math.max(0, Math.min(video.duration, time));
  } else if (name === "FULLSCREEN") {
    if (c.is_fullscreen) return "Phim đang ở chế độ toàn màn hình.";
    if (!await p.toggleFullscreen()) {
      // The browser wants a click or a key press for real fullscreen.
      p.fillWindow(true);
      return "Em mở phim kín cửa sổ rồi. Muốn ẩn cả thanh trình duyệt thì bạn bấm nút toàn màn hình nhé.";
    }
  } else if (name === "EXIT_FULLSCREEN") {
    // iOS plays fullscreen in the native video player, which the container toggle cannot close.
    if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen();
    else if (c.is_filled) p.fillWindow(false);
    else if (!c.is_fullscreen) return "Phim không ở chế độ toàn màn hình.";
    else if (!await p.toggleFullscreen()) throw Error("Em chưa thoát được toàn màn hình.");
  } else if (name === "SET_QUALITY") {
    return applyQuality(p, payload);
  } else if (name === "SET_VOLUME") {
    applyVolume(p, payload);
  } else if (name === "SET_SPEED") {
    applySpeed(p, payload);
  } else if (name === "SKIP_INTRO") {
    skipIntro(p);
  } else if (Object.hasOwn(p.adjust, name)) {
    if ((name === "VOLUME_UP" || name === "MAX_VOLUME") && c.volume >= p.maxVolume && !c.is_muted)
      return "Âm lượng đã tối đa rồi.";
    if (name === "VOLUME_DOWN" && c.volume <= 0) return "Âm lượng đã ở mức thấp nhất.";
    p.adjust[name]();
  } else throw Error("Em chưa hiểu thao tác đó.");
  return replies[name] || "Dạ được ạ!";
}
