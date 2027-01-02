import { readScreen, pressSteps } from "../timiScreen";

const signal = new AbortController().signal;
const show = html => {
  document.body.innerHTML = html;
  window.history.pushState({}, "", "/");
};
const pressed = [];
beforeEach(() => {
  pressed.length = 0;
  Element.prototype.getClientRects = function () { return this.hidden ? [] : [{}]; };
  Element.prototype.scrollIntoView = jest.fn();
  Element.prototype.getBoundingClientRect = () => ({ top: 10, bottom: 20, left: 10, right: 20, width: 10, height: 10 });
});
const onPress = (selector, run = () => {}) => document.querySelector(selector).addEventListener("click", () => { pressed.push(selector); run(); });
const go = (steps, screen = readScreen(), options) => pressSteps(steps, screen, signal, options);

describe("what Timi sees", () => {
  test("controls by the name a user would use, without films, passwords or hidden ones", () => {
    show(`<h2>Diễn viên</h2><div data-lazy="Phim Mới Cập Nhật"></div><div data-lazy=""></div>
      <button aria-label="Chia sẻ"><i class="fa-solid fa-share"></i></button><button><i class="fa-solid fa-bookmark"></i></button>
      <button aria-pressed="true">Yêu thích</button><button hidden>Ẩn</button><button disabled>Tắt</button><button></button>
      <input placeholder="Tìm phim"><input type="password" placeholder="Mật khẩu">
      <a href="/watch/1">Mai</a><div data-movie-id="1"><button>Xem ngay</button></div><a href="/cast/1">Trấn Thành</a>`);
    expect(readScreen().sent).toEqual({ headings: ["Diễn viên", "Phim Mới Cập Nhật"],
      controls: ["Chia sẻ", "bookmark", "Yêu thích (đang bật)", "Tìm phim", "Trấn Thành"] });
  });

  test("nothing typed by the user and nothing of the admin pages leaves the browser", () => {
    show(`<input aria-label="Email" value="a@b.c">`);
    expect(JSON.stringify(readScreen().sent)).not.toContain("a@b.c");
    window.history.pushState({}, "", "/admin/users");
    expect(readScreen()).toBeNull();
  });
});

