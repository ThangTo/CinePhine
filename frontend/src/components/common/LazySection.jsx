import React, { createContext, useContext, useState } from "react";
import useIntersectionObserver from "hooks/useIntersectionObserver";
import { isBehindWelcome } from "./SeasonWelcome";

// Context to indicate that section is visible (images should load immediately)
const SectionVisibleContext = createContext(false);

export const useSectionVisible = () => useContext(SectionVisibleContext);

/**
 * LazySection Component
 * Only renders children when the section enters the viewport
 * @param {React.ReactNode} children - Content to render when in viewport
 * @param {React.ReactNode} fallback - Shown while still off screen (default: empty, so nothing animates unseen)
 * @param {string} rootMargin - IntersectionObserver rootMargin (default: '200px')
 * @param {string} name - What the section is called, for Timi to find it before it is shown
 * @param {number} minHeight - Minimum height to prevent layout shift (default: '200px')
 */
const LazySection = ({
  children,
  fallback = null,
  rootMargin = "200px",
  minHeight = "200px",
  name = children?.props?.title || "",
}) => {
  const [ref, isIntersecting] = useIntersectionObserver({
    rootMargin,
    threshold: 0.01,
    triggerOnce: true,
  });
  // Behind a greeting there is time to fetch every section, so none is left loading when it opens.
  const [isPreloaded] = useState(isBehindWelcome);
  const isShown = isIntersecting || isPreloaded;

  return (
    <div ref={ref} data-lazy={isShown ? undefined : name} style={{ minHeight: isShown ? "auto" : minHeight }}>
      {isShown ? (
        <SectionVisibleContext.Provider value={isIntersecting}>{children}</SectionVisibleContext.Provider>
      ) : (
        fallback
      )}
    </div>
  );
};

export default LazySection;
