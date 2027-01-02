import { quickCommand, runCommand, startEarly, splitCommands, selectIndex } from "../timiCommands";
import http from "../../lib/axios";
jest.mock("../../lib/axios", () => ({ post: jest.fn() }));

test("basic controls do not need a command API call", async () => {
  expect(quickCommand("Tua lùi 2 phút 30 giây").payload.seconds).toBe(-150);
  expect(quickCommand("Đừng dừng phim")).toBeNull();
  expect(quickCommand("Mở phim Trục Ngọc")).toBeNull();
  expect(quickCommand("Chuyển sang tập 10").payload.episode_number).toBe(10);
  const navigate = jest.fn();
  await runCommand("Về trang chủ", { history: [] }, navigate, new AbortController().signal);
  expect(navigate).toHaveBeenCalledWith("/");
  expect(http.post).not.toHaveBeenCalled();
});

test("Vietnamese numbers, filler words and negation", async () => {
  expect(quickCommand("Tua cho anh một phút ba mươi giây nhé.").payload.seconds).toBe(90);
  expect(quickCommand("Chuyển tập hai mươi mốt.").payload.episode_number).toBe(21);
  expect(quickCommand("Đừng tắt tiếng")).toBeNull();
  const session = {pending:{choices:[{}],path:window.location.href,until:Date.now()+10000}};
  expect(await runCommand("đừng",session,jest.fn(),new AbortController().signal)).toMatch(/hủy/);
  expect(session.pending).toBeNull();
});

test("preserve movie names and comments when sequencing instructions", () => {
  const parts = splitCommands("Mở tập 10 Trục Ngọc, chuyển sang lồng tiếng, tua qua 2 phút đầu rồi mở toàn màn hình");
  expect(parts).toHaveLength(4);
  expect(quickCommand(parts[1]).payload.audio_type).toBe("long-tieng");
  expect(quickCommand(parts[2]).payload.time).toBe(120);
  expect(quickCommand(parts[3]).action).toBe("VOICE_CMD_FULLSCREEN");
  expect(splitCommands("Mở phim Anh và Em")).toHaveLength(1);
  expect(splitCommands("Bình luận Hai người dừng lại rồi mở cửa")).toHaveLength(1);
  expect(splitCommands("Đăng giúp tôi một bình luận là phim hay rồi tắt tiếng")).toHaveLength(1);
  expect(selectIndex("mo phim thu hai di")).toBe(1);
});

test("run controls in sequence and stop after a failed action", async () => {
  const sequence = [];
  const describe = e => Object.assign(e.detail, {
    video: { readyState: 4, paused: true, pause: () => sequence.push("pause") },
    context: { movie_id:"a",current_episode:1,is_fullscreen:true }, adjust: { MUTE: () => sequence.push("mute") },
    toggleFullscreen: async () => false,
  });
  window.addEventListener("TIMI_PLAYER",describe);
  try {
    const signal = new AbortController().signal;
    await expect(runCommand("Dừng phim rồi thoát toàn màn hình và tắt tiếng", {}, jest.fn(), signal)).rejects.toThrow(/toàn màn hình/);
    expect(sequence).toEqual(["pause"]);
    await runCommand("Dừng phim rồi tắt tiếng", {}, jest.fn(), signal);
    expect(sequence).toEqual(["pause","pause","mute"]);
  } finally { window.removeEventListener("TIMI_PLAYER",describe); }
});

jest.mock("../movie.service", () => ({ __esModule: true, default: { postComment: jest.fn() } }));

test("preserve distinctions lost when folding Vietnamese accents", () => {
  expect(quickCommand("Tạm dừng").action).toBe("VOICE_CMD_PAUSE");
  expect(quickCommand("Chuyển sang tập sau nhé.").action).toBe("VOICE_CMD_NEXT_EPISODE");
  expect(quickCommand("Tập sáu").payload.episode_number).toBe(6);
  expect(quickCommand("Tập sáu mươi hai").payload.episode_number).toBe(62);
  expect(splitCommands("Timi ơi bình luận Hay rồi tắt tiếng")).toHaveLength(1);
});

