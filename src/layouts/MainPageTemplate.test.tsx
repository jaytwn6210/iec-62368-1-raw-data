// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MainPageTemplate } from "./MainPageTemplate";
import { TEST_CATALOG } from "../domain/catalog";

afterEach(cleanup);

describe("MainPageTemplate", () => {
  it("emphasizes item selection when the workspace has no test items", () => {
    const onManageItems = vi.fn();
    const view = render(<MainPageTemplate
      projectName="空白案件.iecproj"
      editions={["2"]}
      dirty={false}
      prepareForUpdate={vi.fn(async () => undefined)}
      testItems={[]}
      activeTab="data"
      secondarySidebar={<aside>資料組側欄</aside>}
      onImport={vi.fn()}
      onCloseCase={vi.fn()}
      onReset={vi.fn()}
      onExport={vi.fn()}
      onExportWord={vi.fn()}
      canExportWord={false}
      onSelectItem={vi.fn()}
      onManageItems={onManageItems}
      onTabChange={vi.fn()}
    >
      <div>測項模板內容</div>
    </MainPageTemplate>);
    expect(view.container.querySelector(".sidebar-bottom.is-empty")).toBeTruthy();
    expect(screen.queryByText("資料組側欄")).toBeNull();
    expect(screen.getByText("尚未選擇測項")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "管理測試項目" }));
    expect(onManageItems).toHaveBeenCalledOnce();
  });

  it("renders the reusable project toolbar, navigation, group slot and workspace tabs", () => {
    const onTabChange = vi.fn();
    const onCloseCase = vi.fn();
    const onReset = vi.fn();
    render(<MainPageTemplate
      projectName="案件 A.iecproj"
      editions={["2", "4"]}
      dirty={false}
      prepareForUpdate={vi.fn(async () => undefined)}
      testItems={[TEST_CATALOG[0]]}
      activeItem={TEST_CATALOG[0]}
      activeTab="data"
      secondarySidebar={<aside>資料組側欄</aside>}
      onImport={vi.fn()}
      onCloseCase={onCloseCase}
      onReset={onReset}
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
    fireEvent.click(screen.getByRole("button", { name: "結案" }));
    expect(onCloseCase).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "結案" }).classList.contains("close-case-button")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "重置" }));
    expect(onReset).toHaveBeenCalledOnce();
    expect(screen.queryByText("尚未匯出")).toBeNull();
    expect(screen.getByText("資料組側欄")).toBeTruthy();
    expect(screen.getByText("測項模板內容")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "儲存" })).toBeNull();
    expect(screen.getByRole("button", { name: "匯出 Word" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.queryByRole("tab", { name: "各版本判定" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "附件" })).toBeNull();
    expect(screen.queryByRole("tab", { name: "修改歷程" })).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "計算結果" }));
    expect(onTabChange).toHaveBeenCalledWith("results");
    expect(screen.queryByRole("tab", { name: "Word 匯出" })).toBeNull();
  });

  it("labels a completed UL template as a demo rule", () => {
    render(<MainPageTemplate
      projectName="案件 B.iecproj"
      editions={["2", "3", "4"]}
      dirty={false}
      prepareForUpdate={vi.fn(async () => undefined)}
      testItems={[TEST_CATALOG[1]]}
      activeItem={TEST_CATALOG[1]}
      activeTab="data"
      secondarySidebar={<aside>TEST RUN</aside>}
      onImport={vi.fn()}
      onCloseCase={vi.fn()}
      onReset={vi.fn()}
      onExport={vi.fn()}
      onExportWord={vi.fn()}
      canExportWord={false}
      onSelectItem={vi.fn()}
      onManageItems={vi.fn()}
      onTabChange={vi.fn()}
    >
      <div>UL 格式內容</div>
    </MainPageTemplate>);

    expect(screen.getByText("示範規則")).toBeTruthy();
    expect(screen.queryByText("格式已建立／規則待提供")).toBeNull();
    expect(screen.queryByText("模板待設計")).toBeNull();
  });

  it("uses buttons and shortcuts to undo and redo test data without switching items", () => {
    const onSelectItem = vi.fn();
    const onStepBack = vi.fn();
    const onStepForward = vi.fn();
    const props = {
      projectName: "案件.iecproj", editions: ["2" as const], dirty: false,
      prepareForUpdate: vi.fn(async () => undefined),
      testItems: TEST_CATALOG.slice(0, 3), activeItem: TEST_CATALOG[1],
      activeTab: "data" as const, secondarySidebar: <aside>資料組</aside>,
      onImport: vi.fn(), onCloseCase: vi.fn(), onReset: vi.fn(), onExport: vi.fn(),
      onExportWord: vi.fn(), canExportWord: false, onSelectItem,
      canStepBack: true, canStepForward: true, onStepBack, onStepForward,
      onManageItems: vi.fn(), onTabChange: vi.fn(),
    };
    const view = render(<MainPageTemplate {...props}><input aria-label="測試輸入" /></MainPageTemplate>);
    fireEvent.click(screen.getByRole("button", { name: "上一步" }));
    expect(onStepBack).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document, { key: "ArrowDown", altKey: true });
    expect(onStepForward).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("textbox", { name: "測試輸入" }), { key: "ArrowUp", altKey: true });
    expect(onStepBack).toHaveBeenCalledTimes(2);
    expect(onSelectItem).not.toHaveBeenCalled();
    view.rerender(<MainPageTemplate {...props} canStepBack={false}><input aria-label="測試輸入" /></MainPageTemplate>);
    expect(screen.getByRole("button", { name: "上一步" }).hasAttribute("disabled")).toBe(true);
    view.rerender(<MainPageTemplate {...props} canStepForward={false}><input aria-label="測試輸入" /></MainPageTemplate>);
    expect(screen.getByRole("button", { name: "下一步" }).hasAttribute("disabled")).toBe(true);
    view.rerender(<MainPageTemplate {...props} activeTab="results"><input aria-label="測試輸入" /></MainPageTemplate>);
    expect(screen.queryByRole("navigation", { name: "測試資料操作紀錄" })).toBeNull();
  });
});
