import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { STRINGS } from "../strings";
import { SHORTCUTS } from "../shortcuts";
import { ShortcutSheet } from "./ShortcutSheet";

const sheet = () => screen.getByTestId("shortcut-sheet");

describe("ShortcutSheet", () => {
  it("lists every shortcut with left-to-right keys in a modal dialog", () => {
    render(<ShortcutSheet onClose={vi.fn()} />);
    expect(sheet()).toHaveAttribute("aria-modal", "true");
    expect(sheet()).toHaveFocus();
    for (const s of SHORTCUTS)
      expect(screen.getByText(STRINGS[s.labelKey])).toBeInTheDocument();
    const keys = [...sheet().querySelectorAll("kbd > bdi[dir=ltr]")];
    expect(keys.map((k) => k.textContent)).toEqual(
      SHORTCUTS.flatMap((s) => s.keys),
    );
  });

  it("closes on Escape, the close button and the backdrop only", () => {
    const onClose = vi.fn();
    render(<ShortcutSheet onClose={onClose} />);
    fireEvent.click(sheet());
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(sheet(), { key: "Escape" });
    fireEvent.click(screen.getByTestId("shortcut-close"));
    fireEvent.click(sheet().parentElement!);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