test("a draft needs explicit approval on the same account and episode", async () => {
  const { default: movie } = await import("../movie.service");
  const context = { movie_id: "a", current_episode: 3 };
  const describe = e => { e.detail.context = context; };
  window.addEventListener("TIMI_PLAYER", describe);
  const session = { userId: "A" };
  const say = text => runCommand(text, session, jest.fn(), new AbortController().signal);
  const draft = async () => {
    http.post.mockResolvedValueOnce({ data: { success: true, commands: [
      { action: "VOICE_CMD_DRAFT", payload: { movieId: "a", content: "Tôi thích phim này!" } },
    ] } });
    await say("Bình luận Tôi thích phim này!");
  };
  try {
    await draft();
    await say("Dừng rồi");
    await draft();
    session.userId = "B";
    await say("Xác nhận");
    await draft();
    context.current_episode++;
    await say("Đăng đi");
    await draft();
    session.pending.until = 1;
    await say("Đồng ý");
    expect(movie.postComment).not.toHaveBeenCalled();
    await draft();
    await say("Đăng đi");
    expect(movie.postComment).toHaveBeenCalledTimes(1);
    expect(movie.postComment).toHaveBeenCalledWith("a", { content: "Tôi thích phim này!", episodeId: 4 });
    expect(session.pending).toBeNull();
    movie.postComment.mockClear();
    await draft();
    http.post.mockResolvedValueOnce({ data: { success: true, answer: "YES" } });
    await say("tôi muốn đăng");
    expect(movie.postComment).toHaveBeenCalledTimes(1);
  } finally { window.removeEventListener("TIMI_PLAYER", describe); }
});

test("short ASR corrections only match complete player commands", () => {
  expect(quickCommand("Phát tiết.").action).toBe("VOICE_CMD_PLAY");
  expect(quickCommand("Tắt tiền").action).toBe("VOICE_CMD_MUTE");
  expect(quickCommand("Giảm tiến").action).toBe("VOICE_CMD_VOLUME_DOWN");
  expect(quickCommand("Chuyển sang lồng tiến").payload.audio_type).toBe("long-tieng");
  expect(quickCommand("Đừng!")).toBeNull();
  expect(quickCommand("Mở phim Tắt tiền")).toBeNull();
});

