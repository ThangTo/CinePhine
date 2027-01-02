import { COUNTRY_CATEGORIES, GENRE_CATEGORIES } from "components/header/constants";
import { checkActive } from "./timiSpeech";

const fold = text => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").trim();
const account = tab => "/account?tabs=" + tab;
const places = {
  HOME: "/", SEARCH: "/search", FILTER: "/filter", PREMIUM: "/premium", RECHARGE: "/recharge", PROFILE: "/account",
  FAVORITES: account("favorites"), WATCHLIST: account("watchlist"), CONTINUE: account("continue-watching"),
  NOTIFICATIONS: account("notifications"), QUESTS: account("quests"), STREAK: account("streak"),
  EFFECTS: account("effects"), COINS: account("coin-history"), BACK: -1,
};
const categories = new Map([
  ...[...GENRE_CATEGORIES, ...COUNTRY_CATEGORIES].map(c => [fold(c.label), c.href]),
  ["phim le", "/type/phim-le"], ["le", "/type/phim-le"], ["phim bo", "/type/phim-bo"], ["bo", "/type/phim-bo"],
  // The filler word "đi" at the end is removed before this, and "dị" looks the same.
  ["kinh", "/genre/kinh-di"], ["tv shows", "/type/tvshows"], ["tv show", "/type/tvshows"],
]);

const named = [
  [/^(?:yeu thich|da thich|thich)$/, "FAVORITES"],
  [/^(?:xem sau|se xem)$/, "WATCHLIST"],
  [/^(?:lich su(?: xem)?|(?:dang )?xem do|dang xem(?: do)?|da xem)$/, "CONTINUE"],
  [/^thong bao$/, "NOTIFICATIONS"], [/^nhiem vu$/, "QUESTS"], [/^chuoi xem$/, "STREAK"], [/^hieu ung$/, "EFFECTS"],
  [/^lich su (?:coin|xu)$/, "COINS"], [/^(?:goi )?premium$/, "PREMIUM"], [/^nap (?:coin|xu|tien)$/, "RECHARGE"],
  [/^bo loc$/, "FILTER"], [/^tim kiem$/, "SEARCH"], [/^chu$/, "HOME"], [/^(?:ca nhan|ho so|tai khoan)$/, "PROFILE"],
];

// "Khung phim", but not "khung phim mới cập nhật". Other ways to say it are left to the server.
// "Nằm" arrives as 5, like "năm".
const playerFrame = /\b(?:trinh phat|(?:khung|man hinh)(?: (?:xem|chieu|phat|hinh))* (?:phim|video))(?= (?:vua|5|vao|ra|o|cho|can|len|xuong)\b|$)/;
function scroll(text) {
  const verb = /^(?:cuon|keo|luot|truot|scroll)\b/.test(text);
  if (verb && playerFrame.test(text)) return { to: "PLAYER" };
  if (/\b(?:phim|phut|giay|tap \d+)\b/.test(text)) return;
  const go = "(?:(?:cuon|keo|luot|truot|scroll|di|nhay|xem|mo|xuong|len|ve|toi|den|qua) )+";
  const section = text.match(new RegExp("^" + go + "(?:phan |muc |cho |khu )?(binh luan|danh sach tap|chon tap)$"));
  if (section) return { to: section[1] === "binh luan" ? "COMMENTS" : "EPISODES" };
  const page = "(?: (?:cua )?(?:trang|web))*$";
  if (verb || /^(?:di|nhay|xuong|len|ve|toi|den)\b/.test(text)) {
    if (/\blen\b.*\bhet\b/.test(text) || new RegExp("\\b(?:tren cung|dau" + (verb ? "" : " trang") + ")" + page).test(text)) return { to: "TOP" };
    if (new RegExp("\\b(?:duoi cung|day trang|cuoi cung|(?:cuoi|het)" + (verb ? "" : " trang") + ")" + page).test(text)) return { to: "BOTTOM" };
    if (/\bgiua trang(?: web)?$/.test(text)) return { to: "MIDDLE" };
  }
  const step = text.match(/^(?:cuon|keo|luot|truot|scroll)(?: trang)? (len|xuong)(?: (?:tiep|nua|them|tren|duoi))*(?: (1 chut|1 ti|chut|it|nhieu(?: hon)?|manh))?(?: nua)?$/);
  if (!step) return;
  const amount = step[2] && (/^(?:nhieu|manh)/.test(step[2]) ? "LARGE" : "SMALL");
  return { direction: step[1] === "len" ? "UP" : "DOWN", ...(amount && { amount }) };
}

