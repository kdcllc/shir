import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HELP_TOPICS } from "../help/topics";
import { i18n } from "../i18n";
import { HelpView } from "./HelpView";

const items = () => screen.queryAllByTestId("help-topic");
const heading = () => screen.getByRole("heading", { level: 2 });
const search = (value: string) =>
  fireEvent.change(screen.getByTestId("help-search"), { target: { value } });

describe("HelpView", () => {
  it("lists all topics and opens the first one", () => {
    render(<HelpView onStartTour={vi.fn()} />);
    expect(items()).toHaveLength(HELP_TOPICS.length);
    expect(heading()).toHaveTextContent(HELP_TOPICS[0]!.title.en);
    expect(heading()).not.toHaveFocus();
  });

  it("opens initialTopic and keeps Latin tokens left to right", () => {
    render(<HelpView onStartTour={vi.fn()} initialTopic="ollama" />);
    expect(heading()).toHaveTextContent("Setting up Ollama");
    const token = screen.getByText("ollama serve");
    expect(token.tagName).toBe("BDI");
    expect(token).toHaveAttribute("dir", "ltr");
  });

  it("filters live and shows an empty state that can be cleared", () => {
    render(<HelpView onStartTour={vi.fn()} />);
    search("ollama pull");
    expect(items().map((b) => b.textContent)).toEqual(["Setting up Ollama"]);
    expect(screen.getByText("Topics found: 1")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    search("zzzz");
    expect(items()).toHaveLength(0);
    expect(screen.getByText("No help topics match")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(items()).toHaveLength(HELP_TOPICS.length);
  });

  it("shows the chosen topic and focuses its heading", () => {
    render(<HelpView onStartTour={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Setlists" }));
    expect(heading()).toHaveTextContent("Setlists");
    expect(heading()).toHaveFocus();
  });

  it("starts the tour", () => {
    const onStartTour = vi.fn();
    render(<HelpView onStartTour={onStartTour} />);
    fireEvent.click(screen.getByTestId("help-start-tour"));
    expect(onStartTour).toHaveBeenCalledOnce();
  });

  it("switches content with the locale", async () => {
    render(<HelpView onStartTour={vi.fn()} />);
    await act(() => i18n.changeLanguage("he"));
    expect(heading()).toHaveTextContent(HELP_TOPICS[0]!.title.he);
  });
});
