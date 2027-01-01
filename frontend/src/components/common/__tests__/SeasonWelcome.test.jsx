import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import ThemeContext, { themes } from "contexts/ThemeContext";
import SeasonWelcome from "../SeasonWelcome";

const show = (currentTheme = "tet", extra = {}) => render(
  <ThemeContext.Provider value={{ currentTheme, theme: themes[currentTheme], isThemeEnabled: true, loading: false, ...extra }}>
    <SeasonWelcome />
  </ThemeContext.Provider>,
);
// In steps, so that timers started by a re-render run too.
const wait = (ms) => { for (let t = 0; t < ms; t += 100) act(() => { jest.advanceTimersByTime(100); }); };

beforeEach(() => {
  localStorage.clear();
  jest.useFakeTimers();
  HTMLCanvasElement.prototype.getContext = () => null;
  jest.setSystemTime(new Date("2027-01-10T12:00:00+07:00"));
});
afterEach(() => jest.useRealTimers());

test("greets the first visit under the Tết theme, and only that one", () => {
  const first = show();
  const dialog = screen.getByRole("dialog", { name: /Chúc mừng năm mới/ });
  expect(dialog.textContent).toContain("Đinh Mùi");
  expect(document.documentElement.classList.contains("season-welcome-open")).toBe(true);

  expect(dialog.textContent).toContain("2027");
  wait(6000);
  fireEvent.click(screen.getByRole("button", { name: "Mở cửa vào xem phim" }));
  expect(document.documentElement.classList.contains("season-welcome-open")).toBe(false);
  wait(1500);
  expect(screen.queryByRole("dialog")).toBeNull();

  first.unmount();
  show();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Escape skips it, and it opens the site by itself when left alone", () => {
  const { unmount } = show();
  fireEvent.keyDown(document, { key: "Escape" });
  wait(1500);
  expect(screen.queryByRole("dialog")).toBeNull();
  unmount();

  localStorage.clear();
  show();
  wait(30000);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("stays away from other themes and from the rest of the year", () => {
  show("default");
  expect(screen.queryByRole("dialog")).toBeNull();
  jest.setSystemTime(new Date("2027-06-10T12:00:00+07:00"));
  show();
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a brand new visitor sees a dark screen, not the plain site, until the theme is known", () => {
  const { container } = show("default", { loading: true });
  expect(document.querySelector(".season-welcome")).toBeTruthy();
  wait(2000);
  expect(document.querySelector(".season-welcome")).toBeNull();
  expect(container).toBeTruthy();
});

test("holds the curtain until the page behind it has finished loading", () => {
  const site = document.body.appendChild(Object.assign(document.createElement("div"), { id: "root", innerHTML: '<i data-page-loader></i>' }));
  show();
  fireEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
  wait(2000);
  expect(screen.getByRole("dialog")).toBeTruthy();
  site.innerHTML = "";
  wait(1600);
  expect(screen.queryByRole("dialog")).toBeNull();
  site.remove();
});