describe("answers to a pending question", () => {
  const signal = new AbortController().signal;
  const ask = pending => ({ userId: "A", pending: {
    path: window.location.href, until: Date.now() + 10000, userId: "A", ...pending } });
  const ids = ["a", "b"].map(c => c.repeat(24));
  const choose = (n = 1) => ask({ choices: ids.slice(0, n).map(id => ({ id })) });
  const onPlayer = e => { e.detail.context = { movie_id: ids[0], current_episode: 1 }; };
  beforeEach(() => window.addEventListener("TIMI_PLAYER", onPlayer));
  afterEach(() => window.removeEventListener("TIMI_PLAYER", onPlayer));

  test.each(["Đúng", "Đúng rồi.", "Dạ đúng ạ", "Ừ", "Phải", "Có ạ", "Vâng ạ", "Ok"])(
    "%s accepts the only suggested movie", async answer => {
      expect(await runCommand(answer, choose(), jest.fn(), signal)).toBe("Đã mở phim.");
    });

  test.each(["Phim đầu tiên", "Phim thứ nhất", "Số 1"])("%s picks the first of several", async answer => {
    expect(await runCommand(answer, choose(2), jest.fn(), signal)).toBe("Đã mở phim.");
  });

  test("an unclear choice is asked again once, then cancelled", async () => {
    const session = choose(2);
    expect(await runCommand("Con mèo", session, jest.fn(), signal)).toMatch(/\?$/);
    expect(session.pending.choices).toHaveLength(2);
    expect(await runCommand("Con mèo", session, jest.fn(), signal)).toMatch(/hủy/);
    expect(session.pending).toBeNull();
  });

  describe("a list of films from one series", () => {
    const film = (n, title) => ({ id: String(n).repeat(24), title });
    const list = () => ask({ query: "Harry Potter",
      choices: [film(1, "Harry Potter và Hoàng Tử Lai 2009"), film(2, "Harry Potter và Chiếc Cốc Lửa 2005"),
        film(3, "Harry Potter và Hòn Đá Phù Thủy 2001")],
      more: [film(4, "Harry Potter và Bảo Bối Tử Thần: Phần 2 2011"), film(5, "Harry Potter và Hòn Đá Phù Thủy 2026")] });
    beforeEach(() => http.post.mockReset().mockResolvedValue({ data: { success: true, reply: "Em mở phim." } }));

    test.each([
      ["Tôi muốn mở phim Harry Potter mới nhất năm 2016", "Tôi muốn mở phim Harry Potter mới nhất năm 2016"],
      ["Không, mở phim Doraemon", "mở phim Doraemon"],
      ["Mới nhất", "Mở phim Harry Potter Mới nhất"],
      ["Tôi muốn xem phim mới nhất", "Mở phim Harry Potter mới nhất"],
      ["Phim năm 2016", "Mở phim Harry Potter năm 2016"],
      ["Tôi muốn mở phim Harry Potter mới nhất năm 2026", "Tôi muốn mở phim Harry Potter mới nhất năm 2026"],
      ["Bộ mới nhất", "Mở phim Harry Potter mới nhất"],
      ["Bộ mới nhất thôi", "Mở phim Harry Potter mới nhất thôi"],
      ["Cho tôi bộ mới nhất đi", "Mở phim Harry Potter mới nhất đi"],
      ["Không, bộ mới nhất", "Mở phim Harry Potter mới nhất"],
      ["Tôi muốn bộ Harry Potter mới nhất", "Mở phim Harry Potter mới nhất"],
      ["Harry Potter mới nhất năm 2026", "Mở phim Harry Potter mới nhất năm 2026"],
      ["Tôi không thích cái nào, bộ mới nhất đi", "Mở phim Harry Potter mới nhất đi"],
      ["Tôi không thích cái nào trong danh sách đó, tôi muốn mở phim Harry Potter mới nhất năm 2026", "tôi muốn mở phim Harry Potter mới nhất năm 2026"],
      ["Không thích phim nào hết, tôi muốn mở phim Harry Potter mới nhất năm 2026", "tôi muốn mở phim Harry Potter mới nhất năm 2026"],
    ])("%s is a new request, not an unclear answer", async (answer, sent) => {
      const session = list();
      expect(await runCommand(answer, session, jest.fn(), signal)).toBe("Em mở phim.");
      expect(http.post.mock.calls[0][1].transcript).toBe(sent);
      expect(session.pending).toBeNull();
    });

    test.each(["Tôi không thích cái nào", "Tôi không thích cái nào trong danh sách đó", "Không thích cái nào hết, phim khác đi", "Phim khác đi", "Còn phim nào nữa không"])("%s shows the next films", async answer => {
      const session = list();
      expect(await runCommand(answer, session, jest.fn(), signal)).toMatch(/Phần 2 2011.*2026.*\?$/);
      expect(session.pending.choices.map(c => c.id[0])).toEqual(["4", "5"]);
      expect(await runCommand(answer, session, jest.fn(), signal)).toBe("Hết danh sách rồi, bạn muốn xem phim nào?");
      expect(session.askTitle).toBe(true);
      expect(http.post).not.toHaveBeenCalled();
    });

    const opened = async (answer, n) => {
      const navigate = jest.fn();
      window.removeEventListener("TIMI_PLAYER", onPlayer);
      const open = e => { e.detail.context = { movie_id: String(n).repeat(24), current_episode: 1 }; };
      window.addEventListener("TIMI_PLAYER", open);
      try {
        expect(await runCommand(answer, list(), navigate, signal)).toBe("Đã mở phim.");
      } finally { window.removeEventListener("TIMI_PLAYER", open); }
      expect(navigate.mock.calls[0][0]).toContain(String(n).repeat(24));
    };

    test.each([["Chọn bộ 2005", 2], ["Chọn bộ 2011", 4], ["Bộ năm 2001 đi", 3], ["Phim 2009", 1], ["Cho tôi cái bộ năm 2011 nhé", 4]])(
      "%s picks the film of that year from the list", async (answer, n) => {
        await opened(answer, n);
        expect(http.post).not.toHaveBeenCalled();
      });

    test.each([["Cái có chiếc cốc á", 2], ["Bộ hai không mười một", 4], ["Xem cái bộ cũ nhất", 3]])(
      "%s is left to the LLM, which sees the whole list", async (answer, n) => {
        http.post.mockResolvedValueOnce({ data: { success: true, commands: [], choice: n } });
        await opened(answer, n);
        const [, body] = http.post.mock.calls[0];
        expect(body.transcript).toBe(answer);
        expect(body.context.choices).toHaveLength(5);
      });

    test("when the LLM finds none of them, a request is a request and the rest is asked again", async () => {
      http.post.mockResolvedValueOnce({ data: { success: true, commands: [], choice: null } });
      expect(await runCommand("Xem bộ Tứ Siêu Đẳng", list(), jest.fn(), signal)).toBe("Em mở phim.");
      expect(http.post).toHaveBeenCalledTimes(2);
      http.post.mockRejectedValueOnce(Error("offline"));
      const session = list();
      expect(await runCommand("Con mèo", session, jest.fn(), signal)).toMatch(/\?$/);
      expect(session.pending.choices).toHaveLength(3);
    });

    test("part of a title picks that film, even one not read out yet", async () => {
      const navigate = jest.fn();
      window.removeEventListener("TIMI_PLAYER", onPlayer);
      const open = e => { e.detail.context = { movie_id: "4".repeat(24), current_episode: 1 }; };
      window.addEventListener("TIMI_PLAYER", open);
      try {
        expect(await runCommand("Bảo bối tử thần phần hai", list(), navigate, signal)).toBe("Đã mở phim.");
      } finally { window.removeEventListener("TIMI_PLAYER", open); }
      expect(navigate.mock.calls[0][0]).toContain("4".repeat(24));
      const session = list();
      expect(await runCommand("Hòn đá phù thủy", session, jest.fn(), signal)).toMatch(/2001.*2026.*\?$/);
      expect(session.pending.choices.map(c => c.id[0])).toEqual(["3", "5"]);
    });
  });

  test.each(["Không", "Không phải", "Dừng", "Dừng lại", "Thôi", "Hủy", "Đừng"])(
    "%s cancels the choice immediately", async answer => {
      const session = choose();
      expect(await runCommand(answer, session, jest.fn(), signal)).toMatch(/hủy/);
      expect(session.pending).toBeNull();
    });

  test("a comment is posted after a clear yes, and never while the server is unsure", async () => {
    const { default: movie } = await import("../movie.service");
    const say = answer => runCommand(answer, ask({ content: "Hay", movieId: ids[0], episode: 1 }), jest.fn(), signal);
    movie.postComment.mockClear();
    for (const no of ["Dừng rồi", "Dừng", "Không"]) expect(await say(no)).toMatch(/hủy/);
    for (const [words, answer, reply] of [["Không đúng", "NO", /hủy/], ["Đúng không", "UNCLEAR", /chưa nghe rõ/], ["Con mèo", "UNCLEAR", /chưa nghe rõ/]]) {
      http.post.mockResolvedValueOnce({ data: { success: true, answer } });
      expect(await say(words)).toMatch(reply);
    }
    expect(movie.postComment).not.toHaveBeenCalled();
    for (const yes of ["Đúng rồi", "Ừ", "Đăng", "Ok đăng đi"]) expect(await say(yes)).toBe("Đã đăng bình luận.");
    expect(movie.postComment).toHaveBeenCalledTimes(4);
  });
});

