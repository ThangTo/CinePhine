import { fireEvent, render, screen } from "@testing-library/react";
import Select from "../Select";

const options = [{ value: 1, label: "Một" }, { value: 2, label: "Hai" }, { value: 3, label: "Ba" }];
const setup = (props) => {
  const onChange = jest.fn();
  const onOuterKey = jest.fn();
  render(<div onKeyDown={onOuterKey}><Select aria-label="Số" value={2} options={options} onChange={onChange} {...props} /><p>ngoài</p></div>);
  return { onChange, onOuterKey, box: screen.getByRole("combobox", { name: "Số" }) };
};
const key = (name) => fireEvent.keyDown(document.activeElement, { key: name });

it("opens on a click, marks the current choice and reports the new one with its own type", () => {
  const { onChange, box } = setup();
  expect(box.textContent).toBe("Hai");
  fireEvent.click(box);
  expect(screen.getByRole("option", { selected: true }).textContent).toBe("Hai");
  fireEvent.click(screen.getByRole("option", { name: "Ba" }));
  expect(onChange).toHaveBeenCalledWith(3);
  expect(screen.queryByRole("listbox")).toBeNull();
});

it("works from the keyboard, starting at the current choice", () => {
  const { onChange, box } = setup();
  box.focus();
  key("ArrowDown");
  key("ArrowUp");
  expect(document.getElementById(box.getAttribute("aria-activedescendant")).textContent).toBe("Một");
  key("Enter");
  expect(onChange).toHaveBeenCalledWith(1);
});

it("Escape closes only the menu, and so does a click elsewhere", () => {
  const { onOuterKey, onChange, box } = setup();
  box.focus();
  fireEvent.click(box);
  key("Escape");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(onOuterKey).not.toHaveBeenCalled();
  fireEvent.click(box);
  fireEvent.pointerDown(screen.getByText("ngoài"));
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(onChange).not.toHaveBeenCalled();
});

it("does not open while disabled, and can search", () => {
  const { box } = setup({ disabled: true });
  fireEvent.click(box);
  expect(screen.queryByRole("listbox")).toBeNull();
  render(<Select value="" options={options} searchable placeholder="Tìm số" />);
  fireEvent.click(screen.getByText("Tìm số"));
  fireEvent.change(screen.getByLabelText("Tìm trong danh sách"), { target: { value: "ba" } });
  expect(screen.getAllByRole("option")).toHaveLength(1);
});
