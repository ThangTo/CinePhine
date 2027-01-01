import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { FiChevronDown } from "react-icons/fi";
import "styles/tooltip.css";
import "styles/select.css";

const GAP = 6;
const EDGE = 8;
const MAX_HEIGHT = 320;
const SIZES = { sm: "py-2 px-3 text-sm", md: "py-3 px-4 text-base", lg: "py-4 px-5 text-lg" };

const normalize = (option) =>
  typeof option === "object" && option !== null
    ? { value: option.value, label: String(option.label || option.value) }
    : { value: option, label: String(option) };

// Below the button, or above it when there is more room there.
const place = (menu, anchor) => {
  const box = anchor.getBoundingClientRect();
  const below = window.innerHeight - box.bottom - GAP - EDGE;
  const above = box.top - GAP - EDGE;
  const goesUp = below < Math.min(MAX_HEIGHT, menu.scrollHeight) && above > below;
  menu.style.minWidth = `${box.width}px`;
  menu.style.maxHeight = `${Math.max(120, Math.min(MAX_HEIGHT, goesUp ? above : below))}px`;
  const left = box.left + (box.width - menu.offsetWidth) / 2;
  menu.style.left = `${Math.max(EDGE, Math.min(left, window.innerWidth - menu.offsetWidth - EDGE))}px`;
  menu.style.top = `${goesUp ? box.top - GAP - menu.offsetHeight : box.bottom + GAP}px`;
  menu.dataset.side = goesUp ? "top" : "bottom";
};

/**
 * The site's select box. Its menu takes the season's colours and charm, and opens in the browser's
 * top layer, so no scrolling or clipped parent can cut it.
 * @param {Object} props
 * @param {string|number} props.value - Selected value
 * @param {Function} props.onChange - Called with the chosen value (not an event)
 * @param {Array<{value: string|number, label: string}>|Array<string|number>} props.options
 * @param {"field"|"plain"} props.variant - "plain" is only text and an arrow, for headings
 * @param {string} props.className - Extra classes for the button
 * @param {string} props.width - Width class (default: "w-full")
 * @param {string} props.name - Adds a hidden input for form submission
 * @param {string} props.id - Id of the button, for a label's htmlFor
 * @param {string} props.bgColor - Background class of the button
 * @param {"sm"|"md"|"lg"} props.size
 * @param {boolean} props.searchable - Adds a search box above the options
 */
const Select = ({
  value,
  onChange,
  options = [],
  placeholder = "Chọn...",
  disabled = false,
  variant = "field",
  className = "",
  width = "w-full",
  name,
  id,
  bgColor = "bg-black/20",
  size = "md",
  searchable = false,
  "aria-label": ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const wrapper = useRef(null);
  const button = useRef(null);
  const menu = useRef(null);
  const listId = useId();

  const all = options.map(normalize);
  const shown = searchable ? all.filter(({ label }) => label.toLowerCase().includes(query.trim().toLowerCase())) : all;
  const selected = all.find((option) => option.value === value);
  const expanded = isOpen && !disabled;

  const open = () => {
    setQuery("");
    setActive(all.findIndex((option) => option.value === value));
    setIsOpen(true);
  };
  const close = () => setIsOpen(false);
  const choose = (option) => {
    close();
    button.current?.focus();
    if (option.value !== value) onChange?.(option.value);
  };

  useLayoutEffect(() => {
    if (!expanded) return undefined;
    menu.current.showPopover?.();
    const update = () => menu.current && place(menu.current, button.current);
    update();
    const onDown = (event) => { if (!wrapper.current?.contains(event.target)) setIsOpen(false); };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [expanded]);

  useEffect(() => {
    if (expanded) menu.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [expanded, active]);

  const onKeyDown = (event) => {
    const { key } = event;
    if (!expanded) {
      if (!["Enter", " ", "ArrowDown", "ArrowUp"].includes(key)) return;
      event.preventDefault();
      if (!disabled) open();
      return;
    }
    if (key === "Tab") return close();
    const last = shown.length - 1;
    const moves = { ArrowDown: Math.min(last, active + 1), ArrowUp: Math.max(0, active - 1), ...(searchable ? {} : { Home: 0, End: last }) };
    if (key in moves) setActive(moves[key]);
    else if (key === "Enter" || (key === " " && !searchable)) { if (shown[active]) choose(shown[active]); }
    else if (key === "Escape") { close(); button.current?.focus(); }
    else return;
    event.preventDefault();
    event.stopPropagation(); // Escape closes the menu, not the dialog around it
  };

  const activeId = expanded && shown[active] ? `${listId}-${active}` : undefined;
  const look = variant === "plain"
    ? "select-plain"
    : `select-field border ${bgColor} ${SIZES[size]}`;

  return (
    <div
      ref={wrapper}
      className={`relative ${width}`}
      onKeyDown={onKeyDown}
      onBlur={(event) => { if (event.relatedTarget && !wrapper.current.contains(event.relatedTarget)) close(); }}
    >
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      <button
        ref={button}
        type="button"
        id={id}
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={searchable ? undefined : activeId}
        disabled={disabled}
        onClick={() => (expanded ? close() : open())}
        className={`select-button ${look} ${className}`}
      >
        <span className={`truncate ${selected ? "" : "text-gray-400"}`}>{selected ? selected.label : placeholder}</span>
        <FiChevronDown className="select-arrow" size={18} aria-hidden="true" />
      </button>

      {expanded && (
        <div ref={menu} popover="manual" className="select-menu">
          {searchable && (
            <input
              type="text"
              className="select-search"
              value={query}
              autoFocus
              placeholder="Tìm kiếm..."
              aria-label="Tìm trong danh sách"
              aria-controls={listId}
              aria-activedescendant={activeId}
              onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            />
          )}
          <ul id={listId} role="listbox" aria-label={ariaLabel || placeholder} className="select-list custom-scrollbar">
            {shown.length === 0 && <li className="select-empty">{query ? "Không tìm thấy kết quả" : "Không có tùy chọn"}</li>}
            {shown.map((option, index) => (
              <li
                key={`${option.value}-${index}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={option.value === value}
                data-active={index === active}
                className="select-option"
                onPointerDown={(event) => event.preventDefault()}
                onMouseDown={(event) => event.preventDefault()}
                onPointerMove={() => index !== active && setActive(index)}
                onClick={() => choose(option)}
              >
                {option.label}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default Select;
