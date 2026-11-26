// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PendingTestEditor } from "./PendingTestEditor";

describe("PendingTestEditor", () => {
  it("shows only revisions selected for the project", () => {
    render(<PendingTestEditor
      group={{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] }}
      activeItemId="family-temperature-rise"
      selectedEditions={["2", "4"]}
      update={vi.fn()}
    />);

    expect(screen.getByText("TEST RUN 模板待設計")).toBeTruthy();
    expect(screen.getAllByText("E2").length).toBeGreaterThan(0);
    expect(screen.getAllByText("E4").length).toBeGreaterThan(0);
    expect(screen.queryByText("E3")).toBeNull();
    expect(screen.getByText(/此 Test Run 已獨立建立/)).toBeTruthy();
  });
});