test("movie titles containing a negative word still reach the search", async () => {
  const signal = new AbortController().signal;
  const reply = { data: { success: true, reply: "ok", commands: [] } };
  for (const text of ["Mở phim Đừng Đốt", "Timi ơi xem phim Đừng Nói Khi Yêu", "Tìm phim Đừng Gọi Anh Là Bố", "Mở tập 2 phim Đừng Đốt"]) {
    http.post.mockClear();
    http.post.mockResolvedValueOnce(reply);
    expect(await runCommand(text, {}, jest.fn(), signal)).toBe("ok");
    expect(http.post.mock.calls[0][1].transcript).toBe(text);
  }
  http.post.mockClear();
  for (const text of ["Đừng mở phim Mai", "Timi đừng dừng phim", "Đừng tắt tiếng"])
    expect(await runCommand(text, {}, jest.fn(), signal)).toBe("Dạ, em giữ nguyên.");
  expect(http.post).not.toHaveBeenCalled();
});

test("seeking to a minute mark is absolute, seeking by a duration is relative", () => {
  const cases = [
    ["Tua đến phút 30", "SEEK_TO", { time: 1800 }],
    ["Tua tới phút thứ bốn mươi lăm nhé", "SEEK_TO", { time: 2700 }],
    ["Quay lại phút 10 giây 30", "SEEK_TO", { time: 630 }],
    ["Tua 30 phút", "SEEK", { seconds: 1800 }],
    ["Tua thêm 30 phút", "SEEK", { seconds: 1800 }],
    ["Tua 1 tiếng", "SEEK", { seconds: 3600 }],
    ["Tua lùi một tiếng rưỡi", "SEEK", { seconds: -5400 }],
    ["Tua một phút rưỡi", "SEEK", { seconds: 90 }],
    ["Tua nửa tiếng", "SEEK", { seconds: 1800 }],
    ["Tua 1 giờ 20 phút", "SEEK", { seconds: 4800 }],
  ];
  for (const [text, name, payload] of cases)
    expect([text, quickCommand(text)]).toEqual([text, { action: "VOICE_CMD_" + name, payload }]);
  // Unclear or not a command: leave it to the backend.
  for (const text of ["Phút 30", "Tua đến 30 phút", "Tập làm"]) expect([text, quickCommand(text)]).toEqual([text, null]);
});

