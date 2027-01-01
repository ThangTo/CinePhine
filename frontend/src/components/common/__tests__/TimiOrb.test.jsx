import { render } from "@testing-library/react";
import ThemeContext, { themes } from "contexts/ThemeContext";
import TimiOrb from "../TimiOrb";
import { timiSkins } from "../timiSkins";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));

const wear = (currentTheme) =>
  render(<ThemeContext.Provider value={{ currentTheme }}><TimiOrb phase="idle" /></ThemeContext.Provider>).container;

// A new season fails here until Timi has something to wear for it.
test.each(Object.keys(themes).filter((name) => name !== "default"))("Timi dresses up for %s", (name) => {
  const view = wear(name);
  expect(view.querySelector(".timi-orb").dataset.skin).toBe(name);
  expect(view.querySelector(".timi-orb-costume").children.length).toBeGreaterThan(0);
  expect(view.querySelector(".timi-orb-face")).toBeTruthy();
});

test("every costume belongs to a real theme", () => {
  expect(Object.keys(themes)).toEqual(expect.arrayContaining(Object.keys(timiSkins)));
});

test.each(["default", "unknown", "constructor", undefined])("Timi looks the usual way for %s", (name) => {
  expect(wear(name).querySelector(".timi-orb").dataset.skin).toBe("default");
});

test("Timi also works outside the theme provider", () => {
  expect(render(<TimiOrb phase="off" />).container.querySelector(".timi-orb-costume")).toBeNull();
});
