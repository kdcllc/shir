import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuidedTour } from "./GuidedTour";

const title = () => screen.getByRole("heading", { level: 2 }).textContent;
const next = () => fireEvent.click(screen.getByTestId("tour-next"));
const tour = () => screen.getByTestId("tour");

function addTarget(testId: string, left: number) {
  const el = document.createElement("div");
  el.dataset.testid = testId;
  el.getBoundingClientRect = () =>
    ({
      top: 10,
      bottom: 30,
      left,
      right: left + 100,
      width: 100,
      height: 20,
    }) as DOMRect;
  document.body.append(el);
  return el;
}

const added: HTMLElement[] = [];
afterEach(() => {
  added.splice(0).forEach((el) => el.remove());
  document.documentElement.dir = "ltr";
});

describe("GuidedTour", () => {
  it("renders nothing when closed", () => {
    render(<GuidedTour open={false} onClose={vi.fn()} />);
    expect(screen.queryByTestId("tour")).toBeNull();
  });

  it("steps forward and back and finishes with true", () => {
    const onClose = vi.fn();
    render(<GuidedTour open onClose={onClose} />);
    expect(tour()).toHaveAttribute("aria-modal", "false");
    expect(tour()).toHaveAccessibleName("Move around Shir");
    expect(screen.getByTestId("tour-back")).toBeDisabled();
    next();
    expect(title()).toBe("Find a song");
    fireEvent.click(screen.getByTestId("tour-back"));
    expect(title()).toBe("Move around Shir");
    for (let i = 0; i < 4; i++) next();
    expect(screen.getByTestId("tour-next")).toHaveTextContent("Done");
    expect(onClose).not.toHaveBeenCalled();
    next();
    expect(onClose).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("reports false on Skip", () => {
    const onClose = vi.fn();
    render(<GuidedTour open onClose={onClose} />);
    fireEvent.click(screen.getByTestId("tour-skip"));
    expect(onClose).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("skips on Escape, from the popover or the page", () => {
    const onClose = vi.fn();
    render(<GuidedTour open onClose={onClose} />);
    fireEvent.keyDown(tour(), { key: "Escape" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onClose.mock.calls).toEqual([[false], [false]]);
  });

  it("skips on Escape with focus on a control outside the card", () => {
    const button = document.createElement("button");
    document.body.append(button);
    added.push(button);
    const onClose = vi.fn();
    render(<GuidedTour open onClose={onClose} />);
    button.focus();
    fireEvent.keyDown(button, { key: "Escape" });
    expect(onClose).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("leaves an Escape that a control already handled", () => {
    const input = document.createElement("input");
    input.addEventListener("keydown", (e) => e.preventDefault());
    document.body.append(input);
    added.push(input);
    const onClose = vi.fn();
    render(<GuidedTour open onClose={onClose} />);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("takes focus and gives it back", () => {
    const button = document.createElement("button");
    document.body.append(button);
    added.push(button);
    button.focus();
    const view = render(<GuidedTour open onClose={vi.fn()} />);
    expect(tour()).toHaveFocus();
    next();
    expect(tour()).toHaveFocus();
    view.rerender(<GuidedTour open={false} onClose={vi.fn()} />);
    expect(button).toHaveFocus();
  });

  it("anchors to a target, mirrored in RTL, and follows a resize", () => {
    const target = addTarget("nav-rail", 600);
    added.push(target);
    render(<GuidedTour open onClose={vi.fn()} />);
    expect(tour()).toHaveAttribute("data-placement", "target");
    expect(tour().style.getPropertyValue("--tour-start")).toBe("600px");
    document.documentElement.dir = "rtl";
    fireEvent(window, new Event("resize"));
    expect(tour().style.getPropertyValue("--tour-start")).toBe(
      `${window.innerWidth - 700}px`,
    );
  });

  it("centres a step whose target is missing", () => {
    added.push(addTarget("nav-rail", 40));
    render(<GuidedTour open onClose={vi.fn()} />);
    next();
    expect(tour()).toHaveAttribute("data-placement", "centre");
  });
});
