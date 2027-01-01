import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useOverlayRoot from "hooks/useOverlayRoot";
import "styles/tooltip.css";

const SHOW_DELAY = 250;
// Moving along a row of buttons: the next bubble opens at once.
const WARM_TIME = 300;
const GAP = 10;
const EDGE = 8;
// Touch has no hover: a tap opens the bubble only where it cannot get in the way of a button.
const TAP_ANCHOR = "[data-tooltip-tap]";
const ANCHOR = "[data-tooltip], [title]:not(iframe)";

/** Labels whatever it wraps. An element that already has a plain `title` needs no wrapper. */
export default function Tooltip({ text, children, position = "top", className = "relative" }) {
  return <div className={className} data-tooltip={text || undefined} data-tooltip-side={position}>{children}</div>;
}

// While it is the current one, an element's `title` is parked in data-tooltip so the browser shows nothing.
const park = (target) => {
  const { element } = target;
  if (!element.hasAttribute("title")) return;
  const text = element.getAttribute("title");
  element.removeAttribute("title");
  element.setAttribute("data-tooltip", text);
  target.parked = true;
  const named = element.hasAttribute("aria-label") || element.hasAttribute("aria-labelledby")
    || element.textContent.trim() || element.matches("input, select, textarea");
  if (!target.aria && element.getAttribute("aria-label") !== text) target.aria = named ? "aria-description" : "aria-label";
  if (target.aria) element.setAttribute(target.aria, text);
};

const unpark = ({ element, parked, aria }) => {
  if (!parked) return;
  if (!element.hasAttribute("title")) element.setAttribute("title", element.getAttribute("data-tooltip") || "");
  element.removeAttribute("data-tooltip");
  if (aria) element.removeAttribute(aria);
};

const place = (bubble, anchor) => {
  const box = anchor.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = bubble;
  const fits = {
    top: box.top - height - GAP >= EDGE,
    bottom: box.bottom + height + GAP <= window.innerHeight - EDGE,
    left: box.left - width - GAP >= EDGE,
    right: box.right + width + GAP <= window.innerWidth - EDGE,
  };
  const wanted = anchor.getAttribute("data-tooltip-side") || "top";
  const side = [wanted, "top", "bottom"].find((option) => fits[option]) || "bottom";
  const clamp = (value, max) => Math.max(EDGE, Math.min(value, max - EDGE));
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const left = { left: box.left - width - GAP, right: box.right + GAP }[side] ?? clamp(x - width / 2, window.innerWidth - width);
  const top = { top: box.top - height - GAP, bottom: box.bottom + GAP }[side] ?? clamp(y - height / 2, window.innerHeight - height);
  bubble.dataset.side = side;
  bubble.style.left = `${left}px`;
  bubble.style.top = `${top}px`;
  bubble.style.setProperty("--tip-x", `${Math.max(14, Math.min(x - left, width - 14))}px`);
};

/** The one bubble of the whole site; mount it once. It also takes over every native `title`. */
export function TooltipLayer() {
  const [tip, setTip] = useState(null);
  const bubble = useRef(null);
  const root = useOverlayRoot();

  useEffect(() => {
    let target = null;
    let timer = 0;
    let hiddenAt = -Infinity;
    let visible = false;

    const hide = () => {
      clearTimeout(timer);
      if (visible) hiddenAt = Date.now();
      visible = false;
      setTip(null);
    };
    const show = () => {
      const text = target.element.getAttribute("data-tooltip");
      if (!text || !target.element.isConnected) { hide(); return; }
      visible = true;
      setTip({ text, anchor: target.element });
      // The player fades its controls under a resting pointer, so a bubble never outstays its reading time.
      clearTimeout(timer);
      timer = setTimeout(hide, 2500 + text.length * 50);
    };
    const observer = new MutationObserver(() => {
      const before = target.text;
      park(target);
      target.text = target.element.getAttribute("data-tooltip");
      if (target.text !== before) show();
    });
    const release = () => {
      if (!target) return;
      observer.disconnect();
      unpark(target);
      target = null;
      hide();
    };
    const enter = (node) => {
      const element = node?.closest?.(ANCHOR) || null;
      if (element === (target?.element || null)) return;
      release();
      if (!element) return;
      target = { element };
      park(target);
      target.text = element.getAttribute("data-tooltip");
      observer.observe(element, { attributes: true, attributeFilter: ["title", "data-tooltip"] });
      timer = setTimeout(show, Date.now() - hiddenAt < WARM_TIME ? 0 : SHOW_DELAY);
    };

    const onOver = (event) => { if (event.pointerType !== "touch") enter(event.target); };
    const onOut = (event) => { if (!event.relatedTarget && event.pointerType !== "touch") release(); };
    const onUp = (event) => {
      if (event.pointerType !== "touch") return;
      release();
      const element = event.target.closest?.(TAP_ANCHOR);
      if (!element) return;
      enter(element);
      clearTimeout(timer);
      show();
    };
    const onFocus = (event) => { if (event.target.matches?.(":focus-visible")) enter(event.target); };
    const listeners = [
      ["pointerover", onOver], ["pointerout", onOut], ["focusin", onFocus], ["focusout", release],
      ["pointerdown", hide], ["pointerup", onUp], ["keydown", hide], ["scroll", hide],
    ];
    listeners.forEach(([name, handler]) => document.addEventListener(name, handler, { capture: true, passive: true }));
    return () => {
      release();
      listeners.forEach(([name, handler]) => document.removeEventListener(name, handler, { capture: true }));
    };
  }, []);

  useLayoutEffect(() => {
    if (tip) place(bubble.current, tip.anchor);
  }, [tip, root]);

  return tip && createPortal(
    <div ref={bubble} role="tooltip" className="site-tooltip"><span>{tip.text}</span></div>,
    root,
  );
}
