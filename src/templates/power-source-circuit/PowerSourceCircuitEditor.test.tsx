// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { newProject, type ProjectState } from "../../domain/model";
import { PowerSourceCircuitEditor } from "./PowerSourceCircuitEditor";

afterEach(cleanup);

function Harness({ editions = ["2", "4"] as const }: { editions?: ReadonlyArray<"2" | "3" | "4"> }) {
  const initial = newProject();
  initial.groupsByTestItem["family-power-source-circuit-classification"] = [{ id: "run-1", name: "Test Run 1", sortOrder: 0, rows: [] }];
  const [project, setProject] = useState<ProjectState>(initial);
  const group = project.groupsByTestItem["family-power-source-circuit-classification"][0];
  return <>
    <PowerSourceCircuitEditor group={group} activeItemId="family-power-source-circuit-classification" selectedEditions={[...editions]} update={setProject} />
    <output data-testid="stored-model">{group.eutDescription ?? ""}</output>
  </>;
}

describe("PowerSourceCircuitEditor", () => {
  it("renders only the selected output-format skeletons without compliance rules", () => {
    render(<Harness />);
    expect(screen.getByText("E2 輸出格式")).toBeTruthy();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
    expect(screen.getAllByText("測試資料欄位待提供")).toHaveLength(2);
    expect(screen.queryByText("PASS")).toBeNull();
    expect(screen.queryByText("FAIL")).toBeNull();
  });

  it("stores Model immediately and omits unselected E2 layout", () => {
    render(<Harness editions={["3"]} />);
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "PS-100" } });
    expect(screen.getByTestId("stored-model").textContent).toBe("PS-100");
    expect(screen.queryByText("E2 輸出格式")).toBeNull();
    expect(screen.getByText("E3／E4 共用輸出格式")).toBeTruthy();
  });
});
