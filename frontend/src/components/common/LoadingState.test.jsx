import React from "react";
import { render, screen } from "@testing-library/react";
import ThemeContext, { themes } from "contexts/ThemeContext";
import LoadingState, { BarSpinner, PageSpinner } from "./LoadingState";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));

test("Christmas page loading uses a snowman and accessible status", () => {
  const { container } = render(<ThemeContext.Provider value={{ theme: themes.christmas }}><LoadingState /></ThemeContext.Provider>);
  expect(container.querySelector(".snowman-loader")).toBeTruthy();
  expect(screen.getByRole("status").textContent).toContain("Đang tải");
});

test("Halloween page loading uses the ghost loader", () => {
  const { container } = render(<ThemeContext.Provider value={{ theme: themes.halloween }}><LoadingState /></ThemeContext.Provider>);
  expect(container.querySelector(".ghost-loader")).toBeTruthy();
  expect(container.querySelector(".snowman-loader")).toBeNull();
  expect(screen.getByRole("status").textContent).toContain("Đang tải");
});

test("turning the theme off restores the default loader", () => {
  const { container, rerender } = render(<ThemeContext.Provider value={{ theme: themes.christmas }}><LoadingState /></ThemeContext.Provider>);
  rerender(<ThemeContext.Provider value={{ theme: themes.default }}><LoadingState /></ThemeContext.Provider>);
  expect(container.querySelector(".snowman-loader")).toBeNull();
  expect(container.querySelector(".loading-bars")).toBeTruthy();
});

test("button loading stays compact even in Christmas theme", () => {
  const { container } = render(<ThemeContext.Provider value={{ theme: themes.christmas }}><BarSpinner className="w-4 h-4" /></ThemeContext.Provider>);
  expect(container.querySelector(".snowman-loader")).toBeNull();
  expect(screen.getByRole("status")).toBeTruthy();
});

test("loading also works outside a theme provider", () => {
  render(<LoadingState />);
  expect(screen.getByRole("status")).toBeTruthy();
});

test("a section waits with the same seasonal art as a page, only smaller and centred", () => {
  const { container } = render(<ThemeContext.Provider value={{ theme: themes.christmas }}><PageSpinner compact /></ThemeContext.Provider>);
  expect(container.querySelector(".loader-compact .snowman-loader")).toBeTruthy();
  expect(screen.getByRole("status").className).toContain("items-center");
});

test("without a season the section loader is still centred", () => {
  const { container } = render(<ThemeContext.Provider value={{ theme: themes.default }}><PageSpinner compact /></ThemeContext.Provider>);
  expect(container.querySelector(".loading-bars")).toBeTruthy();
  expect(container.firstChild.className).toContain("items-center");
});