test("the first sentence is spoken before the whole answer has arrived", async () => {
  const answer = { success: true, chat: true, commands: [], reply: "Phim kể về ông Ba Sang. Ông thương con." };
  const first = JSON.stringify({ say: "Phim kể về ông Ba Sang." }) + "\n";
  http.post.mockReset().mockImplementationOnce(async (url, body, { onDownloadProgress }) => {
    expect(body.stream).toBe(true);
    onDownloadProgress({ event: { target: { responseText: first.slice(0, 9) } } });
    onDownloadProgress({ event: { target: { responseText: first } } });
    onDownloadProgress({ event: { target: { responseText: first + JSON.stringify(answer) } } });
    return { data: first + JSON.stringify(answer) };
  });
  const onSay = jest.fn();
  const reply = await runCommand("phim bố già nói về gì", { history: [], onSay }, jest.fn(), new AbortController().signal);
  expect(onSay.mock.calls).toEqual([["Phim kể về ông Ba Sang."]]);
  expect(reply).toBe(answer.reply);
});

test("a line that asks the user to wait comes before the first sentence, each of them once", async () => {
  const { default: http } = await import("../../lib/axios");
  const lines = [{ wait: "Em đang tìm phim." }, { say: "Đó là Mai." }].map(line => JSON.stringify(line) + "\n");
  const answer = JSON.stringify({ success: true, commands: [], reply: "Đó là Mai. Phim hay lắm." });
  http.post.mockImplementationOnce(async (url, body, { onDownloadProgress }) => {
    for (const responseText of [lines[0].slice(0, 9), lines[0], lines[0] + lines[1], lines.join("") + answer]) onDownloadProgress({ event: { target: { responseText } } });
    return { data: lines.join("") + answer };
  });
  const heard = [];
  const session = { history: [], onWait: text => heard.push(["wait", text]), onSay: text => heard.push(["say", text]) };
  expect(await runCommand("phim gì có cô Mai", session, jest.fn(), new AbortController().signal)).toBe("Đó là Mai. Phim hay lắm.");
  expect(heard).toEqual([["wait", "Em đang tìm phim."], ["say", "Đó là Mai."]]);
});

