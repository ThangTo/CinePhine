import { checkActive } from "./timiSpeech";
import http from "../lib/axios";
import { getEpisodeNumber } from "utils/episodeSelection";
import { control, playerSetting, playerState, waitForPlayer } from "./timiPlayer";
import { pageCommand, placeUrl, scrollPage, turnPage } from "./timiPage";
import { readScreen, pressSteps } from "./timiScreen";
import replies from "./timiReplies.json";

export const fold = text => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/đ/g, "d").replace(/[.,!?;:]+/g, " ").replace(/\s+/g, " ").trim();

export const cmd = (name, payload = {}) => ({ action: "VOICE_CMD_" + name, payload });

const actions = [
  [/^(?:tam )?dung(?: phim| lai| video)?$|^dung phim lai$|^khoan da$/, "PAUSE"],
  [/^(?:bat|phat|xem|mo)(?: phim| lai| tiep| phim len| tiep phim| phim tiep)?$|^tiep tuc(?: chieu| phat)?(?: phim)?$/, "PLAY"],
  [/^(?:chuyen |qua |mo )?(?:sang )?tap (?:tiep theo|ke tiep)$/, "NEXT_EPISODE"],
  [/^(?:quay lai |ve |chuyen )?tap truoc$/, "PREV_EPISODE"],
  [/^(?:tat tieng|tat am|im lang)$/, "MUTE"],
  [/^(?:bat|mo) (?:lai )?tieng$/, "UNMUTE"],
  [/^(?:tang |mo )?(?:am luong |loa )?(?:toi da|max)$/, "MAX_VOLUME"],
  [/^tang (?:am luong|tieng|loa|them (?:mot|1) chut)$/, "VOLUME_UP"],
  [/^(?:giam|ha) (?:am luong|tieng|loa)$/, "VOLUME_DOWN"],
  [/^(?:mo |bat |phong to )?toan man hinh$/, "FULLSCREEN"],
  [/^(?:tat|thoat|dong|bo)(?: khoi)?(?: che do)? toan man hinh$/, "EXIT_FULLSCREEN"],
];

const digits = { mot: 1, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9 };
export function numbers(text) {
  return text.replace(/\b(?:(mot|hai|ba|bon|nam|sau|bay|tam|chin) )?muoi(?: (mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin))?\b/g,
    (_, tens, ones) => String((digits[tens] || 1) * 10 + (digits[ones] || 0)))
    .replace(/\b(mot|hai|ba|bon|tu|nam|sau|bay|tam|chin)\b/g, word => digits[word]);
}

const isComment = text => /^(?:(?:hey|timi|oi|lam|on|giup|minh|hay|cho|toi|em) )*(?:(?:dang|viet|gui|de lai) (?:(?:giup|gium|dum|ho|cho|toi|minh|em|1|mot|cai|cau|them) )*)?(?:binh luan|comment)(?: |$)/.test(text);
// A title follows "mở/xem/tìm ... phim", so a negative word there is a name, not a refusal.
// "Thoát khỏi" (leave) and "xóa khỏi" (remove from) are not the refusal "khỏi" either.
const beforeTitle = text => text.replace(/^((?:(?:hey|timi|ơi|hãy|cho|giúp|anh|em|tôi|mình)[\s,]+)*(?:mở|bật|xem|coi|phát|tìm)\s(?:.*?\s)?phim\s).*/iu, "$1").replace(/((?:thoát|xóa|xoá|bỏ|gỡ)(?: cái)?(?: bộ)?(?: phim)?(?: này)?(?: ra)?) khỏi/giu, "$1");
const negative = text => /(?:^|[\s.,!?])(?:đừng|chớ|không được|khỏi)(?:[\s.,!?]|$)/iu.test(beforeTitle(text));
// "Cái phim hiện tại", "tập này": the film on screen, not a title to look for.
const onScreen = text => text.replace(/\bcai (?=(?:bo )?(?:phim|video|tap)\b)/, "")
  .replace(/\b(?:bo )?(?:phim|video|tap)(?: (?:hien tai|nay)| dang (?:xem|mo|chieu|phat))(?=$| (?:len|lai|tiep)$)/, (said) =>
    said.includes(" dang ") && !playerState().context ? said : "phim");

