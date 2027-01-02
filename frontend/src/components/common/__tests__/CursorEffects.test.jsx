import { render } from "@testing-library/react";
import ThemeContext, { themes } from "contexts/ThemeContext";
import CursorEffects from "../CursorEffects";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("contexts/CursorEffectContext", () => ({ CursorEffectProvider: ({ children }) => children, registerCursorEffect: () => {} }));

const trail = (name, effect = "halloween") => render(
  <ThemeContext.Provider value={{ theme: themes[name] }}><CursorEffects activeEffectId={effect} /></ThemeContext.Provider>
).container.querySelector("canvas");

test.each([undefined, "", "none"])("without a chosen effect (%p) only the theme's own trail runs", (effect) => {
  expect(trail("tet", effect ?? null)).toBeNull();
});

test.each(["tet", "default", "christmas", "halloween", "newyear"])("the effect the user chose shows with the %s theme", (name) => {
  expect(trail(name)).toBeTruthy();
});
