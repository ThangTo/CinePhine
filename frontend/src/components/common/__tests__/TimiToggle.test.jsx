import { fireEvent, render, screen } from "@testing-library/react";
import { useVoice } from "contexts/VoiceContext";
import TimiToggle from "../TimiToggle";

jest.mock("services/utils/apiRequest", () => ({ __esModule: true, default: jest.fn() }));
jest.mock("contexts/VoiceContext", () => ({ useVoice: jest.fn() }));

test.each([
  [{ isEnabled: false }, "false", "off"],
  [{ isEnabled: true, isModelLoaded: false }, "true", "loading"],
  [{ isEnabled: true, isModelLoaded: true }, "true", "idle"],
])("the switch tells its state: %o", (state, checked, phase) => {
  const toggleVoice = jest.fn();
  useVoice.mockReturnValue({ toggleVoice, ...state });
  const { container } = render(<TimiToggle />);
  const button = screen.getByRole("switch", { name: /Timi/ });
  expect(button.getAttribute("aria-checked")).toBe(checked);
  expect(container.querySelector(".timi-orb").dataset.phase).toBe(phase);
  fireEvent.click(button);
  expect(toggleVoice).toHaveBeenCalledTimes(1);
});
