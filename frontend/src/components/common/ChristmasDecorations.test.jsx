import React from "react";
import { render, screen } from "@testing-library/react";
import ChristmasDecorations from "./ChristmasDecorations";

const mockState = { pathname: "/" };
jest.mock("hooks/useAuth", () => ({
  __esModule: true,
  default: () => ({ user: null, openAuthModal: jest.fn(), updateUser: jest.fn() }),
}));
jest.mock("services/movie.service", () => ({ __esModule: true, default: { getByGenre: jest.fn() } }));
jest.mock("services/cursorEffect.service", () => ({
  __esModule: true,
  default: { getChristmasAdvent: jest.fn(), openChristmasAdvent: jest.fn(), equip: jest.fn() },
}));
jest.mock("effects/christmas", () => ({ ChristmasEffectFactory: jest.fn(() => () => {}) }), { virtual: true });
jest.mock("react-router-dom", () => ({
  useLocation: () => ({ pathname: mockState.pathname }),
  useNavigate: () => jest.fn(),
}), { virtual: true });

beforeAll(() => {
  window.matchMedia = (query) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} });
  HTMLCanvasElement.prototype.getContext = () => null;
});

const renderAt = (pathname) => {
  mockState.pathname = pathname;
  return render(<ChristmasDecorations />);
};

test("home page gets lights, snow, the sleigh panorama and the Advent launcher", () => {
  const slot = document.body.appendChild(Object.assign(document.createElement("div"), { className: "christmas-nightscape" }));
  const { container } = renderAt("/");
  // Bulbs ride the wire: three per sag across the viewport.
  expect(container.querySelectorAll(".xm-bulb").length).toBeGreaterThanOrEqual(3);
  expect(container.querySelectorAll(".xm-snow-far")).toHaveLength(2);
  expect(slot.querySelector(".xm-scape .xm-flight .xm-team")).toBeTruthy();
  expect(slot.querySelectorAll(".xm-deer")).toHaveLength(4);
  expect(slot.querySelector(".xm-deer--3 .xm-nose")).toBeTruthy();
  expect(slot.querySelector(".xm-scape-title").textContent).toBe("Giáng Sinh an lành");
  expect(screen.getByRole("button", { name: "Lịch Mùa Vọng" })).toBeTruthy();
  expect(document.getElementById("xmas-font")).toBeTruthy();
  slot.remove();
});

test("watch page keeps only the lights and snow", () => {
  const slot = document.body.appendChild(Object.assign(document.createElement("div"), { className: "christmas-nightscape" }));
  const { container } = renderAt("/watch/some-movie");
  expect(container.querySelector(".xm-lights")).toBeTruthy();
  expect(slot.querySelector(".xm-scape")).toBeNull();
  expect(screen.queryByRole("button", { name: "Lịch Mùa Vọng" })).toBeNull();
  slot.remove();
});

test("account pages hide the Advent launcher", () => {
  renderAt("/account");
  expect(screen.queryByRole("button", { name: "Lịch Mùa Vọng" })).toBeNull();
});