// "Kéo tới cuối phim" and "cuộn xuống phần 2" are not about a heading on the page.
const notHeading = /\b(?:phut|giay|tap \d+|man hinh)\b|^(?:(?:phim|doan|phan|trang|web|dau|cuoi|giua|gan|het|tiep|theo|nua|them|chut|ti|it|nhieu|manh|hon|tren|duoi|cung|cua|\d+)(?: |$))+$/;
function heading(text) {
  const name = (text.match(/^(?:cuon|keo|luot|truot|scroll)(?: trang)?(?: (?:xuong|len|toi|den|ve|qua))+(?: duoi| tren)?(?: (?:cho|phan|muc|khu|hang|danh sach))* (.+)$/) ||
    text.match(/^(?:(?:di|nhay|xuong|len|ve|toi|den|qua) )+(?:(?:duoi|tren) )?(?:cho|phan|muc|khu|hang) (.+)$/) ||
    text.match(/^(?:xem|coi) (?:cai )?muc ((?:phim|top) .+)$/))?.[1].replace(/ (?:o )?(?:phia |ben )?(?:duoi|tren)$/, "");
  // Without one of these words it may be how far to go, which the server understands better than a guess here.
  const isNamed = /\b(?:phan|muc|khu|hang|danh sach|phim|top|xem|goi y|de xuat)\b/.test(text);
  return name && isNamed && !notHeading.test(name) ? ["SCROLL", { section: name }] : null;
}

// Both are folded and without fillers, and text has its numbers in digits. Names need the words: "tam ly" is not "8 ly".
export function pageCommand(text, words) {
  const moved = scroll(text);
  if (moved) return ["SCROLL", moved];
  if (/^(?:quay lai|quay ve|tro lai|tro ve|ve|lui lai) trang truoc(?: do)?$/.test(text)) return ["NAVIGATE", { destination: "BACK" }];
  const turn = text.match(/^(?:(?:chuyen|qua|sang|mo|den|toi) )*trang (?:(sau|tiep|tiep theo|ke tiep|ke)|(truoc)|(?:so |thu )?(\d{1,4}))$/);
  if (turn) return ["PAGE", turn[3] ? { number: Number(turn[3]) } : { step: turn[1] ? 1 : -1 }];

  const wanted = words.match(/^tim (?:kiem )?(?:cac |nhung )?(?:bo )?phim (.+?)(?: (?:hay|moi|nhat|nao do))*$/);
  if (wanted && categories.has(wanted[1])) return ["NAVIGATE", { destination: "CATEGORY", category: wanted[1] }];

  const place = words.match(/^(?:(?:mo|vao|ve|xem|den|toi|qua|sang|chuyen|di) )*((?:(?:trang|muc|tab|phan|danh sach|the loai|quoc gia|cac|nhung|phim|bo phim) )*)(.+?)(?: phim)?(?: cua (?:toi|minh|em|anh))?$/);
  if (!place || (place[0] === place[2] && !/^(?:thong bao|tai khoan)$/.test(words))) return heading(text);
  const [, marks, name] = place;
  const known = !/the loai|quoc gia/.test(marks) && named.find(([pattern]) => pattern.test(name));
  // "Xem do" and "thich" are ordinary words, so they need "trang", "phim" or a longer name.
  if (known && (marks || name.includes(" ") || name === "premium")) return ["NAVIGATE", { destination: known[1] }];
  // "Mở phim Cổ Tích" may be a title, so a category needs more than "phim".
  const category = marks.replace("bo phim ", "").replace("phim ", "") && (categories.has("phim " + name) ? "phim " + name : name);
  return category && categories.has(category) ? ["NAVIGATE", { destination: "CATEGORY", category }] : heading(text);
}

export function placeUrl({ destination, search_query: query, category }) {
  const url = destination === "CATEGORY" ? categories.get(fold(category || "").replace(/^(?:the loai|quoc gia) /, "")) : places[destination];
  if (!url) throw Error("Em chưa tìm thấy trang đó.");
  return destination === "SEARCH" && query ? url + "?q=" + encodeURIComponent(query) : url;
}

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const sections = {
  COMMENTS: [".comments-section", "phần bình luận"],
  EPISODES: [".episodes-section", "danh sách tập"],
};

// Sections load as they come into view and move the rest of the page, so keep steering until step() says it is there.
// The user's own scrolling always wins.
async function steer(step, signal, time) {
  let taken = false;
  const take = () => { taken = true; };
  const events = ["wheel", "touchstart", "keydown"];
  events.forEach(name => window.addEventListener(name, take, { passive: true }));
  try {
    const deadline = Date.now() + time;
    while (!taken && Date.now() < deadline) {
      checkActive(signal);
      if (step()) break;
      await pause(150);
    }
  } finally { events.forEach(name => window.removeEventListener(name, take)); }
  return taken;
}

const pageEnd = () => document.documentElement.scrollHeight - window.innerHeight;

// Moves to where target() says, again whenever that changes, until it has stayed put.
function follow(target, signal) {
  let goal, still = 0;
  return steer(() => {
    const next = target();
    still = next === goal && Math.abs(window.scrollY - Math.min(next, pageEnd())) <= 2 ? still + 1 : 0;
    if (next !== goal) window.scrollTo({ top: goal = next, behavior: "smooth" });
    return still >= 3;
  }, signal, 8000);
}

