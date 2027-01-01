import { act, render, screen } from "@testing-library/react";
import ThemeContext, { themes } from "contexts/ThemeContext";
import { PageSpinner } from "../LoadingState";
import ThemeDecorations from "../ThemeDecorations";
import Chatbot from "components/chatbot/Chatbot";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("react-router-dom", () => ({ useLocation: () => ({ pathname: "/" }), useNavigate: () => () => {} }), { virtual: true });
jest.mock("hooks/useChatStream", () => ({
  __esModule: true,
  default: () => ({ messages: [{ id: "welcome", role: "assistant", content: "Xin chào!" }], send() {}, stop() {}, reset() {} }),
}));

const show = (ui, name = "tet") => render(
  <ThemeContext.Provider value={{ theme: themes[name], currentTheme: name }}>{ui}</ThemeContext.Provider>
).container;
const resize = (width) => { window.innerWidth = width; };
const scrollTo = (y) => act(() => { window.scrollY = y; window.dispatchEvent(new Event("scroll")); });

beforeEach(() => {
  Element.prototype.scrollTo = () => {}; // jsdom has none
  resize(1280);
  window.scrollY = 0;
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
});

test("waits with a lucky envelope", () => {
  expect(show(<PageSpinner />).querySelector(".tet-loader")).toBeTruthy();
});

test("the goat greets in the chatbot, and only for Tết", () => {
  const tet = show(<Chatbot />);
  expect(tet.querySelector("#chatbot-toggler .tet-goat")).toBeTruthy();
  expect(screen.getByText(/Chúc mừng năm mới/)).toBeTruthy();
  expect(screen.getByText("Hài Tết cả nhà")).toBeTruthy();
  const plain = show(<Chatbot />, "default");
  expect(plain.querySelector(".tet-goat")).toBeNull();
  expect(plain.textContent).toContain("Xin chào!");
});

test("every hanging decoration stays while the page scrolls", () => {
  const box = show(<ThemeDecorations theme="tet" />).querySelector(".theme-decorations");
  const className = box.className;
  scrollTo(400);
  expect(box.className).toBe(className);
  expect(box.querySelectorAll(".tet-lantern-body svg")).toHaveLength(6);
  expect(box.querySelectorAll(".tet-red-envelope")).toHaveLength(4);
  expect(box.querySelectorAll(".tet-firecracker-body-v2")).toHaveLength(2);
  expect(box.querySelectorAll(".tet-branch")).toHaveLength(2);
});

test("phones get one blossom branch and nothing to drag", () => {
  resize(375);
  const box = show(<ThemeDecorations theme="tet" />);
  expect(box.querySelectorAll(".tet-branch")).toHaveLength(1);
  expect(box.querySelector(".tet-lantern-anchor")).toBeNull();
});