export function quickCommand(transcript) {
  if (negative(transcript)) return null;
  const words = onScreen(fold(transcript.replace(/(tập|tap|trang)\s+sau(?=\s|[.,!?]|$)/iu, "$1 tiếp theo")).replace(/\b(?:cho|giup) (?:anh|toi|em|minh)\b/g, "").replace(/\s+/g, " ").trim()
    .replace(/^bac phim/, "bat phim")
    .replace(/^vo (?=(?:trang|muc|tab|phan|danh sach) )/, "vao ")
    .replace(/^phat tiet$/, "phat tiep").replace(/^(tat|bat|tang|giam) tien$/, "$1 tieng")
    .replace(/(^| )long tien$/, "$1long tieng")
    .replace(/^tiep tuc chieu/, "phat tiep").replace(/^(?:tu|toi|thua|thue) (lui|toi) /, "tua $1 ")
    .replace(/^quay lai doan vua roi$/, "tua lui 10 giay").replace(/^(?:hey )?timi (?:oi )?/, "")
    .replace(/^(?:(?:toi|minh|em|anh) )?muon /, "").replace(/^(?:hay |lam on )/, "")
    .replace(/(?: (?:giup|cho) (?:anh|em|toi|minh))?(?: (?:nhe|di|nha|nay|luon|thoi|voi|dum|gium|a))*$/, ""))
    .replace(/^(?:dinh|nhin|dung) phi[mn]$/, "dung phim");
  for (const [pattern, name] of actions) if (pattern.test(words)) return cmd(name);
  // "Một xíu", "tí xíu" and "một tẹo" all mean "một chút".
  const text = numbers(words).replace(/\b(?:1 )?(?:(?:chut|ti) )?(?:xiu|teo)(?: (?:xiu|teo))?\b/, "1 chut");
  const known = pageCommand(text, words) || playerSetting(text);
  if (known) return cmd(...known);
  const ep = text.match(/^(?:(?:chuyen|mo|qua) )?(?:sang )?tap (\d{1,4})$/);
  if (ep && Number(ep[1])) return cmd("CHANGE_EPISODE", { episode_number: Number(ep[1]) });
  const audio = text.match(/^(?:(?:chuyen|doi|mo) )?(?:sang )?(?:ban )?(vietsub|phu de|long tieng|thuyet minh)$/);
  if (audio) return cmd("CHANGE_AUDIO", { audio_type: audio[1] === "phu de" ? "vietsub" : audio[1].replace(" ", "-") });
  const place = text.match(/^(?:tua )?(?:ve |toi |den |quay lai )?(dau|giua|cuoi) phim$/);
  if (place) return cmd("SEEK_TO", { fraction: { dau: 0, giua: 0.5, cuoi: 0.9 }[place[1]] });
  // "phút 30" is a mark on the timeline, "30 phút" is a duration.
  const mark = text.match(/^(?:tua )?(?:(?:den|toi|ve|qua|quay lai) )?phut (?:thu )?(\d+)(?: giay (\d+)| (\d+) giay)?$/);
  if (mark && !text.startsWith("phut")) return cmd("SEEK_TO", { time: mark[1] * 60 + Number(mark[2] || mark[3] || 0) });
  const time = text.replace(/\bnua (?:tieng|gio)\b/, "30 phut")
    .match(/^(?:tua )?(lui |lai |tien |toi |qua |them |quay lai )?(?:(\d+) (?:tieng|gio)( ruoi)? ?)?(?:(\d+) phut( ruoi)? ?)?(?:(\d+) giay)?(?: dau)?$/);
  if (time && (text.startsWith("tua ") || time[1])) {
    const seconds = Number(time[2] || 0) * 3600 + (time[3] ? 1800 : 0) + Number(time[4] || 0) * 60 + (time[5] ? 30 : 0) + Number(time[6] || 0);
    if (seconds > 0) return cmd(text.endsWith(" dau") ? "SEEK_TO" : "SEEK",
      text.endsWith(" dau") ? { time: seconds } : { seconds: /lui|lai/.test(text) ? -seconds : seconds });
  }
  return null;
}

