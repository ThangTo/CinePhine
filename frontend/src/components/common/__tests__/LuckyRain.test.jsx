import { act, fireEvent, render, screen } from "@testing-library/react";
import LuckyRain from "../LuckyRain";
import cursorEffectService from "services/cursorEffect.service";
import movieService from "services/movie.service";

const mockUpdateUser = jest.fn();
const mockOpenAuthModal = jest.fn();
const mockNavigate = jest.fn();
let mockUser = { _id: "u1", coin: 5 };
jest.mock("hooks/useAuth", () => ({ __esModule: true, default: () => ({ user: mockUser, updateUser: mockUpdateUser, openAuthModal: mockOpenAuthModal }) }));
let mockPath = "/watch/m1";
jest.mock("react-router-dom", () => ({ useNavigate: () => mockNavigate, useLocation: () => ({ pathname: mockPath }) }), { virtual: true });
jest.mock("services/movie.service", () => ({ __esModule: true, default: { getByGenre: jest.fn() } }));
jest.mock("services/cursorEffect.service", () => ({
  __esModule: true,
  default: { pingLuckyRain: jest.fn(), startLuckyRain: jest.fn(), claimLuckyRain: jest.fn(), claimGoat: jest.fn(), equip: jest.fn() },
}));

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });
const tick = async (ms) => {
  await flush();
  for (let left = ms; left > 0; left -= 1000) {
    act(() => { jest.advanceTimersByTime(1000); });
    await flush();
  }
};
const setVisible = (state) => Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
const bags = ["do", "chuc", "vang"];

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2027-01-10T12:00:00+07:00"));
  jest.clearAllMocks();
  localStorage.clear();
  movieService.getByGenre.mockResolvedValue({ data: [{ id: "m1", title: "Táo Quân" }] });
  mockUser = { _id: "u1", coin: 5 };
  mockPath = "/watch/m1";
  window.matchMedia = () => ({ matches: true }); // jsdom has none; "reduced motion" also keeps the canvas still
  setVisible("visible");
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: true });
  cursorEffectService.startLuckyRain.mockResolvedValue({ bags });
  cursorEffectService.claimLuckyRain.mockResolvedValue({ coins: 6, caught: 2, gift: null, coinBalance: 11 });
});
afterEach(() => jest.useRealTimers());

test("counts only while the page is visible, and offers the rain when ready", async () => {
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: false });
  render(<LuckyRain />);
  await tick(0);
  expect(cursorEffectService.pingLuckyRain).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button")).toBeNull();
  setVisible("hidden");
  await tick(120000);
  expect(cursorEffectService.pingLuckyRain).toHaveBeenCalledTimes(1);
  setVisible("visible");
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: true });
  await tick(60000);
  expect(screen.getByRole("button", { name: /Lộc tới rồi/ })).toBeTruthy();
});

test("guests are never counted", async () => {
  mockUser = null;
  render(<LuckyRain />);
  await tick(60000);
  expect(cursorEffectService.pingLuckyRain).not.toHaveBeenCalled();
});

test("stops counting once today's rain is claimed", async () => {
  cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: false, claimed: true });
  render(<LuckyRain />);
  await tick(180000);
  expect(cursorEffectService.pingLuckyRain).toHaveBeenCalledTimes(1);
});

