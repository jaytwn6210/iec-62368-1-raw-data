// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MainPageTemplate } from "./MainPageTemplate";
import { TEST_CATALOG } from "../domain/catalog";

describe("MainPageTemplate", () => {
  it("renders the reusable project toolbar, navigation, group slot and workspace tabs", () => {
    const onTabChange = vi.fn();
    render(<MainPageTemplate
      projectName="案件 A.iecproj"
      editions={["2", "4"]}
      dirty={false}
      testItems={[TEST_CATALOG[0]]}
      activeItem={TEST_CATALOG[0]}
      activeTab="data"
      secondarySidebar={<aside>資料組側欄</aside>}
      onImport={vi.fn()}
      onExport={vi.fn()}
      onExportWord={vi.fn()}
      canExportWord={false}
      onSelectItem={vi.fn()}
      onManageItems={vi.fn()}
      onTabChange={onTabChange}
    >
      <div>測項模板內容</div>
    </MainPageTemplate>);

    expect(screen.getByText("案件 A.iecproj")).toBeTruthy();
    expect(screen.getByText("資料組側欄")).toBeTruthy();
    expect(screen.getByText("測項模板內容")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "儲存" })).toBeNull();
    expect(screen.getByRole("button", { name: "匯出 Word" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getAllByRole("tab")).toHaveLength(6);
    fireEvent.click(screen.getByRole("tab", { name: "計算結果" }));
    expect(onTabChange).toHaveBeenCalledWith("results");
    fireEvent.click(screen.getByRole("tab", { name: "Word 匯出" }));
    expect(onTabChange).toHaveBeenCalledWith("word-export");
  });
});
