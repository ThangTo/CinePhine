import { useEffect, useRef } from "react";

/** Plays a cursor effect on a small canvas, with a pretend cursor drawing figure eights. */
export default function EffectPreview({ factory, className }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !canvas?.getContext("2d")) return undefined;
    const mouseRef = { current: { x: 140, y: 60, px: 140, py: 60 } };
    const needsEmitRef = { current: false };
    let frame = () => {};
    let raf = 0;
    const cleanup = factory({
      canvas, mouseRef, needsEmitRef, scale: 1, registerAnimation: (fn) => { frame = fn; },
    });
    const loop = (now) => {
      const t = now / 600;
      Object.assign(mouseRef.current, { x: 140 + Math.sin(t) * 105, y: 66 + Math.sin(t * 2) * 26 });
      needsEmitRef.current = true;
      frame();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      cleanup();
    };
  }, [factory]);
  return <canvas ref={canvasRef} className={className} width={280} height={120} aria-hidden="true" />;
}
