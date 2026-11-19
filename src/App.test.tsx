// @vitest-environment jsdom
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GroupSidebar } from "./App";
import { previewProject } from "./domain/model";

afterEach(cleanup);

describe("GroupSidebar Test Run menu", () => {
  it("closes an open menu when clicking outside or pressing Escape", () => {
    const project = previewProject();
    const groups = project.groupsByTestItem["family-plug-torque"];
    const view = render(<GroupSidebar project={project} activeItemId="family-plug-torque" groups={groups} update={vi.fn()} />);
    const menu = view.container.querySelector("details") as HTMLDetailsElement;

    menu.open = true;
    fireEvent.pointerDown(document.body);
    expect(menu.open).toBe(false);

    menu.open = true;
    fireEvent.keyDown(document, { key: "Escape" });
    expect(menu.open).toBe(false);
  });
});