test("pauses the film, counts down, rains for 10s, pays what was caught, then resumes", async () => {
  const video = document.body.appendChild(document.createElement("video"));
  Object.defineProperty(video, "paused", { value: false });
  video.pause = jest.fn();
  video.play = jest.fn(() => Promise.resolve());
  render(<LuckyRain />);
  await tick(0);
  fireEvent.click(screen.getByRole("button", { name: /Lộc tới rồi/ }));
  await tick(0);
  expect(video.pause).toHaveBeenCalled();
  expect(screen.getByText("3")).toBeTruthy();
  await tick(3000);
  const falling = screen.getAllByRole("button", { name: /Bao lì xì/ });
  expect(falling).toHaveLength(3);
  fireEvent.pointerDown(falling[0]);
  fireEvent.click(falling[0]); // the same tap also fires click
  fireEvent.pointerDown(falling[2]);
  await tick(10000);
  expect(cursorEffectService.claimLuckyRain).toHaveBeenCalledWith([0, 2]);
  expect(screen.getByText("+6 xu")).toBeTruthy();
  expect(mockUpdateUser).toHaveBeenCalledWith({ _id: "u1", coin: 11 });
  fireEvent.click(screen.getByRole("button", { name: "Nhận lộc" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(video.play).toHaveBeenCalled();
  video.remove();
});

test("a failed claim can be retried with the same bags", async () => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  cursorEffectService.claimLuckyRain.mockRejectedValueOnce(new Error("offline"));
  render(<LuckyRain />);
  await tick(0);
  fireEvent.click(screen.getByRole("button", { name: /Lộc tới rồi/ }));
  await tick(0);
  await tick(3000);
  fireEvent.pointerDown(screen.getAllByRole("button", { name: /Bao lì xì/ })[1]);
  await tick(10000);
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  await tick(0);
  expect(cursorEffectService.claimLuckyRain.mock.calls).toEqual([[[1]], [[1]]]);
  expect(screen.getByText("+6 xu")).toBeTruthy();
});

const play = async () => {
  await tick(0);
  fireEvent.click(screen.getByRole("button", { name: /Lộc tới rồi/ }));
  await tick(0);
  await tick(13000);
};

test("a Premium day shows in the summary and on the account at once", async () => {
  cursorEffectService.claimLuckyRain.mockResolvedValue({
    coins: 0, caught: 1, gift: "premium", coinBalance: 5, premiumExpiresAt: "2027-02-07T03:00:00Z",
  });
  render(<LuckyRain />);
  await play();
  expect(screen.getByText(/1 ngày Premium/)).toBeTruthy();
  expect(mockUpdateUser).toHaveBeenCalledWith({ _id: "u1", coin: 5, role: "premium", premiumExpiresAt: "2027-02-07T03:00:00Z" });
});

test("the summary suggests a film to open", async () => {
  render(<LuckyRain />);
  await play();
  fireEvent.click(screen.getByRole("button", { name: /Táo Quân/ }));
  expect(mockNavigate).toHaveBeenCalledWith("/movie/m1");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("the offer moves into the player while it is fullscreen", async () => {
  const player = document.body.appendChild(document.createElement("div"));
  render(<LuckyRain />);
  await tick(0);
  const setFullscreen = (element) => act(() => {
    Object.defineProperty(document, "fullscreenElement", { value: element, configurable: true });
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  setFullscreen(player);
  expect(player.contains(screen.getByRole("button", { name: /Lộc tới rồi/ }))).toBe(true);
  setFullscreen(null);
  expect(player.contains(screen.getByRole("button", { name: /Lộc tới rồi/ }))).toBe(false);
  player.remove();
});

test("guests get one invitation a day, which opens the login", async () => {
  mockUser = null;
  const first = render(<LuckyRain />);
  await tick(59000);
  expect(screen.queryByRole("button")).toBeNull();
  await tick(1000);
  fireEvent.click(screen.getByRole("button", { name: /Đăng nhập/ }));
  expect(mockOpenAuthModal).toHaveBeenCalledWith("login");
  first.unmount();
  render(<LuckyRain />);
  await tick(60000);
  expect(screen.queryByRole("button")).toBeNull();
});

describe("corner envelope", () => {
  beforeEach(() => { mockPath = "/"; });

  test("says how long is left, then one tap starts the rain, then it promises tomorrow", async () => {
    cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: false, seconds: 200, need: 600 });
    render(<LuckyRain />);
    await tick(0);
    fireEvent.click(screen.getByRole("button", { name: /Lì xì sau 7 phút/ }));
    expect(screen.getByRole("dialog", { name: "Lì xì ngày Tết" }).textContent).toMatch(/thêm 7 phút/);
    expect(cursorEffectService.startLuckyRain).not.toHaveBeenCalled();
    cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: true, seconds: 600, need: 600 });
    await tick(60000);
    await play();
    fireEvent.click(screen.getByRole("button", { name: "Nhận lộc" }));
    expect(screen.getByRole("button", { name: /Mai lại có lộc/ })).toBeTruthy();
  });

  test("guests can open it at once and log in from it", async () => {
    mockUser = null;
    render(<LuckyRain />);
    fireEvent.click(screen.getByRole("button", { name: /Đăng nhập săn lì xì/ }));
    fireEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(mockOpenAuthModal).toHaveBeenCalledWith("login");
  });
});

test("the seventh day unlocks Lộc Xuân, which one tap equips", async () => {
  cursorEffectService.claimLuckyRain.mockResolvedValue({ coins: 3, caught: 2, gift: null, coinBalance: 8, days: 7, needDays: 7, newlyUnlocked: true });
  cursorEffectService.equip.mockResolvedValue({ cursorEffectId: "loc-xuan" });
  render(<LuckyRain />);
  await play();
  fireEvent.click(screen.getByRole("button", { name: "Trang bị ngay" }));
  await tick(0);
  expect(cursorEffectService.equip).toHaveBeenCalledWith("loc-xuan");
  expect(mockUpdateUser).toHaveBeenLastCalledWith(expect.objectContaining({ cursorEffectId: "loc-xuan" }));
  expect(screen.getByRole("button", { name: "Đã trang bị" }).disabled).toBe(true);
});

test("before that, the summary counts the days", async () => {
  cursorEffectService.claimLuckyRain.mockResolvedValue({ coins: 3, caught: 2, gift: null, coinBalance: 8, days: 3, needDays: 7, newlyUnlocked: false });
  render(<LuckyRain />);
  await play();
  expect(screen.getByText(/3\/7 ngày nhận/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Trang bị ngay" })).toBeNull();
});

describe("Dê Vàng, from the first to the seventh day", () => {
  beforeEach(() => {
    mockPath = "/";
    cursorEffectService.pingLuckyRain.mockResolvedValue({ enabled: true, ready: true, goatReady: true });
  });

  test("the envelope gives the goat first, one tap equips it, then the rain is offered", async () => {
    cursorEffectService.claimGoat.mockResolvedValue({ newlyUnlocked: true });
    cursorEffectService.equip.mockResolvedValue({ cursorEffectId: "de-vang" });
    render(<LuckyRain />);
    await tick(0);
    fireEvent.click(screen.getByRole("button", { name: /Dê Vàng tới chơi/ }));
    await tick(0);
    expect(cursorEffectService.startLuckyRain).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Trang bị ngay" }));
    await tick(0);
    expect(cursorEffectService.equip).toHaveBeenCalledWith("de-vang");
    expect(mockUpdateUser).toHaveBeenLastCalledWith(expect.objectContaining({ cursorEffectId: "de-vang" }));
    fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
    expect(screen.getByRole("button", { name: /Lộc tới rồi/ })).toBeTruthy();
  });

  test("a failed gift can be asked for again", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    cursorEffectService.claimGoat.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ newlyUnlocked: true });
    render(<LuckyRain />);
    await tick(0);
    fireEvent.click(screen.getByRole("button", { name: /Dê Vàng tới chơi/ }));
    await tick(0);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /bấm lại nhé/ }));
    await tick(0);
    expect(screen.getByRole("dialog", { name: "Quà Dê Vàng" })).toBeTruthy();
  });

  test("guests are told to log in for it only on those days", () => {
    mockUser = null;
    jest.setSystemTime(new Date("2027-02-12T23:00:00+07:00"));
    const last = render(<LuckyRain />);
    expect(screen.getByRole("button", { name: /Đăng nhập nhận Dê Vàng/ })).toBeTruthy();
    last.unmount();
    jest.setSystemTime(new Date("2027-02-13T01:00:00+07:00"));
    render(<LuckyRain />);
    expect(screen.getByRole("button", { name: /Đăng nhập săn lì xì/ })).toBeTruthy();
  });
});
