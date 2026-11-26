// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "./App";

afterEach(() => {
  localStorage.clear();
});

describe("Y.4.3 test item selection", () => {
  it("offers Y.4.3 for editions 3 and 4, and removes it when only edition 2 remains", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole("button", { name: /第 2 版/ })).toBeTruthy());

    fireEvent.click(screen.getByRole("button", { name: /第 2 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.queryByText("Tensile strength and elongation tests")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "版本" }));
    fireEvent.click(screen.getByRole("button", { name: /第 3 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    const item = screen.getByText("Tensile strength and elongation tests").closest("label");
    expect(item?.textContent).toContain("E3");
    fireEvent.click(item!.querySelector('input[type="checkbox"]')!);

    fireEvent.click(screen.getByRole("button", { name: "版本" }));
    fireEvent.click(screen.getByRole("button", { name: /第 3 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.queryByText("Tensile strength and elongation tests")).toBeNull();
    expect(screen.getByRole("button", { name: /進入工作區/ }).hasAttribute("disabled")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "版本" }));
    fireEvent.click(screen.getByRole("button", { name: /第 4 版/ }));
    fireEvent.click(screen.getByRole("button", { name: /下一步：選擇測試項目/ }));
    expect(screen.getByText("Tensile strength and elongation tests").closest("label")?.textContent).toContain("E4");
  });
});