function statusReply(text, c) {
  if (!c) return;
  if (/\btap (may|bao nhieu)$/.test(text)) return "Bạn đang xem tập " + c.current_episode + ".";
  if (/tap cuoi (roi )?(a|chua|khong)$/.test(text))
    return c.current_episode >= c.total_episodes ? "Bạn đang ở tập cuối." : "Phim còn tập tiếp theo.";
  if (/con (bao lau|bao nhieu phut)/.test(text) && c.video_duration)
    return "Còn khoảng " + Math.ceil((c.video_duration - c.current_time) / 60) + " phút.";
}

async function execute({ action, payload = {} }, session, navigate, signal) {
  checkActive(signal);
  const name = action.slice("VOICE_CMD_".length);
  if (name === "NAVIGATE") {
    const url = placeUrl(payload);
    if (String(url).startsWith("/account") && !session.userId) throw Error("Bạn cần đăng nhập trước nhé.");
    navigate(url);
  } else if (name === "NAVIGATE_TO_WATCH" && /^[a-f\d]{24}$/i.test(payload.id)) {
    const params = new URLSearchParams();
    const target = Number(payload.ep || 1);
    if (payload.ep) params.set("ep", target);
    let audio = payload.audio || session.preferredAudio;
    if (audio || payload.ep) {
      const { fetchEpisodes } = await import("./movie.service");
      const episodes = await fetchEpisodes(payload.id);
      checkActive(signal);
      const variants = episodes.filter(ep => (getEpisodeNumber(ep) || 1) === target);
      if (!variants.length) throw Error("Phim chưa có tập đó.");
      if (!variants.some(ep => ep.audioType === audio)) {
        if (payload.audio && payload.resume == null) throw Error("Tập này chưa có bản tiếng đó.");
        audio = null;
      }
    }
    if (audio) params.set("audio", audio);
    navigate("/watch/" + payload.id + (params.size ? "?" + params : ""),
      { state: { resumeTime: payload.resume ?? null } });
    await waitForPlayer(p => p.context.movie_id === payload.id && p.context.current_episode === target &&
      (!audio || p.context.audio_type === audio), signal);
    session.recent = [payload.id, ...(session.recent || [])].slice(0, 8);
  } else if (name === "SCROLL") {
    await scrollPage(payload, signal);
  } else if (name === "PAGE") {
    turnPage(payload);
  } else if (name === "USE_PAGE") {
    return followPlan(payload, session, navigate, signal);
  } else if (name === "ACCOUNT") {
    showAccount(payload, session);
  } else if (name === "CONFIRM" && payload.kind === "BUY_EFFECT") {
    askFirst(session, payload.question, () => buyEffect(payload.effectId, session, signal));
  } else if (name === "DRAFT" || name === "CHOOSE") {
    session.pending = { ...payload, ...(name === "DRAFT" && { question: "Em đăng bình luận này nhé?" }), userId: session.userId, episode: playerState().context?.current_episode, path: window.location.href, until: Date.now() + 45000 };
  } else {
    if (session.sequence && ["SEEK", "SEEK_TO", "PLAY"].includes(name)) {
      const before = playerState().context;
      if (!before) throw Error("Bạn cần mở phim trước nhé.");
      await waitForPlayer(({ video, context }) => context.movie_id === before.movie_id &&
        context.current_episode === before.current_episode && video?.readyState >= 1, signal);
    }
    return control(name, payload, signal);
  }
}

// Waits for the user's yes before run() does something that cannot be taken back.
function askFirst(session, question, run) {
  session.pending = { run, question, userId: session.userId, path: window.location.href, until: Date.now() + 45000 };
}

