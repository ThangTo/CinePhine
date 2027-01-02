import { quickCommand, runCommand, isControl } from "../timiCommands";
import { scrollPage, turnPage } from "../timiPage";
import { control } from "../timiPlayer";
import http from "../../lib/axios";
jest.mock("../../lib/axios", () => ({ post: jest.fn() }));

const signal = new AbortController().signal;
const parse = text => {
  const c = quickCommand(text);
  return c && [c.action.replace("VOICE_CMD_", ""), c.payload];
};

describe("what the user may ask of the page", () => {
  test.each([
    ["Cuộn xuống", { direction: "DOWN" }], ["Kéo lên", { direction: "UP" }], ["Cuộn xuống nữa đi", { direction: "DOWN" }],
    ["Cuộn xuống một chút", { direction: "DOWN", amount: "SMALL" }],
    ...["Cuộn xuống một xíu", "Cuộn xuống xíu", "Kéo xuống một tẹo", "Cuộn xuống tí xíu", "Lướt xuống chút xíu thôi", "Cuộn xuống thêm xíu nữa đi"]
      .map(text => [text, { direction: "DOWN", amount: "SMALL" }]), ["Lướt xuống nhiều hơn", { direction: "DOWN", amount: "LARGE" }],
    ["Cuộn xuống cuối trang", { to: "BOTTOM" }], ["Cuộn xuống cuối trang giúp tôi nhé", { to: "BOTTOM" }],
    ["Kéo xuống dưới cùng", { to: "BOTTOM" }], ["Cuộn tới cuối", { to: "BOTTOM" }], ["Xuống cuối trang web luôn", { to: "BOTTOM" }],
    ["Tôi muốn cuộn xuống hết trang", { to: "BOTTOM" }], ["Xuống tận cuối trang", { to: "BOTTOM" }],
    ["Lên đầu trang", { to: "TOP" }], ["Cuộn lên trên cùng", { to: "TOP" }], ["Về đầu trang", { to: "TOP" }], ["Cuộn lên hết", { to: "TOP" }],
    ["Cuộn tới giữa trang", { to: "MIDDLE" }],
    ["Xuống phần bình luận", { to: "COMMENTS" }], ["Cuộn xuống bình luận", { to: "COMMENTS" }], ["Xem danh sách tập", { to: "EPISODES" }],
  ])("%s", (text, payload) => expect(parse(text)).toEqual(["SCROLL", payload]));

  test.each([
    ["Cuộn xuống chỗ phim mới cập nhật, phim mới nhất", "phim moi cap nhat phim moi nhat"], ["Kéo xuống phim mới nhất đi", "phim moi nhat"],
    ["Cuộn tới một phim mới nhất", "1 phim moi nhat"], ["Cuộn xuống mấy phim mới ra", "may phim moi ra"],
    ["Cuộn tới phần phim đang thịnh hành", "phim dang thinh hanh"], ["Xuống mục top 10 phim lẻ", "top 10 phim le"],
    ["Lướt xuống chỗ phim chiếu rạp giúp tôi", "phim chieu rap"],
    ["Cho mình coi cái mục phim mới cập nhật ở phía dưới", "phim moi cap nhat"],
  ])("%s", (text, section) => expect(parse(text)).toEqual(["SCROLL", { section }]));

  test.each(["Cuộn xuống vừa màn hình xem phim", "Cuộn tới khung phim", "Kéo lên khung xem phim đi", "Cuộn cho khung phim nằm giữa màn hình", "Cuộn xuống trình phát"])(
    "%s brings the player into view", text => expect(parse(text)).toEqual(["SCROLL", { to: "PLAYER" }]));

  test("other words about the screen are left for the server to understand", () => {
    for (const text of ["Cuộn sao cho vừa khít màn hình", "Kéo xuống một màn hình", "Căn phim ra giữa màn hình"]) expect([text, parse(text)]).toEqual([text, null]);
    expect(parse("Cuộn tới khung phim mới cập nhật")?.[1].to).toBeUndefined();
  });

  test("words that name no section are left for the server to understand", () => {
    for (const text of ["Cuộn xuống một đoạn ngắn", "Cuộn xuống từ từ", "Kéo lên khoảng nửa màn hình"]) expect([text, parse(text)]).toEqual([text, null]);
    expect(parse("Cuộn xuống mục gia đình là số một")).toEqual(["SCROLL", { section: "gia dinh la so 1" }]);
  });

  test("a place in the film is not a section of the page", () => {
    for (const text of ["Kéo tới cuối phim", "Kéo tới phút 30", "Kéo phim tới đoạn cuối", "Cuộn xuống tập 5", "Kéo xuống phim", "Xem Mục Tiêu Cuối Cùng"])
      expect([text, parse(text)?.[1].section]).toEqual([text, undefined]);
  });

  test.each([
    ["Mở danh sách phim yêu thích của tôi", "FAVORITES"], ["Vào trang yêu thích", "FAVORITES"], ["Vô danh sách yêu thích", "FAVORITES"], ["Mở danh sách xem sau", "WATCHLIST"],
    ["Mở lịch sử xem", "CONTINUE"], ["Mở phim đang xem dở", "CONTINUE"], ["Mở thông báo", "NOTIFICATIONS"], ["Xem nhiệm vụ", "QUESTS"],
    ["Mở lịch sử coin", "COINS"], ["Mở trang premium", "PREMIUM"], ["Vào trang nạp xu", "RECHARGE"], ["Mở bộ lọc phim", "FILTER"],
    ["Quay lại trang trước", "BACK"], ["Về trang chủ", "HOME"],
  ])("%s", (text, destination) => expect(parse(text)).toEqual(["NAVIGATE", { destination }]));

  test.each([["Mở thể loại hành động", "/genre/hanh-dong"], ["Xem trang phim Hàn Quốc", "/country/han-quoc"],
    ["Mở trang phim bộ", "/type/phim-bo"], ["Mở thể loại lịch sử", "/genre/lich-su"],
    ["Tìm phim kinh dị", "/genre/kinh-di"], ["Tìm phim Hàn Quốc hay", "/country/han-quoc"], ["Tìm cho tôi phim hài", "/genre/hai"],
    ["Tìm kiếm phim tâm lý mới nhất giúp tôi", "/genre/tam-ly"], ["Mở danh sách phim kinh dị", "/genre/kinh-di"]])("%s", async (text, url) => {
    const navigate = jest.fn();
    await runCommand(text, { history: [] }, navigate, signal);
    expect(navigate).toHaveBeenCalledWith(url);
  });

  test("account pages need a signed-in user", async () => {
    const navigate = jest.fn();
    await expect(runCommand("Mở phim yêu thích", { history: [] }, navigate, signal)).rejects.toThrow(/đăng nhập/);
    expect(navigate).not.toHaveBeenCalled();
    await runCommand("Mở phim yêu thích", { history: [], userId: "A" }, navigate, signal);
    expect(navigate).toHaveBeenCalledWith("/account?tabs=favorites");
  });

  test("turning result pages", () => {
    expect(parse("Trang sau")).toEqual(["PAGE", { step: 1 }]);
    expect(parse("Qua trang tiếp theo")).toEqual(["PAGE", { step: 1 }]);
    expect(parse("Trang trước")).toEqual(["PAGE", { step: -1 }]);
    expect(parse("Chuyển sang trang 3")).toEqual(["PAGE", { number: 3 }]);
  });
});

