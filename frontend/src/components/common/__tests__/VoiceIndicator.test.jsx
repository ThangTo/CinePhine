import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useVoice } from "contexts/VoiceContext";
import VoiceIndicator from "../VoiceIndicator";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("contexts/VoiceContext", () => ({ useVoice: jest.fn() }));

const show = (state) => {
  useVoice.mockReturnValue({ isEnabled: true, isModelLoaded: true, isListeningWake: true, setupProgress: null, lastTranscript: "", lastReply: "", ...state });
  return render(<VoiceIndicator />);
};
const phase = (view) => view.container.querySelector(".timi-orb")?.dataset.phase;

test.each([
  ["idle", {}],
  ["loading", { isModelLoaded: false }],
  ["loading", { setupProgress: 40 }],
  ["listening", { isListeningCommand: true }],
  ["thinking", { isThinking: true }],
  ["speaking", { lastTranscript: "Mình mở phim nhé.", lastReply: "Mình mở phim nhé." }],
  ["error", { voiceError: "Không mở được micro" }],
])("the orb moves as %s", (expected, state) => {
  expect(phase(show(state))).toBe(expected);
});

test("nothing shows when Timi is off or not listening", () => {
  expect(show({ isEnabled: false }).container.innerHTML).toBe("");
  expect(show({ isListeningWake: false }).container.innerHTML).toBe("");
});

test("setup says only what is being set up and how far it is", () => {
  const { container } = show({ setupProgress: 40 });
  expect(container.textContent).toBe("Đang thiết lập nhận diện giọng nói cho Timi40%");
  expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("40");
});

test("words are shown while listening, and the resting orb opens the guide", () => {
  const { unmount } = show({ isListeningCommand: true, lastTranscript: "mở phim" });
  expect(screen.getByRole("status").textContent).toContain("mở phim");
  unmount();
  const showOnboardingAgain = jest.fn();
  show({ showOnboardingAgain });
  fireEvent.click(screen.getByRole("button", { name: /hướng dẫn/i }));
  expect(showOnboardingAgain).toHaveBeenCalled();
});

// jsdom has no layout: give the orb's playground a size.
const size = { clientWidth: 1040, clientHeight: 740 };
beforeAll(() => Object.keys(size).forEach((name) =>
  Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => size[name] })));
afterAll(() => Object.keys(size).forEach((name) => delete HTMLElement.prototype[name]));
beforeEach(() => localStorage.clear());

const orbAt = (view) => {
  const { transform } = view.container.querySelector("[data-timi-orb]").style;
  return ["X", "Y"].map((axis) => Number(transform.match(new RegExp(`translate${axis}\\((-?[\\d.]+)px`))?.[1] || 0));
};

test("it moves up when the player's buttons are underneath, and back down", async () => {
  const bar = document.body.appendChild(document.createElement("div"));
  bar.dataset.playerControls = "";
  let top = 690;
  bar.getBoundingClientRect = () => ({ top, bottom: top + 48 });
  const view = show({});
  const area = view.container.firstChild;
  area.getBoundingClientRect = () => ({ bottom: 748 });
  const scroll = () => act(() => { window.dispatchEvent(new Event("scroll")); });
  scroll();
  await waitFor(() => expect(orbAt(view)).toEqual([0, -120]));
  top = 100;
  scroll();
  await waitFor(() => expect(orbAt(view)).toEqual([0, -12]));
  bar.remove();
});

test("it comes back where it was thrown, and its words open towards the middle", async () => {
  localStorage.setItem("timi_orb_spot", JSON.stringify({ x: 1, y: 1 }));
  const view = show({ isThinking: true, lastTranscript: "mở phim" });
  await waitFor(() => expect(orbAt(view)).toEqual([988, -688]));
  expect(view.container.querySelector("[data-timi-orb]").dataset.side).toBe("right");
});

test.each(["nonsense", "null", '{"x":"a","y":1}', '{"x":9,"y":-4}'])("a broken saved spot (%s) never puts it off screen", async (saved) => {
  localStorage.setItem("timi_orb_spot", saved);
  const view = show({});
  await waitFor(() => expect(view.container.querySelector("[data-timi-orb]").style.transform).not.toBe(""));
  await act(() => new Promise((done) => setTimeout(done, 50)));
  const [x, y] = orbAt(view);
  expect(x >= 0 && x <= 988 && y <= 0 && y >= -688).toBe(true);
});
