import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UpdateBanner } from "./UpdateBanner";

describe("UpdateBanner", () => {
  it("is a status banner with the isolated version and two actions", () => {
    const onView = vi.fn();
    const onDismiss = vi.fn();
    render(
      <UpdateBanner version="2.0.0" onView={onView} onDismiss={onDismiss} />,
    );
    const banner = screen.getByRole("status");
    expect(banner).toBe(screen.getByTestId("update-banner"));
    expect(banner).toHaveAttribute("data-ui-chrome");
    expect(banner.textContent).toContain("\u20682.0.0\u2069");
    fireEvent.click(screen.getByTestId("update-banner-view"));
    fireEvent.click(screen.getByTestId("update-banner-dismiss"));
    expect(onView).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