describe("what the user may ask of the player", () => {
  test.each([
    ["Âm lượng 50%", ["SET_VOLUME", { value: 50 }]], ["Giảm âm lượng xuống ba mươi phần trăm", ["SET_VOLUME", { value: 30 }]],
    ["Cho âm lượng một nửa", ["SET_VOLUME", { value: 50 }]], ["Mở tiếng 100%", ["SET_VOLUME", { value: 100 }]],
    ["Tăng âm lượng thêm 20%", ["SET_VOLUME", { change: 20 }]], ["Giảm tiếng 20 phần trăm", ["SET_VOLUME", { change: -20 }]],
    ["Cho tiếng nhỏ lại", ["VOLUME_DOWN", {}]], ["Chỉnh tiếng to lên", ["VOLUME_UP", {}]],
    ["Tốc độ 1.5", ["SET_SPEED", { value: 1.5 }]], ["Chỉnh tốc độ 1,25x", ["SET_SPEED", { value: 1.25 }]],
    ["Tốc độ một phẩy năm", ["SET_SPEED", { value: 1.5 }]], ["Phát tốc độ gấp đôi", ["SET_SPEED", { value: 2 }]],
    ["Tốc độ bình thường", ["SET_SPEED", { value: 1 }]], ["Tăng tốc độ lên 2", ["SET_SPEED", { value: 2 }]],
    ["Phát nhanh hơn", ["SET_SPEED", { change: 0.25 }]], ["Giảm tốc độ", ["SET_SPEED", { change: -0.25 }]],
    ["Chuyển chất lượng 720p", ["SET_QUALITY", { value: "720p" }]], ["Chất lượng cao nhất", ["SET_QUALITY", { value: "MAX" }]],
    ["Để chất lượng tự động", ["SET_QUALITY", { value: "Auto" }]],
    ["Bỏ qua giới thiệu", ["SKIP_INTRO", {}]], ["Bỏ qua đoạn intro", ["SKIP_INTRO", {}]],
  ])("%s", (text, expected) => expect(parse(text)).toEqual(expected));

  test("the film on screen is not a title to look for", () => {
    for (const text of ["Phát cái phim hiện tại", "Mở phim này đi", "Phát tiếp phim hiện tại", "Xem cái phim này", "Phát tập hiện tại", "Tiếp tục phát phim này"])
      expect([text, parse(text)]).toEqual([text, ["PLAY", {}]]);
    expect(parse("Dừng cái phim hiện tại lại")).toEqual(["PAUSE", {}]);
    for (const text of ["Vô Gian Đạo", "Mở phim Cuộc Sống Hiện Tại", "Mở phim Này Em Ơi", "Mở phim Hiện Tại Và Quá Khứ"]) expect([text, parse(text)]).toEqual([text, null]);

    expect(parse("Mở phim đang xem")).toEqual(["NAVIGATE", { destination: "CONTINUE" }]);
    const watching = e => { e.detail.context = { movie_id: "a" }; };
    window.addEventListener("TIMI_PLAYER", watching);
    try {
      expect(parse("Phát phim đang xem")).toEqual(["PLAY", {}]);
      expect(parse("Mở phim đang xem dở")).toEqual(["NAVIGATE", { destination: "CONTINUE" }]);
    } finally { window.removeEventListener("TIMI_PLAYER", watching); }
  });

  test.each(["Xóa phim này ra khỏi danh sách yêu thích", "Gỡ bộ phim này khỏi yêu thích", "Thêm phim vô danh sách yêu thích"])(
    "%s is sent on, not taken as a refusal", async text => {
      http.post.mockResolvedValueOnce({ data: { success: true, commands: [], reply: "ok" } });
      expect(await runCommand(text, { history: [] }, jest.fn(), signal)).toBe("ok");
      expect(http.post.mock.calls.at(-1)[1].transcript).toBe(text);
    });

  test("film titles and time marks keep their meaning", () => {
    for (const text of ["Mở phim Trang Quỳnh", "Mở phim Tốc Độ", "Mở phim Cuối Trang", "Xem phim Nhanh Hơn", "Tìm phim Hai Phượng", "Tìm phim Harry Potter", "Mở phim Kinh Dị"])
      expect([text, quickCommand(text)]).toEqual([text, null]);
    expect(parse("Tua đến cuối phim")).toEqual(["SEEK_TO", { fraction: 0.9 }]);
    expect(parse("Kéo tới phút 30")).toBeNull();
    expect(parse("Xem tiếp")).toEqual(["PLAY", {}]);
  });

  test("leaving the page is never taken from film dialogue", () => {
    for (const text of ["Quay lại trang trước", "Trang sau", "Mở thông báo"]) expect(isControl(text)).toBe(false);
    expect(isControl("Âm lượng 50%")).toBe(true);
  });
});

