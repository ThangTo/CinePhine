import { act, render } from "@testing-library/react";
import TimiPointer from "../TimiPointer";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));

const tell = detail => {
  act(() => { window.dispatchEvent(new CustomEvent("TIMI_POINTER", { detail })); });
  return detail;
};
const pointer = () => document.querySelector("[data-timi-pointer]");

test("the pointer is there only while Timi presses, and never in the way of a click", () => {
  jest.useFakeTimers();
  const { unmount } = render(<TimiPointer />);
  expect(pointer()).toBeNull();
  expect(tell({ x: 50, y: 60 }).time).toBeGreaterThan(0);
  expect(pointer().className).toContain("pointer-events-none");
  expect(pointer().getAttribute("aria-hidden")).toBe("true");
  tell({ press: true });
  expect(pointer().dataset.pressed).toBe("true");
  tell({ end: true });
  act(() => { jest.advanceTimersByTime(2000); });
  expect(pointer()).toBeNull();
  unmount();
  expect(tell({ x: 1, y: 1 }).time).toBeUndefined();
  jest.useRealTimers();
});
