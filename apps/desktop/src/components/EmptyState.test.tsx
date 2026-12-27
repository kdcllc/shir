import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EmptyState } from "./EmptyState";

describe("EmptyState", () => {
  it("renders title, body and actions in a status region", () => {
    const onClick = vi.fn();
    render(
      <EmptyState
        title="Nothing here"
        body="Add something"
        testId="x"
        actions={[{ label: "Add", onClick, testId: "x-add" }]}
      />,
    );
    const region = screen.getByRole("status");
    expect(region).toHaveTextContent("Nothing here");
    expect(region).toHaveTextContent("Add something");
    expect(region).toHaveAttribute("data-testid", "x");
    const add = screen.getByRole("button", { name: "Add" });
    expect(add).toHaveAttribute("data-testid", "x-add");
    fireEvent.click(add);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("omits body, buttons and test id by default", () => {
    render(<EmptyState title="Nothing here" />);
    const region = screen.getByRole("status");
    expect(region.querySelectorAll("p")).toHaveLength(1);
    expect(region).not.toHaveAttribute("data-testid");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