describe("opening the film Timi has just named", () => {
  const film = { id: "a".repeat(24), title: "Tiếng Yêu Này" };
  const talk = async (movies, answer, { followUp = true, video, until } = {}) => {
    const { default: http } = await import("../../lib/axios");
    const context = { movie_id: video ? "b".repeat(24) : film.id, current_episode: 1 };
    const describePlayer = e => Object.assign(e.detail, { adjust: {}, context, ...(video && { video }), play: async () => { video.paused = false; return true; } });
    http.post.mockReset();
    http.post.mockResolvedValue({ data: { success: true, commands: [], reply: "Dạ." } });
    http.post.mockResolvedValueOnce({ data: { success: true, chat: true, commands: [], movies, reply: "Bạn có muốn mở không?" } });
    const navigate = jest.fn(() => { context.movie_id = film.id; });
    const session = { history: [] };
    const signal = new AbortController().signal;
    if (video) window.addEventListener("TIMI_PLAYER", describePlayer);
    try {
      await runCommand("phim gì mà tiếng yêu", session, navigate, signal);
      if (!video) window.addEventListener("TIMI_PLAYER", describePlayer);
      session.followUp = followUp;
      if (until) session.offer.until = until;
      const reply = await runCommand(answer, session, navigate, signal).catch(error => error.message);
      return { reply, opened: navigate.mock.calls[0]?.[0], asked: http.post.mock.calls.length };
    } finally { window.removeEventListener("TIMI_PLAYER", describePlayer); }
  };

  test.each(["Mở đi", "Có", "Ừ mở đi", "Ok mở phim đó cho tôi đi", "Mở phim đi", "Xem luôn", "Có, mở phim này lên giúp tôi nhé"])(
    "%s opens it without asking the server again", async answer => {
      expect(await talk([film], answer)).toEqual({ reply: "Em mở phim Tiếng Yêu Này.", opened: "/watch/" + film.id, asked: 1 });
    });

  test("it also works after calling Timi again, unless a film on the page is meant", async () => {
    expect((await talk([film], "Mở đi", { followUp: false })).opened).toBe("/watch/" + film.id);
    expect((await talk([film], "Mở đi", { video: { paused: true } })).opened).toBe("/watch/" + film.id);
    const video = { paused: true };
    expect((await talk([film], "Mở đi", { followUp: false, video })).opened).toBeUndefined();
    expect(video.paused).toBe(false);
  });

  test("other answers, an old offer and a list of films open nothing by themselves", async () => {
    for (const answer of ["Phim đó ai đóng", "Mở phim Mai", "Không"]) expect([answer, (await talk([film], answer)).opened]).toEqual([answer, undefined]);
    expect((await talk([film], "Ừ mở đi", { until: 1 })).opened).toBeUndefined();
    expect((await talk([film, { id: "c".repeat(24), title: "Mai" }], "Ừ mở đi")).opened).toBeUndefined();
  });
});