describe("carrying it out", () => {
  let height, top;
  beforeEach(() => {
    [height, top] = [5000, 0];
    Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, get: () => height });
    Object.defineProperty(window, "scrollY", { configurable: true, get: () => top });
    // Sections near the bottom load only when they come into view, which makes the page longer.
    window.scrollTo = jest.fn(({ top: to }) => {
      top = Math.min(to, height - window.innerHeight);
      if (height < 8000) height += 1000;
    });
    window.scrollBy = jest.fn();
  });
  afterEach(() => { delete document.documentElement.scrollHeight; document.body.innerHTML = ""; });

  test("the end of the page is reached even when it grows on the way", async () => {
    await scrollPage({ to: "BOTTOM" }, signal);
    expect(height).toBe(8000);
    expect(top).toBe(8000 - window.innerHeight);
  });

  // The header always covers the top 60 pixels.
  const player = tall => {
    document.body.innerHTML = '<header></header><div class="watch-player"></div>';
    document.querySelector("header").getBoundingClientRect = () => ({ bottom: 60 });
    const el = document.querySelector(".watch-player");
    el.getClientRects = () => [1];
    el.getBoundingClientRect = () => ({ top: 1000 - top, height: tall });
  };
  test.each([["in the middle of what the header leaves free", 508, 60 + 100], ["in the middle of the screen when it is too tall for that", 728, 20]])(
    "the player ends up %s", async (_, tall, above) => {
      height = 8000;
      player(tall);
      for (const from of [0, 3000]) {
        top = from;
        await scrollPage({ to: "PLAYER" }, signal);
        expect(1000 - top).toBe(above);
      }
    });

  test("the user's own scrolling wins", async () => {
    const moving = scrollPage({ to: "BOTTOM" }, signal);
    window.dispatchEvent(new Event("wheel"));
    await moving;
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
  });

  // The home page: a section and its heading appear a moment after the screen reaches its place, never when rushing past.
  const home = (...titles) => titles.forEach((title, i) => {
    const place = document.createElement("div");
    place.dataset.lazy = "";
    place.scrollIntoView = () => {
      top = 600 + i * 900;
      setTimeout(() => {
        delete place.dataset.lazy;
        const heading = document.createElement("h3");
        heading.textContent = title;
        heading.getClientRects = () => [1];
        heading.getBoundingClientRect = () => ({ top: 600 + i * 900 - top });
        place.replaceChildren(heading);
      }, 400);
    };
    document.body.append(place);
  });
  const titles = ["Top 10 người xem hàng đầu", "🔥 Phim Đang Viral", "Phim Mới Cập Nhật", "Phim Đang Thịnh Hành", "Top 10 Phim Lẻ Tuần Này"];

  test.each([["phim moi cap nhat phim moi nhat", 2], ["phim moi nhat", 2], ["phim moi", 2], ["phim hot", 3],
    ["1 phim moi nhat", 2], ["một phim mới nhất", 2], ["bo phim moi nhat hien tai", 2], ["may phim moi ra", 2], ["nhung phim vua ra mat", 2],
    ["phim moi phat hanh gan day", 2], ["danh sach phim moi len", 2],
    ["top 10 phim le", 4], ["bang xep hang", 0]])(
    "%s is found by its heading, even before it has loaded", async (section, index) => {
      home(...titles);
      await scrollPage({ section }, signal);
      expect(top).toBe(600 + index * 900 - 100);
    }, 15000);

  test("a kind of film the page has no section for is not taken for the newest films", async () => {
    height = 8000;
    home(...titles);
    await expect(scrollPage({ section: "phim han quoc moi nhat" }, signal)).rejects.toThrow(/không thấy/);
  }, 15000);

  test("a heading this page does not have is said plainly, and the page goes back", async () => {
    height = 8000;
    home(...titles);
    top = 300;
    await expect(scrollPage({ section: "phim hoat hinh" }, signal)).rejects.toThrow(/không thấy/);
    expect(top).toBe(300);
  }, 15000);

  test("a section that is not on this page is said plainly", async () => {
    await expect(scrollPage({ to: "COMMENTS" }, signal)).rejects.toThrow(/không có/);
  });

  test("paging presses the page's own buttons", () => {
    expect(() => turnPage({ step: 1 })).toThrow(/không có/);
    document.body.innerHTML = '<div><button aria-label="Trang trước" disabled></button><button aria-label="Trang sau"></button></div>';
    const click = jest.fn();
    document.querySelector('[aria-label="Trang sau"]').onclick = click;
    turnPage({ step: 1 });
    expect(click).toHaveBeenCalledTimes(1);
    expect(() => turnPage({ step: -1 })).toThrow(/đầu/);
  });

  const withPlayer = async (extra, run) => {
    const describePlayer = e => Object.assign(e.detail, { video: {}, adjust: {}, maxVolume: 1.2,
      context: { movie_id: "a", current_episode: 1, volume: 0.5 }, ...extra });
    window.addEventListener("TIMI_PLAYER", describePlayer);
    try { return await run(); } finally { window.removeEventListener("TIMI_PLAYER", describePlayer); }
  };

  test("volume and speed stay within what the player supports", async () => {
    const setVolume = jest.fn(), setSpeed = jest.fn();
    await withPlayer({ setVolume, setSpeed, video: { playbackRate: 1.75 } }, async () => {
      await control("SET_VOLUME", { value: 30 }, signal);
      await control("SET_VOLUME", { change: 20 }, signal);
      await control("SET_VOLUME", { value: 500 }, signal);
      await control("SET_SPEED", { value: 1.5 }, signal);
      await control("SET_SPEED", { change: 0.5 }, signal);
      await expect(control("SET_VOLUME", { value: "abc" }, signal)).rejects.toThrow();
      await expect(control("SET_SPEED", {}, signal)).rejects.toThrow();
    });
    expect(setVolume.mock.calls.map(c => c[0])).toEqual([0.3, 0.7, 1.2]);
    expect(setSpeed.mock.calls.map(c => c[0])).toEqual([1.5, 2]);
  });

  test("quality keeps the Premium rule and the highest means the highest allowed", async () => {
    const setQuality = jest.fn(q => q !== "1080p");
    const player = { setQuality, qualities: ["Auto", "1080p", "720p", "480p"], isPremiumQuality: q => q === "1080p" };
    await withPlayer(player, async () => {
      await control("SET_QUALITY", { value: "MAX" }, signal);
      expect(setQuality).toHaveBeenLastCalledWith("720p");
      await expect(control("SET_QUALITY", { value: "1080p" }, signal)).rejects.toThrow(/Premium/);
      await expect(control("SET_QUALITY", { value: "4K" }, signal)).rejects.toThrow(/không có/);
    });
  });

  test("the intro is skipped only when its end is known", async () => {
    const video = { currentTime: 5 };
    await withPlayer({ video, introEnd: 90 }, () => control("SKIP_INTRO", {}, signal));
    expect(video.currentTime).toBe(90);
    await withPlayer({ video, introEnd: 90 }, () => expect(control("SKIP_INTRO", {}, signal)).rejects.toThrow(/qua/));
    await withPlayer({ video }, () => expect(control("SKIP_INTRO", {}, signal)).rejects.toThrow(/chưa có/));
  });
});

test("removing a favourite is not a refusal", async () => {
  const http = require("../../lib/axios");
  http.post.mockResolvedValue({ data: { success: true, reply: "ok." } });
  await runCommand("Xóa phim này khỏi yêu thích", { history: [] }, jest.fn(), signal);
  expect(http.post).toHaveBeenCalled();
});