describe("what Timi presses", () => {
  test("a whole plan, including a button that only the first press brings up", async () => {
    show(`<button id="share">Chia sẻ</button><div id="menu"></div>`);
    onPress("#share", () => setTimeout(() => {
      document.querySelector("#menu").innerHTML = `<button id="copy">Sao chép liên kết phim</button>`;
      onPress("#copy");
    }, 200));
    expect(await go([{ control: 1, name: "Chia sẻ" }, { name: "sao chép liên kết" }])).toEqual({ done: ["Chia sẻ", "Sao chép liên kết phim"] });
    expect(pressed).toEqual(["#share", "#copy"]);
  });

  test("a number whose button has changed meanwhile is looked up by name, or given up", async () => {
    show(`<button id="a">Phụ đề</button>`);
    const screen = readScreen();
    show(`<button id="x">Xem thêm</button><button id="b">Phụ đề</button>`);
    onPress("#x"); onPress("#b");
    await go([{ control: 1, name: "Phụ đề" }], screen);
    expect(pressed).toEqual(["#b"]);
    expect(await go([{ name: "Không có" }])).toEqual({ done: [], missing: "Không có" });
  }, 8000);

  test("typing reaches React's listeners, and a list takes the option by its words", async () => {
    show(`<input aria-label="Tìm phim"><select aria-label="Sắp xếp"><option value="1">Mới nhất</option><option value="2">Điểm cao</option></select>`);
    const heard = jest.fn(), entered = jest.fn();
    document.querySelector("input").addEventListener("input", heard);
    document.querySelector("input").addEventListener("keydown", e => entered(e.key));
    await go([{ control: 1, name: "Tìm phim", text: "Mai", enter: true }, { control: 2, name: "Sắp xếp", text: "điểm cao" }]);
    expect([document.querySelector("input").value, document.querySelector("select").value]).toEqual(["Mai", "2"]);
    expect(heard).toHaveBeenCalled();
    expect(entered).toHaveBeenCalledWith("Enter");
  });

  const box = (html, listen = () => {}) => {
    show(html);
    const el = document.querySelector("input, textarea"), seen = [];
    el.addEventListener("input", () => { seen.push(el.value); listen(el); });
    return { el, seen };
  };

  test("words appear letter by letter, in a time that a long sentence does not stretch", async () => {
    const { seen } = box(`<input aria-label="Tìm phim">`);
    await go([{ control: 1, name: "Tìm phim", text: "Mắt" }]);
    expect(seen).toEqual(["M", "Mắ", "Mắt"]);
    const long = box(`<textarea aria-label="Tin nhắn"></textarea>`);
    const before = Date.now();
    await go([{ control: 1, name: "Tin nhắn", text: "a".repeat(200) }]);
    expect(long.el.value).toHaveLength(200);
    expect(long.seen.length).toBeGreaterThan(20);
    expect(Date.now() - before).toBeLessThan(4000);
  }, 8000);

  test("old words are replaced, kept or cleared as asked", async () => {
    const { el } = box(`<input aria-label="Tìm phim" value="Mai">`);
    await go([{ control: 1, name: "Tìm phim", text: "Lật", write: "append" }]);
    expect(el.value).toBe("Mai Lật");
    await go([{ control: 1, name: "Tìm phim", text: "Bố" }]);
    expect(el.value).toBe("Bố");
    await go([{ control: 1, name: "Tìm phim", write: "clear" }]);
    expect(el.value).toBe("");
  });

  test("typing stops when the user takes over, Timi is switched off or the box goes away", async () => {
    // Only the browser can make a trusted event, so hand one to the listener itself.
    const listening = jest.spyOn(window, "addEventListener");
    const key = () => listening.mock.calls.filter(([name]) => name === "keydown").pop()[1]({ isTrusted: true });
    const taken = box(`<input aria-label="Tìm phim">`, ({ value }) => value.length === 2 && key());
    await expect(go([{ control: 1, name: "Tìm phim", text: "Mai Mai", enter: true }])).rejects.toThrow("tự thao tác");
    expect(taken.el.value).toBe("Ma");
    listening.mockRestore();
    const off = new AbortController();
    const stopped = box(`<input aria-label="Tìm phim">`, ({ value }) => value.length === 2 && off.abort());
    await expect(pressSteps([{ control: 1, name: "Tìm phim", text: "Mai Mai" }], readScreen(), off.signal)).rejects.toThrow();
    expect(stopped.el.value).toBe("Ma");
    box(`<input aria-label="Tìm phim">`, el => el.value.length === 2 && el.remove());
    expect(await go([{ control: 1, name: "Tìm phim", text: "Mai Mai" }])).toEqual({ done: [], missing: "Tìm phim" });
  });

  test("Enter in a search box submits its form once, as a real key would", async () => {
    const submitted = jest.fn(e => e.preventDefault());
    const { el } = box(`<form><input aria-label="Tìm phim"></form>`);
    document.querySelector("form").addEventListener("submit", submitted);
    await go([{ control: 1, name: "Tìm phim", text: "Mai", enter: true }]);
    expect(submitted).toHaveBeenCalledTimes(1);
    // The page already took the key itself.
    el.addEventListener("keydown", e => e.preventDefault());
    await go([{ control: 1, name: "Tìm phim", text: "Mai", enter: true }]);
    expect(submitted).toHaveBeenCalledTimes(1);
  });

  test("a message is typed, but only sent after the user's yes", async () => {
    const sent = jest.fn(e => e.preventDefault());
    const { el } = box(`<form><textarea aria-label="Tin nhắn"></textarea></form>`);
    document.querySelector("form").addEventListener("submit", sent);
    const asked = await go([{ control: 1, name: "Tin nhắn", text: "Xem gì", enter: true }]);
    expect(el.value).toBe("Xem gì");
    expect(sent).not.toHaveBeenCalled();
    expect(asked.question).toMatch(/gửi không/);
    await go(asked.rest, readScreen(), { agreed: true });
    expect(sent).toHaveBeenCalledTimes(1);
    expect(el.value).toBe("Xem gì");
    box(`<textarea aria-label="Tin nhắn"></textarea>`);
    await expect(go(asked.rest, readScreen(), { agreed: true })).rejects.toThrow("bấm gửi");
  });

  test.each(["Mua", "Đăng xuất", "Xóa bình luận", "Gửi", "Đăng", "Nâng cấp ngay"])("%s waits for the user's yes", async name => {
    show(`<button id="b">${name}</button>`);
    onPress("#b");
    const steps = [{ control: 1, name }];
    expect(await go(steps)).toEqual({ done: [], ask: name, rest: steps });
    expect(pressed).toEqual([]);
    await go(steps, readScreen(), { agreed: true });
    expect(pressed).toEqual(["#b"]);
  });

  test.each(["Đang xem", "Đăng nhập", "Xóa bộ lọc"])("%s does not", async name => {
    show(`<button id="b">${name}</button>`);
    onPress("#b");
    await go([{ control: 1, name }]);
    expect(pressed).toEqual(["#b"]);
  });

  test("money and passwords are never touched, even after a yes", async () => {
    show(`<button id="b">Thanh toán</button>`);
    onPress("#b");
    await expect(go([{ control: 1, name: "Thanh toán" }], readScreen(), { agreed: true })).rejects.toThrow("tự làm");
    show(`<form><input type="password"><button id="b" type="button">Lưu</button></form>`);
    onPress("#b");
    await expect(go([{ control: 1, name: "Lưu" }])).rejects.toThrow("tự làm");
    expect(pressed).toEqual([]);
  });

  test("the pointer arrives before the press, and a button gone by then is not pressed", async () => {
    show(`<button id="b">Phụ đề</button>`);
    onPress("#b");
    const seen = [];
    let onMove = () => {};
    const pointer = ({ detail }) => {
      seen.push(detail.press ? "press" : detail.end ? "end" : [detail.x, detail.y, pressed.length]);
      if (detail.x) { detail.time = 50; onMove(); }
    };
    window.addEventListener("TIMI_POINTER", pointer);
    try {
      await go([{ control: 1, name: "Phụ đề" }]);
      expect(seen).toEqual([[15, 15, 0], "press", "end"]);
      onMove = () => document.querySelector("#b").remove();
      expect(await go([{ control: 1, name: "Phụ đề" }])).toEqual({ done: [], missing: "Phụ đề" });
      expect(pressed).toEqual(["#b"]);
    } finally { window.removeEventListener("TIMI_POINTER", pointer); }
  });
});
