// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { createResultWordDocument } from "./result-document";

function readBlob(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe("calculation result Word document", () => {
  it("exports the displayed result table with grouped headings and failure shading", async () => {
    const table = document.createElement("table");
    table.innerHTML = '<thead><tr><th>Point</th><th colspan="2">Heating 180 V</th></tr></thead><tbody><tr><th>AC inlet</th><td>27.3</td><td class="temp-fail-cell">43.5</td></tr></tbody>';
    Array.from(table.tBodies[0].rows[0].cells).forEach((cell, index) => {
      Object.defineProperty(cell, "getBoundingClientRect", { value: () => ({ width: [400, 100, 100][index] }) });
    });
    const blob = createResultWordDocument("5.4.1.4", [{ title: "Test Run 1", table }, { title: "Test Run 2", table }]);
    const bytes = await readBlob(blob);
    const contents = new TextDecoder().decode(bytes);
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(contents).toContain('w:gridSpan w:val="2"');
    expect(contents).toContain('<w:pgSz w:w="12240" w:h="15840" w:orient="portrait"/>');
    expect(contents).toContain('<w:pgMar w:top="576" w:right="998" w:bottom="576" w:left="998"/>');
    expect(contents).toContain('<w:tblW w:w="10244" w:type="dxa"/>');
    expect(contents).toContain('<w:gridCol w:w="6829"/>');
    expect(contents).toContain('<w:gridCol w:w="1707"/>');
    expect(contents).toContain('<w:gridCol w:w="1708"/>');
    expect(contents).toContain('w:shd w:fill="F8CACA"');
    expect(contents).toContain("Test Run 1");
    expect(contents).toContain("Test Run 2");
    expect(contents).toContain("AC inlet");
  });

  it("includes form values and unavailable result notices in the document", async () => {
    const table = document.createElement("table");
    table.innerHTML = '<tbody><tr><th>Current (A)</th><td><input value="1.25"></td></tr></tbody>';
    const blob = createResultWordDocument("All results", [
      { title: "ATX", table },
      { title: "4.7 UL", note: "此測試項目的計算結果頁尚未啟用。" },
    ]);
    const contents = new TextDecoder().decode(await readBlob(blob));
    expect(contents).toContain("1.25");
    expect(contents).toContain("4.7 UL");
    expect(contents).toContain("尚未啟用");
  });

  it("preserves vertically merged result cells", async () => {
    const table = document.createElement("table");
    table.innerHTML = '<tbody><tr><td rowspan="2">Source A</td><td>Power</td></tr><tr><td>Voltage</td></tr></tbody>';
    const contents = new TextDecoder().decode(await readBlob(createResultWordDocument("6.2.2", [{ title: "E2", table }])));
    expect(contents).toContain('<w:vMerge w:val="restart"/>');
    expect(contents).toContain("<w:vMerge/>");
    expect(contents).toContain("Voltage");
  });
});
