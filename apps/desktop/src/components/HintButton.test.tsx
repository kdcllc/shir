import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HintButton } from "./HintButton";

const setup = () => {
  render(
    <>
      <p>outside</p>
      <input aria-label="other" />
      <HintButton label="Help: search">Search body</HintButton>
    </>,
  );
  return screen.getByRole("button", { name: "Help: search" });
};

describe("HintButton", () => {
  it("toggles a non-modal dialog and has no test id by default", () => {
    const button = setup();
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("data-testid");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog")).toHaveTextContent("Search body");
    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-modal");
    fireEvent.click(button);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes on Escape, restores focus and keeps the key from parents", () => {
    const parent = vi.fn();
    render(
      <div onKeyDown={parent}>
        <HintButton label="h" testId="hint">
          body
        </HintButton>
      </div>,
    );
    const button = screen.getByTestId("hint");
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button).toHaveFocus();
    expect(parent).not.toHaveBeenCalled();
  });

  it("closes on Escape pressed elsewhere", () => {
    const button = setup();
    fireEvent.click(button);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button).toHaveFocus();
  });

  it("closes on an outside click and restores focus", () => {
    const button = setup();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole("dialog"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByText("outside"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button).toHaveFocus();
  });

  it("does not steal focus from a clicked control", () => {
    const button = setup();
    fireEvent.click(button);
    const other = screen.getByRole("textbox", { name: "other" });
    other.focus();
    fireEvent.click(other);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(other).toHaveFocus();
  });
});
