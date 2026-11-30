import { ChristmasEffectFactory } from "./christmas";

// jsdom has no canvas: every 2d method is a jest.fn, gradients included.
const makeG = () =>
  new Proxy(
    {},
    {
      get: (t, k) => {
        if (!(k in t)) t[k] = k === "createRadialGradient" ? jest.fn(() => ({ addColorStop: jest.fn() })) : jest.fn();
        return t[k];
      },
      set: () => true,
    }
  );

describe("ChristmasEffectFactory", () => {
  let g;
  let t;
  let animate;
  let mouseRef;
  let needsEmitRef;

  beforeEach(() => {
    g = makeG();
    t = 1000;
    jest.spyOn(performance, "now").mockImplementation(() => t);
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => g);
    mouseRef = { current: { x: 100, y: 100, px: 100, py: 100 } };
    needsEmitRef = { current: false };
    ChristmasEffectFactory({
      canvas: document.createElement("canvas"),
      mouseRef,
      needsEmitRef,
      registerAnimation: (fn) => {
        animate = fn;
      },
    });
  });

  afterEach(() => jest.restoreAllMocks());

  it("does not touch the canvas while idle, paints after a move, goes quiet once particles die", () => {
    animate();
    animate();
    expect(g.clearRect).not.toHaveBeenCalled();

    mouseRef.current.x = 160;
    mouseRef.current.y = 120;
    needsEmitRef.current = true;
    animate();
    t += 16;
    animate();
    expect(g.clearRect).toHaveBeenCalled();
    expect(g.drawImage).toHaveBeenCalled();

    t += 5000; // everything is past its life
    animate(); // clears the dead frame
    animate(); // one last clear of the now-empty canvas
    g.clearRect.mockClear();
    animate();
    animate();
    expect(g.clearRect).not.toHaveBeenCalled();
  });
});
