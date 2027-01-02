import { checkActive } from "./timiSpeech";

// What a user can see and press right now, by name, and pressing it for them. The server plans with the names,
// every press is checked again here.
const CONTROLS = "button, a[href], input, select, textarea, [role=button], [role=tab], [role=switch], [role=menuitem], [role=option]";
const NOT_TYPED = ["password", "file", "hidden"];
const MAX_CONTROLS = 90;
const MAX_NAME = 50;
const APPEARS = 3000; // ms, for a control an earlier step brings up
const SETTLE = 250;
const YIELD = "Em dừng lại để bạn tự thao tác nhé.";
const KEY = 45; // ms between two letters
const MAX_TYPING = 2500; // ms, however long the text
const LETTERS = ["text", "search", "email", "tel", "url", "number", "textarea"];
const TAKEN = 40; // px the user's own mouse travels before Timi lets go

const plain = text => String(text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")
  .replace(/[^a-z\d]+/g, " ").trim();
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

const isShown = el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
const isInView = ({ top, bottom, left, right }) => bottom > 0 && top < window.innerHeight && right > 0 && left < window.innerWidth;

// Something else lies on top, such as an open dialog. Off screen nothing can tell, so those stay.
function isCovered(el) {
  const box = el.getBoundingClientRect();
  if (!isInView(box) || !document.elementFromPoint) return false;
  const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return Boolean(top) && !el.contains(top) && !top.contains(el);
}

// innerText keeps apart what sits on separate lines; jsdom has only textContent.
const textOf = el => el.innerText ?? el.textContent;

function nameOf(el) {
  const icon = el.querySelector("i[class*='fa-']")?.className.match(/\bfa-(?!solid|regular|brands|light|fw)([a-z-]+)/)?.[1];
  const words = [el.getAttribute("aria-label"), el.labels?.[0]?.textContent, el.tagName === "SELECT" ? "" : textOf(el), el.title, el.placeholder,
    el.querySelector("img")?.alt, icon?.replace(/-/g, " ")].find(text => text?.trim()) || "";
  return words.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
}

const isOn = el => ["aria-pressed", "aria-selected", "aria-checked"].some(name => el.getAttribute(name) === "true") || el.checked === true;

function controls() {
  return [...document.querySelectorAll(CONTROLS)].filter(el => !el.disabled && !NOT_TYPED.includes(el.type) &&
    // Films have tools of their own, and their cards would fill the whole list.
    !el.closest("[data-movie-id], [aria-hidden=true]") && !/^\/(?:movie|watch)\//.test(el.getAttribute("href") || "") &&
    isShown(el) && nameOf(el) && !isCovered(el));
}

/** What goes to the server, and the elements the numbers in it stand for. Null where Timi must not act. */
export function readScreen() {
  if (window.location.pathname.startsWith("/admin")) return null;
  const all = controls();
  const near = all.filter(el => isInView(el.getBoundingClientRect()));
  const elements = [...near, ...all.filter(el => !near.includes(el))].slice(0, MAX_CONTROLS);
  const headings = [...document.querySelectorAll("h1, h2, h3, [data-lazy]")]
    .filter(el => !el.closest("a, button, [data-movie-id]") && (el.dataset.lazy || isShown(el)))
    .map(el => (el.dataset.lazy ?? el.textContent).replace(/\s+/g, " ").trim().slice(0, MAX_NAME)).filter(Boolean);
  return { elements, names: elements.map(nameOf),
    sent: { controls: elements.map(el => nameOf(el) + (isOn(el) ? " (đang bật)" : "")), headings: [...new Set(headings)].slice(0, 30) } };
}

// The same name first, then the shortest one that holds all the words.
function findByName(name) {
  const wanted = plain(name);
  if (!wanted) return undefined;
  const all = controls().map(el => [el, plain(nameOf(el))]);
  const exact = all.find(([, text]) => text === wanted);
  const close = all.filter(([, text]) => wanted.split(" ").every(word => text.split(" ").includes(word))).sort((a, b) => a[1].length - b[1].length);
  return (exact || close[0])?.[0];
}

async function locate({ control, name }, screen, signal) {
  const listed = control && screen?.elements[control - 1];
  if (listed?.isConnected && isShown(listed) && nameOf(listed) === screen.names[control - 1]) return listed;
  const wanted = control ? screen?.names[control - 1] || name : name;
  for (const end = Date.now() + APPEARS; ;) {
    const el = findByName(wanted);
    if (el || Date.now() > end) return el;
    await pause(120);
    checkActive(signal);
  }
}

// Money and passwords stay in the user's own hands.
const isOffLimits = (el, name) => /thanh toan|mat khau|password/.test(plain(name)) || /^\/(?:recharge|admin)/.test(window.location.pathname) ||
  Boolean(el.closest("form")?.querySelector("input[type=password]"));
// Accents matter: "Đăng" posts something, "Đang xem" does not.
const needsYes = name => /(?:^|\s)(?:mua|xóa|xoá|gỡ|gửi|đăng xuất|đăng bình luận|nâng cấp|báo cáo)(?=\s|$)|^đăng$/u.test(name.normalize("NFC").toLowerCase()) &&
  !/bộ lọc|tìm kiếm/u.test(name.normalize("NFC").toLowerCase());

function choose(el, text) {
  const option = [...el.options].find(({ text: label }) => plain(label) === plain(text)) || [...el.options].find(({ text: label }) => plain(label).includes(plain(text)));
  if (!option) throw Error("Em không thấy lựa chọn " + text + ".");
  setValue(el, HTMLSelectElement, option.value, "change");
}

// Letter by letter, as a person would. `check` throws when it must stop.
async function typeIn(el, { text = "", write }, check) {
  const fill = value => setValue(el, el.tagName === "TEXTAREA" ? HTMLTextAreaElement : HTMLInputElement, value, "input");
  el.focus();
  const before = write === "append" && el.value ? el.value.trimEnd() + " " : "";
  const letters = [...text.normalize("NFC")];
  // Half a date is no value at all, and some people ask for less motion.
  const atOnce = !LETTERS.includes(el.type) || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (!letters.length || atOnce) return fill(before + text);
  if (el.value !== before) fill(before);
  const delay = Math.min(KEY, MAX_TYPING / letters.length);
  const start = Date.now();
  for (let n = 0; n < letters.length && el.isConnected;) {
    await pause(delay);
    check();
    // By the clock, because a browser slows the timers of a tab in the background.
    n = Math.min(letters.length, Math.max(n + 1, Math.floor((Date.now() - start) / delay)));
    fill(before + letters.slice(0, n).join(""));
  }
}

const isSearch = (el, name) => ["search", "number"].includes(el.type) || /\b(?:tim|search)\b/.test(plain(name));

// A made-up key does not submit a form by itself, as a real one does.
function enterOn(el) {
  const keep = el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
  if (keep && el.form) el.form.requestSubmit();
  else if (keep && el.tagName === "TEXTAREA") throw Error("Em gõ xong rồi, bạn bấm gửi giúp em nhé.");
}

// React only notices a change made through the native setter.
export function setValue(el, { prototype }, value, event) {
  Object.getOwnPropertyDescriptor(prototype, "value").set.call(el, value);
  el.dispatchEvent(new Event(event, { bubbles: true }));
}

// The user's own mouse, wheel or keyboard always wins.
function watchUser() {
  let travelled = 0, taken = false;
  const moved = e => { if (e.isTrusted && (travelled += Math.abs(e.movementX) + Math.abs(e.movementY)) > TAKEN) taken = true; };
  const acted = e => { if (e.isTrusted) taken = true; };
  const events = [["mousemove", moved], ["wheel", acted], ["touchstart", acted], ["keydown", acted]];
  events.forEach(([name, run]) => window.addEventListener(name, run, { passive: true }));
  return { isTaken: () => taken, stop: () => events.forEach(([name, run]) => window.removeEventListener(name, run)) };
}

// Shows Timi's pointer, if there is one on the page, and returns how long it takes to get there.
function point(detail) {
  window.dispatchEvent(new CustomEvent("TIMI_POINTER", { detail }));
  return detail.time || 0;
}

/**
 * Follow the server's plan.
 * @returns {Promise<{done: string[], missing?: string, ask?: string, rest?: object[]}>}
 *   missing: a control that never showed up; ask: one that needs the user's yes before `rest` goes on, and `question` when it is not about a press
 */
export async function pressSteps(steps, screen, signal, { agreed = false } = {}) {
  const done = [];
  const user = watchUser();
  try {
    for (const [i, step] of steps.entries()) {
      const el = await locate(step, screen, signal);
      checkActive(signal);
      if (user.isTaken()) throw Error(YIELD);
      if (!el) return { done, missing: step.name };
      const name = nameOf(el);
      if (isOffLimits(el, name)) throw Error("Phần này liên quan tới tiền hoặc mật khẩu nên bạn tự làm giúp em nhé.");
      if (needsYes(name) && !(agreed && i === 0)) return { done, ask: name, rest: steps.slice(i) };
      if (!isInView(el.getBoundingClientRect())) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        await pause(SETTLE * 2);
      }
      const { left, top, width, height } = el.getBoundingClientRect();
      const isBox = /^(?:INPUT|TEXTAREA)$/.test(el.tagName) && (step.text || step.write || step.send);
      // In a box the pointer waits at the far end, out of the way of the words.
      await pause(point({ x: left + (isBox ? Math.max(width / 2, width - 40) : width / 2), y: top + height / 2 }));
      // The user may have taken over, or the page moved on, while the pointer was on its way.
      const check = () => {
        checkActive(signal);
        if (user.isTaken()) throw Error(YIELD);
      };
      check();
      if (!el.isConnected) return { done, missing: name };
      point({ press: true });
      if (isBox) {
        if (!step.send) await typeIn(el, step, check);
        if (!el.isConnected) return { done, missing: name };
        if (step.enter && !isSearch(el, name)) {
          return { done: [...done, name], ask: name, question: "Em gõ xong rồi, bạn có muốn gửi không?", rest: [{ name: step.name, control: step.control, send: true }, ...steps.slice(i + 1)] };
        }
        if (step.enter || step.send) enterOn(el);
      } else if (step.text && el.tagName === "SELECT") choose(el, step.text);
      else el.click();
      done.push(name);
      await pause(SETTLE);
      checkActive(signal);
    }
    return { done };
  } finally {
    user.stop();
    point({ end: true });
  }
}