// What people call a section when they do not read out its heading.
const alsoCalled = [[/\b(?:hot|xu huong|trending|noi bat)\b/g, "thinh hanh"], [/\bbang xep hang\b/g, "nguoi xem hang dau"],
  [/\b(?:de xuat|goi y)\b/g, "co the ban se thich"], [/\b(?:xem do|dang xem)\b/g, "xem tiep"],
  [/\b(?:(?:moi|vua) (?:ra mat|ra|len|them|phat hanh|dang)|moi nhat)\b/g, "moi cap nhat"]];
const filler = /^(?:phim|bo|cac|nhung|may|mot|1|cai|cua|toi|minh|dang|o|kia|do|nhat|hien|tai|bay|gio|gan|day|nay|danh|sach)$/;
const wordsOf = text => fold(text).split(/[^a-z\d]+/).filter(Boolean);

// The heading with the most of the spoken words, and how many of them it has (0 to 1).
function findHeading(name) {
  const said = [...new Set(wordsOf(alsoCalled.reduce((text, [pattern, word]) => text.replace(pattern, word), fold(name))))];
  const wanted = said.some(word => !filler.test(word)) ? said.filter(word => !filler.test(word)) : said;
  let best = { score: 0 };
  for (const el of document.querySelectorAll("h1, h2, h3")) {
    // A film's own name on its card is not a section.
    if (!el.getClientRects().length || el.closest("a, button, [data-movie-id]")) continue;
    const has = new Set(wordsOf(el.textContent));
    const score = wanted.filter(word => has.has(word)).length / wanted.length;
    if (score > best.score) best = { el, score };
  }
  return best;
}

// The header covers the top of the screen, so the middle is that of the part below it, if the player fits there.
function playerTop() {
  const player = [...document.querySelectorAll(".watch-player")].find(el => el.getClientRects().length);
  if (!player) throw Error("Trang này không có khung phim.");
  const { top, height } = player.getBoundingClientRect();
  const header = document.querySelector("header")?.getBoundingClientRect().bottom || 0;
  const free = window.innerHeight - header - height;
  const above = free >= 0 ? header + free / 2 : (window.innerHeight - height) / 2;
  return Math.max(0, Math.round(top + window.scrollY - above));
}

async function scrollToHeading(name, signal) {
  const start = window.scrollY;
  let found = findHeading(name);
  // Not loaded yet: stop at each section LazySection still holds back until it appears.
  let idle = 0;
  const taken = found.score < 1 && await steer(() => {
    found = findHeading(name);
    if (found.score === 1) return true;
    const waiting = document.querySelector("[data-lazy]");
    waiting?.scrollIntoView({ block: "center" });
    idle = waiting ? 0 : idle + 1;
    return idle > 4;
  }, signal, 12000);
  if (taken) return;
  if (found.score < 0.6) {
    window.scrollTo({ top: start, behavior: "smooth" });
    throw Error("Em không thấy mục đó trên trang này.");
  }
  await follow(() => Math.max(0, Math.round(found.el.getBoundingClientRect().top + window.scrollY - 100)), signal);
}

export async function scrollPage({ to, direction, amount, section }, signal) {
  if (section) return scrollToHeading(section, signal);
  if (to === "BOTTOM") return follow(pageEnd, signal);
  if (to === "PLAYER") return follow(playerTop, signal);
  if (to === "TOP") return window.scrollTo({ top: 0, behavior: "smooth" });
  if (to === "MIDDLE")
    return window.scrollTo({ top: (document.documentElement.scrollHeight - window.innerHeight) / 2, behavior: "smooth" });
  if (sections[to]) {
    const [selector, name] = sections[to];
    // Desktop and mobile layouts both exist in the page, only one is shown.
    const shown = [...document.querySelectorAll(selector)].find(el => el.getClientRects().length);
    if (!shown) throw Error("Trang này không có " + name + ".");
    return window.scrollTo({ top: shown.getBoundingClientRect().top + window.scrollY - 100, behavior: "smooth" });
  }
  const screens = { SMALL: 0.3, LARGE: 1.8 }[amount] || 0.7;
  window.scrollBy({ top: window.innerHeight * (direction === "UP" ? -screens : screens), behavior: "smooth" });
}

export function turnPage({ step, number }) {
  const next = document.querySelector('button[aria-label="Trang sau"]');
  const previous = document.querySelector('button[aria-label="Trang trước"]');
  if (!next || !previous) throw Error("Trang này không có nhiều trang để chuyển.");
  if (number) {
    const input = next.parentElement.querySelector("input");
    // React only notices a change made through the native setter.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(number));
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    return;
  }
  const button = step > 0 ? next : previous;
  if (button.disabled) throw Error(step > 0 ? "Đây là trang cuối rồi." : "Đây là trang đầu rồi.");
  button.click();
}