describe("what the server plans for the page", () => {
  const signal = new AbortController().signal;
  const reply = data => ({ data: { success: true, commands: [], ...data } });
  const command = (name, payload) => ({ action: "VOICE_CMD_" + name, payload });
  const page = html => {
    document.body.innerHTML = html;
    Element.prototype.getClientRects = () => [{}];
    Element.prototype.scrollIntoView = () => {};
    const pressed = jest.fn();
    document.body.addEventListener("click", e => pressed(e.target.textContent));
    return pressed;
  };
  const say = (text, session) => runCommand(text, session, jest.fn(), signal);
  const sent = i => http.post.mock.calls[i][1].context;
  beforeEach(() => { http.post.mockReset(); window.history.pushState({}, "", "/"); });
  afterAll(() => { document.body.innerHTML = ""; });

  test("names on the screen go out and the plan is pressed", async () => {
    const pressed = page("<h2>Diễn viên</h2><button>Chia sẻ</button>");
    http.post.mockResolvedValueOnce(reply({ reply: "Dạ được ạ!", commands: [command("USE_PAGE", { steps: [{ control: 1, name: "Chia sẻ" }] })] }));
    expect(await say("gửi phim này cho bạn mình", { history: [] })).toBe("Dạ được ạ!");
    expect(sent(0).screen).toEqual({ controls: ["Chia sẻ"], headings: ["Diễn viên"] });
    expect(pressed).toHaveBeenCalledWith("Chia sẻ");
  });

  test("looks again at what came up, and not forever", async () => {
    page("<button>Chia sẻ</button>");
    http.post.mockResolvedValue(reply({ reply: "", commands: [command("USE_PAGE", { look: true, steps: [{ control: 1, name: "Chia sẻ" }] })] }));
    await expect(say("gửi phim này cho bạn mình", { history: [] })).rejects.toThrow("chưa làm xong");
    expect(http.post).toHaveBeenCalledTimes(3);
    expect(sent(2).done).toEqual(["Chia sẻ", "Chia sẻ"]);
  });

  test("a risky button is pressed only after a yes", async () => {
    const plan = reply({ reply: "", commands: [command("USE_PAGE", { steps: [{ control: 1, name: "Đăng xuất" }] })] });
    for (const [answer, times] of [["thôi", 0], ["có", 1]]) {
      const pressed = page("<button>Đăng xuất</button>");
      http.post.mockResolvedValueOnce(plan);
      const session = { history: [] };
      expect(await say("thoát tài khoản giúp mình", session)).toMatch(/Đăng xuất.*\?$/);
      expect(pressed).not.toHaveBeenCalled();
      await say(answer, session);
      expect(pressed).toHaveBeenCalledTimes(times);
    }
  });

  test("a message is written first and sent once, after a yes", async () => {
    const plan = reply({ reply: "", commands: [command("USE_PAGE", { look: true, steps: [{ control: 1, name: "Tin nhắn", text: "Xem gì", enter: true }] })] });
    for (const [answer, times] of [["thôi", 0], ["gửi đi", 1]]) {
      page(`<form><textarea aria-label="Tin nhắn"></textarea></form>`);
      const sentForm = jest.fn(e => e.preventDefault());
      document.querySelector("form").addEventListener("submit", sentForm);
      http.post.mockReset().mockResolvedValueOnce(plan);
      const session = { history: [] };
      expect(await say("hỏi chatbot xem gì", session)).toMatch(/gửi không\?$/);
      expect(document.querySelector("textarea").value).toBe("Xem gì");
      await say(answer, session);
      expect(sentForm).toHaveBeenCalledTimes(times);
      expect(http.post).toHaveBeenCalledTimes(1);
    }
  });

  test("a changed account shows at once, and coins are spent only after a yes", async () => {
    page("");
    const { default: shop } = await import("../cursorEffect.service");
    const purchase = jest.spyOn(shop, "purchase").mockResolvedValue({ remainingCoins: 50 });
    jest.spyOn(shop, "equip").mockResolvedValue({ cursorEffectId: "sakura" });
    const onAccount = jest.fn();
    const session = { history: [], userId: "A", onAccount };
    http.post.mockResolvedValueOnce(reply({ reply: "Xong.", commands: [command("ACCOUNT", { cursorEffectId: "halloween" })] }));
    await say("đổi con trỏ bí ngô", session);
    expect(onAccount).toHaveBeenLastCalledWith({ cursorEffectId: "halloween" });
    const offer = reply({ reply: "Bạn có muốn mua không?", commands: [command("CONFIRM", { kind: "BUY_EFFECT", effectId: "sakura", question: "Bạn có muốn mua không?" })] });
    http.post.mockResolvedValueOnce(offer);
    await say("đổi con trỏ hoa anh đào", session);
    await say("không", session);
    http.post.mockResolvedValueOnce(offer);
    await say("đổi con trỏ hoa anh đào", session);
    session.userId = "B";
    await say("có", session);
    expect(purchase).not.toHaveBeenCalled();
    session.userId = "A";
    http.post.mockResolvedValueOnce(offer);
    await say("đổi con trỏ hoa anh đào", session);
    await say("có", session);
    expect(purchase).toHaveBeenCalledWith("sakura");
    expect(onAccount).toHaveBeenLastCalledWith({ cursorEffectId: "sakura", coin: 50 });
  });
});

describe("the answer to a question Timi asked", () => {
  const question = "Giá 400 xu. Bạn có muốn mua không?";
  const offer = { action: "VOICE_CMD_CONFIRM", payload: { kind: "BUY_EFFECT", effectId: "crystal", question } };
  const signal = new AbortController().signal;
  // Each later item is what the server says to the next sentence.
  const start = async (...server) => {
    const { default: shop } = await import("../cursorEffect.service");
    const purchase = jest.spyOn(shop, "purchase").mockResolvedValue({ remainingCoins: 50 });
    purchase.mockClear();
    jest.spyOn(shop, "equip").mockResolvedValue({ cursorEffectId: "crystal" });
    http.post.mockReset();
    for (const data of [{ reply: question, commands: [offer] }, ...server]) http.post.mockResolvedValueOnce({ data: { success: true, commands: [], ...data } });
    const session = { history: [], userId: "A", onAccount: jest.fn() };
    const say = text => runCommand(text, session, jest.fn(), signal);
    await say("tôi muốn đổi qua bông tuyết");
    return { say, session, purchase };
  };

  test.each([["có", 1], ["đồng ý", 1], ["không", 0], ["thôi", 0]])("a bare %s is settled at once", async (text, times) => {
    const { say, purchase } = await start();
    await say(text);
    expect(purchase).toHaveBeenCalledTimes(times);
    expect(http.post).toHaveBeenCalledTimes(1);
  });

  test.each([["YES", 1], ["NO", 0]])("any other words are read by the server: %s", async (answer, times) => {
    const { say, purchase } = await start({ answer });
    await say("nhiêu đó thì được, quất luôn");
    expect(http.post.mock.calls[1][1].context.question).toBe(question);
    expect(purchase).toHaveBeenCalledTimes(times);
  });

  test("an unclear answer is asked once more, and never spends anything", async () => {
    const { say, session, purchase } = await start({ answer: "UNCLEAR" }, { answer: "UNCLEAR" });
    expect(await say("ờm để coi")).toBe("Em chưa nghe rõ. " + question);
    expect(session.pending).not.toBeNull();
    expect(await say("ờm để coi")).toMatch(/không làm nữa/);
    expect(session.pending).toBeNull();
    expect(purchase).not.toHaveBeenCalled();
  });

  test("a different wish is answered as such, and a yes for another account buys nothing", async () => {
    const other = await start({ reply: "Đom Đóm Bay giá 300 xu." });
    expect(await other.say("đổi qua đom đóm đi")).toBe("Đom Đóm Bay giá 300 xu.");
    const moved = await start({ answer: "YES" });
    moved.session.userId = "B";
    await moved.say("chốt");
    for (const { purchase } of [other, moved]) expect(purchase).not.toHaveBeenCalled();
  });
});