// The account changed on the server, so what the page shows must follow.
function showAccount(fields, session) {
  if (Object.keys(fields).length) session.onAccount?.(fields);
  window.dispatchEvent(new CustomEvent("VOICE_CMD_REFRESH_DATA"));
}

async function buyEffect(effectId, session, signal) {
  const { default: service } = await import("./cursorEffect.service");
  checkActive(signal);
  const { remainingCoins } = await service.purchase(effectId);
  const { cursorEffectId } = await service.equip(effectId);
  showAccount({ cursorEffectId, ...(remainingCoins != null && { coin: remainingCoins }) }, session);
  return "Em đã mua và đổi con trỏ cho bạn rồi.";
}

const MAX_LOOKS = 2;

// Presses what the server planned. Where the page turned out differently, the server plans again from what is there now.
async function followPlan({ steps, look }, session, navigate, signal, agreed = false) {
  const { text, screen, done, looks } = session.plan;
  const result = await pressSteps(steps, screen, signal, { agreed });
  const pressed = [...done, ...result.done];
  if (result.ask) {
    session.plan = { ...session.plan, done: pressed };
    const question = result.question || "Bạn có chắc muốn bấm " + result.ask + " không?";
    // Once a message is sent the job is over: another look could write it a second time.
    askFirst(session, question, () => followPlan({ steps: result.rest, look: look && !result.question }, session, navigate, signal, true));
    return question;
  }
  if (!result.missing && !look) return;
  if (looks >= MAX_LOOKS) throw Error(result.missing ? "Em không thấy nút " + result.missing + " trên trang này." : "Em chưa làm xong được việc này.");
  return askServer(text, session, navigate, signal, { done: pressed, looks: looks + 1 });
}

// Folding turns both "đúng" (right) and "dừng" (stop) into "dung", so check that word with its accents.
const accepts = transcript => {
  const raw = transcript.normalize("NFC").toLowerCase().replace(/[.,!?]+/g, " ").replace(/\s+/g, " ").trim();
  return /^(?:(?:dạ|vâng|ừ) )?đúng(?: (?:rồi|vậy|thế|ạ|nhé|đấy|đó))*$/u.test(raw) ||
    /^(?:da )?(?:co|ok|oke|u|vang|phai|chinh xac|dong y|xac nhan|dang|gui)(?: (?:a|nhe|nha|roi|di|luon|dang))*$/.test(fold(raw));
};
// What the user may say to a list of films besides a number, yes or no.
const wantsOthers = text => /(?:\b(?:khac|nua)|\bcon (?:phim )?(?:gi|nao).*|\bkhong (?:co )?(?:thich|ung).*)(?: (?:di|nhe|nha|khong|a))*$/.test(text);
const filmHint = /(?:mới nhất|năm\s+\S+|(?:19|20)\d\d).*$/iu;
const isFilmHint = text => /^(?:(?:toi|minh|em|anh|muon|noi|mo|xem|chon|lay|cho|la|cai|phim|ban|phan|bo) )*(?:moi nhat|nam \S+|(?:19|20)\d\d)/.test(text);
const onlyYear = /^(?:(?:toi|minh|em|anh|muon|noi|mo|xem|chon|lay|cho|la|cai|phim|ban|phan|bo|nam|ra) )*((?:19|20)\d\d)(?: (?:di|nhe|nha|a|do|ay|thoi|luon))*$/;
const pointsAtList = /^(?:(?:toi|minh|em|anh|muon|cho|chon|lay|mo|xem|coi) )*(?:cai|bo|ban|phan|con) /;
const isNewRequest = text => /\b(?:mo|xem|coi|tim|phat|bat) \S+/.test(text);

