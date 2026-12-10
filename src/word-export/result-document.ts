const encoder = new TextEncoder();
const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const PAGE_WIDTH_TWIPS = 12240;
const PAGE_HEIGHT_TWIPS = 15840;
const SIDE_MARGIN_TWIPS = 998; // Nearest twip to 1.76 cm.
const TABLE_WIDTH_TWIPS = PAGE_WIDTH_TWIPS - SIDE_MARGIN_TWIPS * 2;

function xml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function paragraph(value: string, centered = false): string {
  return `<w:p><w:pPr>${centered ? '<w:jc w:val="center"/>' : ""}<w:spacing w:after="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${xml(value)}</w:t></w:r></w:p>`;
}

export type ResultWordSection = { title: string; table: HTMLTableElement; note?: never } | { title: string; note: string; table?: never };

function cellText(cell: HTMLTableCellElement): string {
  const copy = cell.cloneNode(true) as HTMLTableCellElement;
  const originalFields = cell.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select");
  const copiedFields = copy.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select");
  copiedFields.forEach((field, index) => {
    const original = originalFields[index];
    const value = original instanceof HTMLInputElement && original.type === "checkbox" ? (original.checked ? "☑" : "☐") : original.value;
    field.replaceWith(document.createTextNode(value));
  });
  return copy.textContent?.trim() || "—";
}

function wordTable(table: HTMLTableElement): string {
  const columnCount = Math.max(...Array.from(table.rows, (row) => Array.from(row.cells).reduce((sum, cell) => sum + cell.colSpan, 0)));
  const unmerged = Array.from(table.rows).find((row) => row.cells.length === columnCount && Array.from(row.cells).every((cell) => cell.colSpan === 1));
  const measured = unmerged ? Array.from(unmerged.cells, (cell) => cell.getBoundingClientRect().width) : [];
  const pixels = measured.length === columnCount && measured.every((width) => width > 0) ? measured : Array(columnCount).fill(1);
  const totalPixels = pixels.reduce((sum, width) => sum + width, 0);
  const widths = pixels.map((width, index) => index === columnCount - 1 ? TABLE_WIDTH_TWIPS - pixels.slice(0, -1).reduce((sum, value) => sum + Math.round(value / totalPixels * TABLE_WIDTH_TWIPS), 0) : Math.round(width / totalPixels * TABLE_WIDTH_TWIPS));
  const grid = `<w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>`;
  const verticalMerges = new Map<number, { remaining: number; span: number }>();
  const rows = Array.from(table.rows).map((row) => {
    const sourceCells = Array.from(row.cells);
    let sourceIndex = 0;
    let columnIndex = 0;
    const cells: string[] = [];
    while (columnIndex < columnCount && (sourceIndex < sourceCells.length || verticalMerges.size > 0)) {
      const merge = verticalMerges.get(columnIndex);
      const cell = merge ? undefined : sourceCells[sourceIndex++];
      if (!merge && !cell) break;
      const spanCount = merge?.span ?? cell?.colSpan ?? 1;
      const span = spanCount > 1 ? `<w:gridSpan w:val="${spanCount}"/>` : "";
      const cellWidth = widths.slice(columnIndex, columnIndex + spanCount).reduce((sum, width) => sum + width, 0);
      const fill = cell?.classList.contains("temp-fail-cell") ? "F8CACA" : cell?.closest("thead") ? "E2E2E2" : row.classList.contains("temp-meta") ? "F5F5F5" : "FFFFFF";
      const vertical = merge ? "<w:vMerge/>" : cell && cell.rowSpan > 1 ? '<w:vMerge w:val="restart"/>' : "";
      const content = cell ? cellText(cell) : "";
      cells.push(`<w:tc><w:tcPr>${span}${vertical}<w:tcW w:w="${cellWidth}" w:type="dxa"/><w:shd w:fill="${fill}"/><w:tcMar><w:top w:w="65" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tcMar></w:tcPr>${paragraph(content, columnIndex !== 0)}</w:tc>`);
      if (merge) {
        merge.remaining -= 1;
        if (!merge.remaining) verticalMerges.delete(columnIndex);
      } else if (cell && cell.rowSpan > 1) verticalMerges.set(columnIndex, { remaining: cell.rowSpan - 1, span: spanCount });
      columnIndex += spanCount;
    }
    return `<w:tr>${cells.join("")}</w:tr>`;
  }).join("");
  return `<w:tbl><w:tblPr><w:tblW w:w="${TABLE_WIDTH_TWIPS}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="single" w:sz="6"/><w:left w:val="single" w:sz="6"/><w:bottom w:val="single" w:sz="6"/><w:right w:val="single" w:sz="6"/><w:insideH w:val="single" w:sz="6"/><w:insideV w:val="single" w:sz="6"/></w:tblBorders></w:tblPr>${grid}${rows}</w:tbl>`;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zipStore(entries: Array<[string, string]>): Blob {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, contents] of entries) {
    const nameBytes = encoder.encode(name);
    const data = encoder.encode(contents);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, data.length, true);
    localView.setUint32(22, data.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    parts.push(local, data);

    const directory = new Uint8Array(46 + nameBytes.length);
    const directoryView = new DataView(directory.buffer);
    directoryView.setUint32(0, 0x02014b50, true);
    directoryView.setUint16(4, 20, true);
    directoryView.setUint16(6, 20, true);
    directoryView.setUint32(16, crc, true);
    directoryView.setUint32(20, data.length, true);
    directoryView.setUint32(24, data.length, true);
    directoryView.setUint16(28, nameBytes.length, true);
    directoryView.setUint32(42, offset, true);
    directory.set(nameBytes, 46);
    central.push(directory);
    offset += local.length + data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, entries.length, true);
  endView.setUint16(10, entries.length, true);
  endView.setUint32(12, centralSize, true);
  endView.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: DOCX_MIME });
}

export function createResultWordDocument(title: string, sections: ResultWordSection[]): Blob {
  if (!sections.length || sections.some(({ table }) => table && !table.rows.length)) throw new Error("目前沒有可匯出的計算結果表格。");
  const body = sections.map(({ title: sectionTitle, table, note }) => `${paragraph(sectionTitle)}${table ? wordTable(table) : paragraph(note ?? "")}`).join("");
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${paragraph(title)}${body}<w:sectPr><w:pgSz w:w="${PAGE_WIDTH_TWIPS}" w:h="${PAGE_HEIGHT_TWIPS}" w:orient="portrait"/><w:pgMar w:top="576" w:right="${SIDE_MARGIN_TWIPS}" w:bottom="576" w:left="${SIDE_MARGIN_TWIPS}"/></w:sectPr></w:body></w:document>`;
  return zipStore([
    ["[Content_Types].xml", '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ["_rels/.rels", '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ["word/document.xml", document],
  ]);
}
