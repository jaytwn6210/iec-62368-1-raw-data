// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { newProject, uid, type ProjectState } from "../../domain/model";
import { createTemperatureData, TEMPERATURE_ITEM_ID } from "./calculations";
import { TemperatureEditor } from "./TemperatureEditor";

vi.mock("./pdf-import", () => ({ readTemperaturePdf: vi.fn() }));

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");

afterEach(() => {
  if (originalClipboard) Object.defineProperty(navigator, "clipboard", originalClipboard);
  else Reflect.deleteProperty(navigator, "clipboard");
});

function Harness() {
  const [project, setProject] = useState<ProjectState>(() => {
    const initial = newProject();
    initial.groupsByTestItem[TEMPERATURE_ITEM_ID] = [{ id: uid(), name: "Test Run 1", sortOrder: 0, rows: [], temperature: createTemperatureData() }];
    return initial;
  });
  const group = project.groupsByTestItem[TEMPERATURE_ITEM_ID][0];
  return <>
    <TemperatureEditor project={project} group={group} activeItemId={TEMPERATURE_ITEM_ID} update={setProject} />
    <output data-testid="stored-points">{JSON.stringify(group.temperature?.points.map(({ name, kind, limitC }) => ({ name, kind, limitC })))}</output>
  </>;
}

describe("TemperatureEditor category paste", () => {
  it("pastes component and accessible points separately without losing the first category", async () => {
    const readText = vi.fn().mockResolvedValueOnce("Part A\t105\nPart B\t110").mockResolvedValueOnce("Cover\t60\nHandle\t65").mockResolvedValueOnce("Bad\tinvalid");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText } });
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "貼上元件點位與限制值" }));
    await screen.findByDisplayValue("Part A");
    fireEvent.click(screen.getByRole("button", { name: "貼上可碰觸點位與限制值" }));
    await screen.findByDisplayValue("Cover");

    const expected = [
      { name: "Part A", kind: "component", limitC: "105" },
      { name: "Part B", kind: "component", limitC: "110" },
      { name: "Tamb（元件）", kind: "ambient", limitC: "" },
      { name: "Cover", kind: "accessible", limitC: "60" },
      { name: "Handle", kind: "accessible", limitC: "65" },
      { name: "Tamb（可碰觸）", kind: "ambient", limitC: "" },
    ];
    await waitFor(() => expect(JSON.parse(screen.getByTestId("stored-points").textContent ?? "[]")).toEqual(expected));
    fireEvent.click(screen.getByRole("button", { name: "貼上元件點位與限制值" }));
    expect((await screen.findByRole("alert")).textContent).toContain("資料未變更");
    expect(JSON.parse(screen.getByTestId("stored-points").textContent ?? "[]")).toEqual(expected);
    expect(readText).toHaveBeenCalledTimes(3);
  });
});