function choiceAnswer(transcript, pending, session) {
  // "Không thích cái nào, bộ mới nhất đi": what comes after the refusal is the real request.
  const raw = transcript.replace(/^.*không (?:thích|ưng) (?:cái|phim|bộ) nào(?: hết| cả| trong (?:danh sách|số)(?: này| đó)?)*[\s,.]+(?=(?:mở|xem|coi|tìm|cho|lấy|tôi|mình|phim|bộ|bản|phần|năm|mới)\s)/iu, "")
    .replace(/^(?:(?:không|thôi|à|ừm)[\s,.]+)+(?=mở|xem|coi|tìm|cho|lấy|tôi muốn|mình muốn|phim|bộ|bản|phần|năm|mới)/iu, "");
  const text = fold(raw);
  const all = [...pending.choices, ...(pending.more || [])];
  const offer = (list, lead) => {
    session.pending = { ...pending, choices: list.slice(0, 3), more: list.slice(3), asked: false, until: Date.now() + 45000 };
    return { reply: lead + list.slice(0, 3).map(c => c.title).join(", ") + ". Bạn chọn phim thứ mấy?" };
  };
  if (wantsOthers(text)) {
    if (pending.more?.length) return offer(pending.more, "Còn ");
    session.askTitle = true;
    return { reply: "Hết danh sách rồi, bạn muốn xem phim nào?" };
  }
  const part = numbers(text.replace(/^(?:(?:mo|xem|chon|phim) )+/, ""));
  const named = part.includes(" ") ? all.filter(c => c.title && numbers(fold(c.title)).includes(part)) : [];
  if (named.length === 1) return { choice: named[0] };
  if (named.length && named.length < all.length) return offer(named, "Có ");
  const year = text.match(onlyYear)?.[1];
  const inYear = year ? all.filter(c => c.title?.endsWith(" " + year)) : [];
  if (inYear.length === 1) return { choice: inYear[0] };
  if (inYear.length) return offer(inYear, "Có ");
  const hint = raw.match(filmHint);
  const refined = hint && pending.query && { request: "Mở phim " + pending.query + " " + hint[0] };
  if (refined && isFilmHint(text)) return refined;
  // "Xem cái có chiếc cốc" points at the list, "mở phim Doraemon" does not.
  if (isNewRequest(text) && !pointsAtList.test(text)) return { request: raw };
  return refined && isFilmHint(text.replace(fold(pending.query) + " ", "")) ? refined : {};
}

// What the rules cannot read, such as "cái có chiếc cốc", goes to the LLM together with the whole list.
async function askWhichFilm(transcript, films, signal) {
  try {
    const { data } = await http.post("/ai/command", {
      transcript, context: { choices: films.map(({ title }) => ({ title })) },
    }, { signal, timeout: 15000, meta: { requiresAuth: true } });
    return films[data.choice - 1];
  } catch {
    checkActive(signal);
  }
}

const declines = text => /^(?:da )?(?:khong|huy|thoi|bo qua|dung)(?: |$)/.test(text);

async function postComment(pending, session, signal) {
  if (!session.userId || !pending.content) return "Đã hủy bình luận.";
  const { default: service } = await import("./movie.service");
  checkActive(signal);
  const c = playerState().context;
  if (pending.userId !== session.userId || pending.path !== window.location.href || pending.until < Date.now() ||
      c?.movie_id !== pending.movieId || c?.current_episode !== pending.episode) return "Đã hủy bình luận.";
  await service.postComment(pending.movieId, { content: pending.content, episodeId: c.current_episode });
  window.dispatchEvent(new CustomEvent("VOICE_CMD_REFRESH_DATA"));
  return "Đã đăng bình luận.";
}

// A bare yes or no is settled here at once. People agree and refuse in countless other ways, so the LLM reads those.
// It only says which of the two it is: what gets done was fixed when Timi asked.
const refuses = text => /^(?:da )?(?:khong|thoi|huy|bo qua|dung)(?: (?:a|em|di|nhe|nha|dau|can|roi))*$/.test(text);

