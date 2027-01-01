import { TetEffectFactory } from "./tet";

// jsdom has no canvas: every 2d method is a jest.fn, gradients included.
const makeG = () =>
  new Proxy({}, {
    get: (t, k) => {
      if (!(k in t)) t[k] = k === "createRadialGradient" ? jest.fn(() => ({ addColorStop: jest.fn() })) : jest.fn();
      return t[k];
    },
    set: () => true,
  });

const click = (clientX, clientY) => window.dispatchEvent(new MouseEvent("pointerdown", { clientX, clientY }));

describe("TetEffectFactory", () => {
  let g, now, animate, mouseRef, needsEmitRef, stop;

  beforeEach(() => {
    g = makeG();
    now = 1000;
    jest.spyOn(performance, "now").mockImplementation(() => now);
    jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => g);
    mouseRef = { current: { x: 100, y: 100, px: 100, py: 100 } };
    needsEmitRef = { current: false };
    const canvas = document.createElement("canvas");
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 300, height: 150 });
    stop = TetEffectFactory({ canvas, mouseRef, needsEmitRef, registerAnimation: (fn) => { animate = fn; } });
  });
  afterEach(() => { stop(); jest.restoreAllMocks(); });

  it("paints after a move and leaves the canvas alone once everything has faded", () => {
    animate();
    expect(g.clearRect).not.toHaveBeenCalled();
    Object.assign(mouseRef.current, { x: 160, y: 120 });
    needsEmitRef.current = true;
    animate();
    expect(g.drawImage).toHaveBeenCalled();
    now += 5000;
    animate();
    animate();
    g.clearRect.mockClear();
    animate();
    expect(g.clearRect).not.toHaveBeenCalled();
  });

  it("a click sets off a firework, but not outside its canvas or after it is switched off", () => {
    click(500, 20);
    animate();
    expect(g.drawImage).not.toHaveBeenCalled();
    click(50, 20);
    animate();
    expect(g.drawImage.mock.calls.length).toBeGreaterThan(10);
    now += 5000;
    animate();
    g.drawImage.mockClear();
    stop();
    click(50, 20);
    animate();
    expect(g.drawImage).not.toHaveBeenCalled();
  });
});
