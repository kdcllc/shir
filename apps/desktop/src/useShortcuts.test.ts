import { fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useShortcuts } from "./useShortcuts";

afterEach(() => {
  document.body.innerHTML = "";
});

function setup(html = "") {
  document.body.innerHTML = html;
  const handler = vi.fn();
  renderHook(() => useShortcuts(handler));
  return handler;
}

const press = (init: KeyboardEventInit, target: Element = document.body) =>
  fireEvent.keyDown(target, init);

describe("useShortcuts", () => {
  it.each([
    [{ key: "/" }, "focusSearch"],
    [{ key: "k", ctrlKey: true }, "focusSearch"],
    [{ key: "k", metaKey: true }, "focusSearch"],
    [{ key: "?", shiftKey: true }, "openSheet"],
    [{ key: ",", ctrlKey: true }, "openSettings"],
    [{ key: "F1" }, "openHelp"],
    [{ key: "1", altKey: true }, "goSongs"],
    [{ key: "2", altKey: true }, "goSetlists"],
    // Hebrew layout: the physical comma and slash keys type other characters.
    [{ key: "ת", code: "Comma", ctrlKey: true }, "openSettings"],
    [{ key: "ת", code: "Comma", metaKey: true }, "openSettings"],
    [{ key: ".", code: "Slash" }, "focusSearch"],
  ])("maps %o to %s and prevents the default", (init, id) => {
    const handler = setup();
    expect(press(init)).toBe(false);
    expect(handler).toHaveBeenCalledExactlyOnceWith(id);
  });

  it("leaves Escape and unrelated keys alone", () => {
    const handler = setup();
    expect(press({ key: "Escape" })).toBe(true);
    expect(press({ key: "a" })).toBe(true);
    expect(press({ key: "ת", code: "Comma" })).toBe(true);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([
    "<input />",
    "<textarea></textarea>",
    "<select></select>",
    '<div contenteditable="true"></div>',
  ])("ignores single keys typed into %s but keeps combos", (html) => {
    const handler = setup(html);
    const field = document.body.firstElementChild!;
    press({ key: "/" }, field);
    press({ key: "?" }, field);
    press({ key: ".", code: "Slash" }, field);
    expect(handler).not.toHaveBeenCalled();
    press({ key: "k", ctrlKey: true }, field);
    expect(handler).toHaveBeenCalledExactlyOnceWith("focusSearch");
  });

  it("treats a checkbox as no text field", () => {
    const handler = setup('<input type="checkbox" />');
    press({ key: "/" }, document.body.firstElementChild!);
    expect(handler).toHaveBeenCalledOnce();
  });

  it("is silent while a modal dialog is open or the key was handled", () => {
    const handler = setup('<div role="dialog" aria-modal="true"></div>');
    press({ key: "F1" });
    document.body.innerHTML = "";
    const stop = (e: Event) => e.preventDefault();
    document.body.addEventListener("keydown", stop);
    press({ key: "F1" });
    document.body.removeEventListener("keydown", stop);
    expect(handler).not.toHaveBeenCalled();
  });

  it("is silent while disabled and resumes when enabled again", () => {
    const handler = vi.fn();
    const { rerender } = renderHook(
      ({ enabled }) => useShortcuts(handler, enabled),
      { initialProps: { enabled: false } },
    );
    expect(press({ key: "F1" })).toBe(true);
    expect(handler).not.toHaveBeenCalled();
    rerender({ enabled: true });
    press({ key: "F1" });
    expect(handler).toHaveBeenCalledExactlyOnceWith("openHelp");
    rerender({ enabled: false });
    press({ key: "F1" });
    expect(handler).toHaveBeenCalledOnce();
  });

  it("stops listening when unmounted", () => {
    const handler = vi.fn();
    renderHook(() => useShortcuts(handler)).unmount();
    press({ key: "F1" });
    expect(handler).not.toHaveBeenCalled();
  });
});