async function answerQuestion(transcript, pending, session, navigate, signal) {
  const settle = async answer => {
    if (answer === "UNCLEAR" && !pending.asked) {
      session.pending = { ...pending, asked: true, until: Date.now() + 45000 };
      return "Em chưa nghe rõ. " + pending.question;
    }
    if (answer !== "YES" || pending.userId !== session.userId) return pending.content ? "Đã hủy bình luận." : "Dạ, em không làm nữa.";
    return (await (pending.run ? pending.run() : postComment(pending, session, signal))) || "Dạ được ạ!";
  };
  if (accepts(transcript)) return settle("YES");
  if (refuses(fold(transcript))) return settle("NO");
  if (quickCommand(transcript)) return single(transcript, session, navigate, signal);
  return askServer(transcript, session, navigate, signal, { question: pending.question, settle });
}

async function confirm(transcript, session, navigate, signal) {
  const pending = session.pending;
  session.pending = null;
  if (pending.path !== window.location.href || pending.until < Date.now()) return "Yêu cầu đã hết hạn.";
  const text = fold(transcript);
  const yes = accepts(transcript);
  if (!pending.choices) return answerQuestion(transcript, pending, session, navigate, signal);
  const n = selectIndex(text);
  let choice = pending.choices[yes && pending.choices.length === 1 ? 0 : n];
  if (!choice) {
    const answer = choiceAnswer(transcript, pending, session);
    if (answer.reply) return answer.reply;
    if (answer.request) return single(answer.request, session, navigate, signal);
    choice = answer.choice;
  }
  if (!choice && !declines(text)) {
    choice = await askWhichFilm(transcript, [...pending.choices, ...(pending.more || [])], signal);
    checkActive(signal);
    if (!choice && isNewRequest(text)) return single(transcript, session, navigate, signal);
  }
  if (!choice) {
    if (pending.asked || declines(text)) return "Đã hủy chọn phim.";
    session.pending = { ...pending, asked: true, until: Date.now() + 30000 };
    return pending.choices.length === 1 ? "Em chưa nghe rõ, bạn có mở phim này không?" : "Em chưa nghe rõ, bạn chọn phim thứ mấy?";
  }
  await execute(cmd("NAVIGATE_TO_WATCH", choice), session, navigate, signal);
  return "Đã mở phim.";
}

export function selectIndex(text) {
  const match = numbers(text.replace(/\b(?:thu nhat|dau tien)\b/, "thu 1")).match(/^(?:(?:mo|xem|chon) )?(?:phim |bo )?(?:thu |so )?(\d{1,2})(?: di)?$/);
  return match ? Number(match[1]) - 1 : -1;
}

// "Mở đi", "có, mở phim đó cho tôi": words that name no film of their own.
const opensOffer = text => /^(?:(?:co|u|uh|um|ok|oke|okay|duoc|dung|vang|da|roi|muon|hay) )*(?:mo|xem|coi|bat|phat|chieu)(?: (?:phim|bo|no|do|nay|ay|len|luon|ngay|giup|cho|toi|minh|em|anh|di|nhe|nha|a))*$/.test(text);

// The one film Timi has just named. Without an ongoing talk, "mở đi" means the film on the page if there is one.
function takeOffer(text, session) {
  const { offer } = session;
  if (!offer || offer.until < Date.now() || !(session.followUp || !playerState().video)) return;
  const meant = opensOffer(fold(text)) || (session.followUp && accepts(text));
  return meant ? offer : undefined;
}

async function single(text, session, navigate, signal) {
  const normalized = fold(text);
  const offer = takeOffer(text, session);
  session.offer = null;
  if (offer) {
    await execute(cmd("NAVIGATE_TO_WATCH", { id: offer.id }), session, navigate, signal);
    session.chat = false;
    return "Em mở phim " + offer.title + ".";
  }
  const index = selectIndex(normalized);
  if (session.choices?.length && index >= 0 && session.choiceUntil > Date.now()) {
    const choice = session.choices[index];
    if (!choice) throw Error("Số thứ tự này chưa có trong danh sách.");
    await execute(cmd("NAVIGATE_TO_WATCH", choice), session, navigate, signal);
    session.choices = [];
    session.chat = false;
    return "Đã mở phim.";
  }
  const comment = isComment(normalized);
  const { context } = playerState();
  const question = !comment && statusReply(normalized, context?.movie_id && context);
  if (question) return question;
  if (normalized === "xem phim" || normalized === "mo phim") {
    session.askTitle = true;
    return "Bạn muốn xem phim nào?";
  }
  const quick = quickCommand(text);
  if (quick) return (await execute(quick, session, navigate, signal)) || "Dạ được ạ!";
  return askServer(text, session, navigate, signal);
}

