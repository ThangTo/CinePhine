import { reloadForUpdate } from "./serviceWorkerRegistration";

jest.mock("workbox-window", () => ({ Workbox: jest.fn() }));

describe("reloading when a service worker takes over", () => {
  const reload = jest.fn();
  beforeEach(() => { jest.useFakeTimers(); reload.mockClear(); document.body.innerHTML = ""; });
  afterEach(() => jest.useRealTimers());

  test("the very first install has nothing new to show", () => {
    reloadForUpdate({ isUpdate: false, isExternal: false }, reload);
    jest.advanceTimersByTime(60000);
    expect(reload).not.toHaveBeenCalled();
  });

  test.each([{ isUpdate: true }, { isUpdate: false, isExternal: true }])("a new version reloads at once: %o", event => {
    reloadForUpdate(event, reload);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  test("a new version waits for the season greeting to finish", () => {
    document.body.innerHTML = `<div class="season-welcome"></div>`;
    reloadForUpdate({ isUpdate: true }, reload);
    jest.advanceTimersByTime(10000);
    expect(reload).not.toHaveBeenCalled();
    document.body.innerHTML = "";
    jest.advanceTimersByTime(10000);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
