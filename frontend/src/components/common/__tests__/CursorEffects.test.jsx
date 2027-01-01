import { render } from "@testing-library/react";
import ThemeContext, { themes } from "contexts/ThemeContext";
import CursorEffects from "../CursorEffects";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("contexts/CursorEffectContext", () => ({ CursorEffectProvider: ({ children }) => children, registerCursorEffect: () => {} }));

const trail = (name) => render(
  <ThemeContext.Provider value={{ theme: themes[name] }}><CursorEffects activeEffectId="christmas" /></ThemeContext.Provider>
).container.querySelector("canvas");

test("the Tết petals are the only cursor trail while that theme is on", () => {
  expect(trail("tet")).toBeNull();
});

test.each(["default", "christmas", "halloween", "newyear"])("the equipped effect still shows with the %s theme", (name) => {
  expect(trail(name)).toBeTruthy();
});