// Sends a sentence, and keeps the lines of its answer until somebody wants to hear them.
// A slow answer arrives in lines: a word to wait, its first sentence, and last the whole result.
function send(text, session, signal, { early = false, done, question } = {}) {
  const screen = readScreen();
  const request = { text, screen, path: window.location.href, lines: [] };
  const onDownloadProgress = ({ event }) => {
    request.lines = String(event?.target?.responseText || "").split("\n").slice(0, -1);
    request.onLines?.();
  };
  request.answer = http.post("/ai/command", {
    transcript: text, history: session.history, stream: true,
    context: { ...pageContext(session), screen: screen?.sent, ...(done?.length && { done }), ...(question && { question }), ...(early && { early }) },
  }, { signal, timeout: 30000, meta: { requiresAuth: true }, onDownloadProgress })
    .then(({ data }) => (typeof data === "string" ? JSON.parse(data.split("\n").pop()) : data));
  return request;
}

const pageContext = session => ({
  current_path: window.location.pathname, ...playerState().context, recent_ids: session.recent,
  chat_followup: session.chat && session.followUp, shown_ids: session.shown,
});

const sameWords = (a, b) => [a, b].map(text => text.normalize("NFC").toLowerCase().replace(/[.,!?]+/g, " ").replace(/\s+/g, " ").trim())
  .every((text, i, all) => text === all[0]);
const MAX_EARLY = 2; // requests per sentence

export function dropEarly(session) {
  session.early?.cancel();
  session.early = null;
  session.earlyCount = 0;
}

/** The user has paused, so this may be the whole sentence: ask now, act on it only once it surely is. */
export function startEarly(text, session, signal) {
  if (session.early && sameWords(session.early.text, text)) return;
  session.early?.cancel();
  session.early = null;
  const normalized = fold(text);
  if (session.pending || session.askTitle || !normalized.includes(" ") || (session.earlyCount || 0) >= MAX_EARLY || isComment(normalized) ||
    isGoodbye(text) || negative(text) || splitCommands(text).length !== 1 || takeOffer(text, session) || selectIndex(normalized) >= 0 ||
    quickCommand(text) || /^(?:xem|mo) phim$/.test(normalized) || statusReply(normalized, playerState().context)) return;
  session.earlyCount = (session.earlyCount || 0) + 1;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.addEventListener("abort", cancel, { once: true });
  const request = send(text, session, controller.signal, { early: true });
  // Nobody may be waiting for it yet, or ever.
  request.answer = request.answer.catch(() => null).finally(() => signal.removeEventListener("abort", cancel));
  session.early = Object.assign(request, { cancel });
}

// The request sent ahead for these very words, if the page is still the same one.
function takeEarly(text, session) {
  const { early } = session;
  const fits = early && sameWords(early.text, text) && early.path === window.location.href;
  if (fits) session.early = null;
  dropEarly(session);
  return fits ? early : null;
}

