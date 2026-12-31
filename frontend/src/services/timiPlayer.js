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
    if (!await p.toggleFullscreen()) throw Error("Trình duyệt yêu cầu bạn bấm nút toàn màn hình.");
  } else if (name === "EXIT_FULLSCREEN") {
    // iOS plays fullscreen in the native video player, which the container toggle cannot close.
    if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen();
    else if (!c.is_fullscreen) return "Phim không ở chế độ toàn màn hình.";
    else if (!await p.toggleFullscreen()) throw Error("Em chưa thoát được toàn màn hình.");
  } else if (Object.hasOwn(p.adjust, name)) {
    if ((name === "VOLUME_UP" || name === "MAX_VOLUME") && c.volume >= p.maxVolume && !c.is_muted)
      return "Âm lượng đã tối đa rồi.";
    if (name === "VOLUME_DOWN" && c.volume <= 0) return "Âm lượng đã ở mức thấp nhất.";
    p.adjust[name]();
  } else throw Error("Em chưa hiểu thao tác đó.");
  return replies[name] || "Dạ được ạ!";
}
