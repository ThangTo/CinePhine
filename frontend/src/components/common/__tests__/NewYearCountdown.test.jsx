import { act, render, screen } from "@testing-library/react";
import NewYearCountdown from "../NewYearCountdown";

// Midnight that opens 6/2/2027 in Vietnam.
const MIDNIGHT = Date.parse("2027-02-05T17:00:00Z");
const showAt = (time) => { jest.setSystemTime(time); return render(<NewYearCountdown />).baseElement; };
const tick = (ms) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => {
  jest.useFakeTimers("modern");
  HTMLCanvasElement.prototype.getContext = () => null;
  window.matchMedia = (query) => ({ matches: false, media: query });
});
afterEach(() => jest.useRealTimers());

test("stays hidden until the last day of the lunar year", () => {
  expect(showAt(MIDNIGHT - 25 * 3600e3).textContent).toBe("");
  expect(showAt(MIDNIGHT + 3600e3).textContent).toBe("");
});

test("appears by itself when the last day starts while the page is open", () => {
  const view = showAt(MIDNIGHT - 24 * 3600e3 - 30000);
  expect(view.textContent).toBe("");
  tick(31000);
  expect(view.textContent).toContain("23:59:59");
});

test("counts down on New Year's Eve, with big numbers in the last ten seconds", () => {
  const view = showAt(MIDNIGHT - (2 * 3600 + 5 * 60 + 9) * 1000);
  expect(view.textContent).toContain("02:05:09");
  tick((2 * 3600 + 5 * 60 + 2) * 1000);
  expect(view.querySelector(".newyear-last b").textContent).toBe("7");
});

test("greets at midnight, then leaves", () => {
  const view = showAt(MIDNIGHT - 1000);
  tick(1000);
  expect(screen.getByText("Đinh Mùi 2027")).toBeTruthy();
  expect(view.querySelector("canvas")).toBeTruthy();
  tick(30000);
  expect(view.textContent).toBe("");
});

test("someone arriving a few minutes late still gets the fireworks", () => {
  showAt(MIDNIGHT + 5 * 60e3);
  expect(screen.getByText("Đinh Mùi 2027")).toBeTruthy();
});