async function askServer(text, session, navigate, signal, { done = [], looks = 0, question, settle } = {}) {
  let request = (!done.length && takeEarly(text, session)) || send(text, session, signal, { done, question });
  const { path } = request;
  let seen = 0;
  const hear = from => () => {
    if (signal.aborted || session.sequence || window.location.href !== path) return;
    for (const line of from.lines.slice(seen)) {
      const { wait, say } = JSON.parse(line);
      if (wait) session.onWait?.(wait);
      if (say) session.onSay?.(say);
    }
    seen = from.lines.length;
  };
  const listenTo = from => {
    from.onLines = hear(from);
    from.onLines();
    return from.answer;
  };
  let data = await listenTo(request);
  checkActive(signal);
  // It failed, or the server would have had to change something before the sentence was sure.
  if (!data || data.again) {
    seen = 0;
    request = send(text, session, signal, { done, question });
    data = await listenTo(request);
  }
  session.plan = { text, screen: request.screen, done, looks };
  checkActive(signal);
  if (window.location.href !== path) throw Error("Đã đổi trang, em hủy lệnh vừa rồi.");
  if (data.answer && settle) return settle(data.answer);
  session.preferredAudio = data.preferredAudio || session.preferredAudio;
  session.chat = !!data.chat;
  if (data.movies?.length) {
    session.choices = data.movies;
    session.choiceUntil = Date.now() + 120000;
    if (data.movies.length === 1 && !data.commands?.length) session.offer = { ...data.movies[0], until: session.choiceUntil };
    session.shown = [...(session.shown || []), ...data.movies.map(m => m.id)].slice(-30);
  }
  if (!data.success && session.sequence) throw Error(data.reply);
  let reply = data.reply;
  if (data.commands?.length > 1) session.sequence = true;
  for (const item of data.commands || []) {
    reply = (await execute(item, session, navigate, signal)) || reply;
    if (session.pending) break;
  }
  return reply;
}

export function splitCommands(text) {
  if (isComment(fold(text))) return [text];
  // Split only before another control to preserve film titles containing "và".
  return text.split(/(?:[,;]\s*(?:(?:rồi|sau đó|và)\s+)?|\s+(?:rồi|sau đó|và|tiếp đến)\s+)(?=(?:chuyển|đổi|tua|tăng|giảm|tắt|bật|dừng|phát|mở toàn|toàn màn|cuộn|kéo|thoát|chỉnh)\s)/iu)
    .map(s => s.trim()).filter(Boolean);
}

export const isGoodbye = text =>
  /^(?:thoi|huy|thoi nhe|khong|bo qua|dung lai timi|xong roi|c[au]m on(?: (?:em|timi|ban))?(?: (?:nhe|nha|nhieu))?)$/.test(fold(text));

// Short enough to be ordinary film dialogue, unlike "dừng phim" or "tua tới 10 giây".
const everyday = /^(?:khoan da|im lang|xem|mo|bat|phat)$/;
export function isControl(text) {
  const parts = splitCommands(text);
  return parts.length > 0 && parts.every(part => {
    const quick = quickCommand(part);
    return quick && !["VOICE_CMD_NAVIGATE", "VOICE_CMD_PAGE"].includes(quick.action) && !everyday.test(fold(part));
  });
}

// The film itself shows that these worked, so a chime is enough. Anything else is worth saying.
const { ERROR, ...confirmations } = replies;
const done = new Set([...Object.values(confirmations), "Dạ được ạ!", "Đã đổi bản tiếng."]);
export const isDone = reply => done.has(reply) || /^Đã chuyển sang tập \d+\.$/.test(reply);

export async function runCommand(text, session, navigate, signal) {
  const normalized = fold(text);
  if (session.pending) return confirm(session.pending.choices && negative(text) ? "hủy" : text, session, navigate, signal);
  if (isGoodbye(text)) {
    session.chat = false;
    return "Dạ, em dừng ở đây.";
  }
  if (!isComment(normalized) && negative(text)) return "Dạ, em giữ nguyên.";
  if (session.askTitle && session.followUp && !/^(?:mo|xem|tim|bat|phat|binh luan|comment) /u.test(normalized) &&
      !quickCommand(text)) text = "Mở phim " + text;
  session.askTitle = false;
  const parts = splitCommands(text);
  if (parts.length > 6) return "Bạn chia thành ít lệnh hơn nhé.";
  session.sequence = parts.length > 1;
  let reply;
  for (const part of parts) {
    checkActive(signal);
    reply = await single(part, session, navigate, signal);
    if (session.pending || reply?.endsWith("?")) break;
  }
  return reply;
}
