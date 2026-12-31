import { converse } from "../timiTurn";
import { isControl, isDone, isGoodbye, quickCommand } from "../timiCommands";
jest.mock("../../lib/axios", () => ({ post: jest.fn() }));

// Each entry is what the microphone hears next. An Error is thrown, as the speech engine does.
const talk = async (heard, { audible = false, asks = [], session = {} } = {}) => {
  const done = [], waits = [];
  const listen = jest.fn(async (timeout) => {
    waits.push(timeout);
    const next = heard.shift() ?? new Error("no-speech");
    if (next instanceof Error) throw next;
    return next;
  });
  const respond = async text => { done.push(text); return asks.includes(text); };
  const called = jest.fn();
  await converse(session, { listen, respond, called, audible: () => audible, timeout: 7000 });
  return { done, waits, session, called };
};

test("one call takes several commands and ends quietly on silence", async () => {
  const { done, waits } = await talk(["Tua tới 10 giây", "Tăng âm lượng", "Tìm phim hài"]);
  expect(done).toEqual(["Tua tới 10 giây", "Tăng âm lượng", "Tìm phim hài"]);
  expect(waits).toEqual([7000, 8000, 8000, 8000]);
});

test("saying goodbye ends the conversation without a reply", async () => {
  const { done } = await talk(["Dừng phim", "Cảm ơn Timi nhé", "Phát tiếp"]);
  expect(done).toEqual(["Dừng phim"]);
});

test("a refusal still answers a pending question", async () => {
  const { done } = await talk(["Bình luận hay quá", "Thôi"], { asks: ["Bình luận hay quá"], session: { pending: {} } });
  expect(done).toEqual(["Bình luận hay quá", "Thôi"]);
});

test("film dialogue is ignored between commands, but controls still work", async () => {
  const { done } = await talk(["Mở phim Trục Ngọc", "Anh đi đâu đấy?", new Error("unclear"), "Tua tới 10 giây", "Em yêu anh"],
    { audible: true });
  expect(done).toEqual(["Mở phim Trục Ngọc", "Tua tới 10 giây"]);
});

test("the answer to a question is heard even while a film plays", async () => {
  const { done, waits } = await talk(["Xem phim", "Trục Ngọc"], { audible: true, asks: ["Xem phim"] });
  expect(done).toEqual(["Xem phim", "Trục Ngọc"]);
  expect(waits[1]).toBe(10000);
});

test("ignored dialogue does not extend the wait", async () => {
  let now = 0;
  const clock = jest.spyOn(Date, "now").mockImplementation(() => now);
  const waits = [];
  try {
    await converse({}, { audible: () => true, timeout: 7000, respond: async () => false, listen: async ms => {
      waits.push(ms);
      if (waits.length > 1) now += 3000;
      return waits.length > 1 ? "Em yêu anh" : "Dừng phim";
    } });
  } finally { clock.mockRestore(); }
  expect(waits).toEqual([7000, 8000, 5000, 2000]);
});

test("unclear words are an error only right after the call, other errors always are", async () => {
  await expect(talk([new Error("unclear")])).rejects.toThrow("unclear");
  await expect(talk(["Dừng phim", new Error("unclear")])).resolves.toBeDefined();
  await expect(talk(["Dừng phim", new Error("audio-capture")])).rejects.toThrow("audio-capture");
});

test.each(["Dừng phim", "Tua lùi 30 giây", "Tăng âm lượng", "Tập tiếp theo", "Dừng phim rồi tắt tiếng"])(
  "%s is a clear control", text => expect(isControl(text)).toBe(true));
test.each(["", "Khoan đã", "Im lặng", "Xem", "Về trang chủ", "Đừng dừng phim", "Bình luận dừng phim",
  "Dừng phim rồi tìm phim hài", "Anh sẽ quay lại"])("%s could be film dialogue", text =>
  expect(isControl(text)).toBe(false));

test("only plain confirmations are left unspoken", () => {
  for (const text of ["Dạ, em tua ngay!", "Dạ được ạ!", "Đã đổi bản tiếng.", "Đã chuyển sang tập 12."])
    expect([text, isDone(text)]).toEqual([text, true]);
  for (const text of ["Bạn đang xem tập 3.", "Âm lượng đã tối đa rồi.", "Phim đang tải.",
    "Em chưa nghe rõ, bạn nói lại nhé!", "Bạn cần mở phim trước nhé!", ""])
    expect([text, isDone(text)]).toEqual([text, false]);
});

test("goodbye is a whole sentence, not part of a command", () => {
  for (const text of ["Thôi", "Cảm ơn", "Cám ơn em nhé", "Xong rồi"]) expect(isGoodbye(text)).toBe(true);
  for (const text of ["Mở phim Cảm ơn anh", "Dừng lại", "Thôi mở phim khác"]) expect(isGoodbye(text)).toBe(false);
});

test.each([false, true])("calling Timi again opens a full turn instead of being a command (film audible: %s)", async audible => {
  const { done, called } = await talk(["Dừng phim", "Hây, mỹ.", "Tìm phim hài"], { audible });
  expect(done).toEqual(["Dừng phim", "Tìm phim hài"]);
  expect(called).toHaveBeenCalledTimes(1);
});

test("a name inside a command, or a number as an answer, is not a new call", async () => {
  expect((await talk(["Dừng phim", "Timi ơi tua tới 10 giây"])).done).toHaveLength(2);
  expect((await talk(["Tìm phim hài", "Hai"])).done).toEqual(["Tìm phim hài", "Hai"]);
});

test("the seek command survives how the local engine mishears it", () => {
  for (const text of ["Tôi tới mười giây.", "Thuê tới mười giây.", "Thưa tới mười giây"]) expect(isControl(text)).toBe(true);
  expect(isControl("Tôi tới nhà em")).toBe(false);
});

test.each(["Dình phim", "Nhìn phim", "Dừng phim này"])("%s is how the local engine hears \"Dừng phim\"", text => {
  expect(quickCommand(text)?.action).toBe("VOICE_CMD_PAUSE");
});
test("a longer sentence about watching is not a pause", () => {
  expect(quickCommand("Nhìn phim này buồn quá")).toBeNull();
});
