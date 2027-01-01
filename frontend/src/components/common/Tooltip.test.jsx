import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import Tooltip, { TooltipLayer } from "./Tooltip";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const over = (element, pointerType = "mouse") => {
  const event = new MouseEvent("pointerover", { bubbles: true });
  Object.defineProperty(event, "pointerType", { value: pointerType });
  act(() => { element.dispatchEvent(event); });
};
const wait = (ms = 400) => act(() => { jest.advanceTimersByTime(ms); });
const tip = () => screen.queryByRole("tooltip")?.textContent;

test("a title shows in the site's own bubble, never in the browser's", () => {
  render(<><TooltipLayer /><button title="Tắt theme"><i /></button><p>ngoài</p></>);
  const button = screen.getByRole("button");
  over(button.firstChild);
  expect(button.hasAttribute("title")).toBe(false);
  expect(screen.getByRole("button", { name: "Tắt theme" })).toBe(button);
  expect(tip()).toBeUndefined();
  wait();
  expect(tip()).toBe("Tắt theme");

  over(screen.getByText("ngoài"));
  expect(tip()).toBeUndefined();
  expect(button.getAttribute("title")).toBe("Tắt theme");
  expect(button.hasAttribute("aria-label")).toBe(false);
});

test("the bubble follows a label that changes under the pointer", async () => {
  const view = (title) => <><TooltipLayer /><button title={title}>x</button></>;
  const { rerender } = render(view("Tắt theme"));
  const button = screen.getByRole("button");
  over(button);
  wait();
  await act(async () => { rerender(view("Bật theme")); });
  expect(tip()).toBe("Bật theme");
  expect(button.hasAttribute("title")).toBe(false);
  over(document.body);
  expect(button.getAttribute("title")).toBe("Bật theme");
});

test("the nearest label wins when labelled things are nested", () => {
  render(<><TooltipLayer /><div title="ngoài"><button title="trong"><i /></button></div></>);
  const button = screen.getByRole("button");
  over(button);
  over(button.firstChild);
  wait();
  expect(tip()).toBe("trong");
});

test("Tooltip works as a wrapper and hides on press, Escape and scroll", () => {
  render(<><TooltipLayer /><Tooltip text="Phụ đề"><button>CC</button></Tooltip></>);
  const button = screen.getByText("CC");
  [() => fireEvent.pointerDown(button), () => fireEvent.keyDown(button, { key: "Escape" }), () => fireEvent.scroll(document)].forEach((hide) => {
    over(document.body);
    over(button);
    wait();
    expect(tip()).toBe("Phụ đề");
    hide();
    expect(tip()).toBeUndefined();
  });
});

test("touch never opens a bubble", () => {
  render(<><TooltipLayer /><button title="Cài app">x</button></>);
  over(screen.getByRole("button"), "touch");
  wait();
  expect(tip()).toBeUndefined();
});

test("a tap opens the bubble only on things that ask for it", () => {
  render(<><TooltipLayer /><p title="Xem 7 ngày" data-tooltip-tap=""><i>huy hiệu</i></p><button title="Cài app">x</button></>);
  const touch = (element, type) => {
    const event = new MouseEvent(type, { bubbles: true });
    Object.defineProperty(event, "pointerType", { value: "touch" });
    act(() => { element.dispatchEvent(event); });
  };
  const tap = (element) => ["pointerover", "pointerdown", "pointerup", "pointerout"].forEach((type) => touch(element, type));
  tap(screen.getByText("huy hiệu"));
  expect(tip()).toBe("Xem 7 ngày");
  tap(screen.getByRole("button"));
  expect(tip()).toBeUndefined();
  tap(screen.getByText("huy hiệu"));
  expect(tip()).toBe("Xem 7 ngày");
});
