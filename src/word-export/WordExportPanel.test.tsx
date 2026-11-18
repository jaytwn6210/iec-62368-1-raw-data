// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { newProject } from "../domain/model";
import { WordExportPanel } from "./WordExportPanel";

describe("WordExportPanel", () => {
  it("shows the safe browser state and the plug torque mapping", () => {
    render(<WordExportPanel
      familyId="family-plug-torque"
      editions={["2", "3", "4"]}
      testRuns={[]}
      project={newProject()}
      update={vi.fn()}
    />);

    expect(screen.getByText("Mapping 1.0.0")).toBeTruthy();
    expect(screen.getByText(/Windows 桌面版操作/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /選擇 DOCX/ }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: /寫入目前測項/ }).hasAttribute("disabled")).toBe(true);
  });
});
