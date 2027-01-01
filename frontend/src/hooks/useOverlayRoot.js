import { useEffect, useState } from "react";

// Only the fullscreen element's own children are drawn, and a bare <video> cannot hold any.
const findRoot = () => {
  const element = document.fullscreenElement || document.webkitFullscreenElement;
  return element && element.tagName !== "VIDEO" ? element : document.body;
};

/** Where to portal an overlay so it also shows over a fullscreen player. */
export default function useOverlayRoot() {
  const [root, setRoot] = useState(findRoot);
  useEffect(() => {
    const update = () => setRoot(findRoot());
    document.addEventListener("fullscreenchange", update);
    document.addEventListener("webkitfullscreenchange", update);
    return () => {
      document.removeEventListener("fullscreenchange", update);
      document.removeEventListener("webkitfullscreenchange", update);
    };
  }, []);
  return root;
}