describe("asking before the sentence is surely over", () => {
  const signal = new AbortController().signal;
  const fresh = () => ({ history: [] });
  const say = (text, session) => runCommand(text, session, jest.fn(), signal);
  beforeEach(() => { http.post.mockReset(); window.history.pushState({}, "", "/"); });

  test("the same words use the answer already on its way, and nothing is heard before", async () => {
    let progress, finish;
    http.post.mockImplementationOnce((url, body, { onDownloadProgress }) => {
      progress = text => onDownloadProgress({ event: { target: { responseText: text } } });
      return new Promise(resolve => { finish = resolve; });
    });
    const session = { ...fresh(), onSay: jest.fn() };
    startEarly("phim nào hợp xem tối nay", session, signal);
    startEarly("Phim nào hợp xem tối nay.", session, signal);
    progress('{"say":"Tối nay hợp Mai."}\n');
    expect(session.onSay).not.toHaveBeenCalled();
    const answer = say("Phim nào hợp xem tối nay?", session);
    expect(session.onSay).toHaveBeenCalledWith("Tối nay hợp Mai.");
    finish({ data: { success: true, reply: "Tối nay hợp Mai." } });
    expect(await answer).toBe("Tối nay hợp Mai.");
    expect(http.post).toHaveBeenCalledTimes(1);
    expect(http.post.mock.calls[0][1].context.early).toBe(true);
  });

  test("other words, a refusal to act early and a failure all ask properly", async () => {
    for (const [early, heard] of [[{ data: { again: true } }, "phim nào hợp"], [Error("x"), "phim nào hợp"], [{ data: { reply: "cũ" } }, "phim nào hợp trẻ em"]]) {
      http.post.mockReset();
      if (early instanceof Error) http.post.mockRejectedValueOnce(early);
      else http.post.mockResolvedValueOnce(early);
      http.post.mockResolvedValueOnce({ data: { success: true, reply: "mới" } });
      const session = fresh();
      startEarly("phim nào hợp", session, signal);
      expect(await say(heard, session)).toBe("mới");
      expect(http.post.mock.calls[1][1].context.early).toBeUndefined();
      expect(http.post.mock.calls[0][2].signal.aborted).toBe(heard !== "phim nào hợp");
    }
  });

  test("nothing goes out for what the page answers itself, and a sentence costs two at most", () => {
    const quiet = { ...fresh(), pending: {} };
    startEarly("phim nào hợp", quiet, signal);
    const session = fresh();
    for (const text of ["dừng phim", "bình luận phim hay quá", "đừng mở phim", "thôi", "tua", "về trang chủ"]) startEarly(text, session, signal);
    expect(http.post).not.toHaveBeenCalled();
    http.post.mockResolvedValue({ data: {} });
    for (const text of ["phim nào", "phim nào hợp", "phim nào hợp trẻ em"]) startEarly(text, session, signal);
    expect(http.post).toHaveBeenCalledTimes(2);
  });
});
