// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { newProject, type Edition, type ProjectState } from "../../domain/model";
import { AnnexQ1Results } from "./AnnexQ1Results";

afterEach(cleanup);

function ResultHarness({ editions = ["2", "3", "4"] }: { editions?: Edition[] }) {
  const initial = newProject();
  initial.groupsByTestItem["family-annex-q1"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [], powerSourceTables: [
    { id: "table-1", source: "LPS output", description: "Normal", rows: [
      { id: "row-1", sequence: 1, voltsV: "12.345", loadA: "1.2", apparentPowerVa: "14.814" },
      { id: "row-2", sequence: 2, voltsV: "", loadA: "", apparentPowerVa: "" },
    ] },
  ] }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-annex-q1"][0];
  return <AnnexQ1Results group={group} groups={[group]} activeItemId="family-annex-q1" selectedEditions={editions} update={setProject} />;
}

describe("AnnexQ1Results", () => {
  it("shows the supplied E2 and E3/E4 output headings with raw measurements", () => {
    const { container } = render(<ResultHarness />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
    expect(container.querySelector(".annex-q1-e2-output thead")?.textContent).toContain("Components");
    expect(container.querySelector(".annex-q1-e34-output thead")?.textContent).toContain("Condition");
    expect(container.querySelector(".annex-q1-e34-output thead")?.textContent).toContain("Time (s)");
    expect(container.querySelector(".annex-q1-e2-output tbody tr")?.textContent).toContain("14.82");
    expect(container.querySelector(".annex-q1-e34-output tbody tr")?.textContent).toContain("14.82");
    expect(container.querySelector(".annex-q1-e34-output tbody tr")?.querySelectorAll("td")[3].textContent).toBe("—");
    expect(screen.queryByText(/PS[123]/)).toBeNull();
  });

  it("adds and deletes shared measurement rows from either result table", () => {
    const { container } = render(<ResultHarness />);
    fireEvent.click(screen.getAllByRole("button", { name: "新增一列" })[0]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(3);
    expect(container.querySelectorAll(".annex-q1-e34-output tbody tr")).toHaveLength(3);
    fireEvent.click(screen.getAllByRole("button", { name: "刪除第 1 組第 1 列" })[0]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(2);
    fireEvent.click(screen.getAllByRole("button", { name: "刪除第 1 組第 1 列" })[1]);
    expect(container.querySelectorAll(".annex-q1-e2-output tbody tr")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "刪除第 1 組第 1 列" }).every((button) => button.hasAttribute("disabled"))).toBe(true);
  });

  it("shows only the selected edition format", () => {
    render(<ResultHarness editions={["2"]} />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.queryByText("E3／E4 共用輸出格式")).toBeNull();
  });
});
