use chrono::{NaiveDate, NaiveDateTime, Timelike};
use encoding_rs::BIG5;
use encoding_rs_io::DecodeReaderBytesBuilder;
use rusqlite::{params, Connection, OpenFlags};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    collections::BTreeMap,
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};
use tauri::{Manager, State};
use uuid::Uuid;
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

pub mod y43;
pub mod g15;

struct AppState {
    autosave_path: Mutex<Option<PathBuf>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct M44AttachmentInfo {
    id: String,
    role: String,
    file_name: String,
    byte_length: u64,
    sha256: String,
    imported_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct M44ResultInfo {
    rule_version: String,
    generated_at: String,
    t0: String,
    t1: String,
    valid_pair_count: usize,
    initial_dropped_v: String,
    initial_reference_v: String,
    maximum_pair_dropped_v: String,
    maximum_pair_reference_v: String,
    maximum_pair_time: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    initial_dropped_source_row: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    initial_reference_source_row: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    maximum_pair_dropped_source_row: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    maximum_pair_reference_source_row: Option<u64>,
    voltage_difference_percent: String,
    verdict: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct M44PairImportInfo {
    attachments: Vec<M44AttachmentInfo>,
    result: M44ResultInfo,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
struct Rational {
    numerator: i128,
    denominator: i128,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct WordDocumentInfo {
    path: String,
    file_name: String,
    byte_length: u64,
    modified_at: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WordWriteOperation {
    field_key: String,
    target: WordFieldTarget,
    value: String,
    format: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind")]
enum WordFieldTarget {
    #[serde(rename = "content_control")]
    ContentControl { tag: String },
    #[serde(rename = "bookmark")]
    Bookmark { name: String },
    #[serde(rename = "table_rows")]
    TableRows {
        #[serde(rename = "tableIndex")]
        table_index: usize,
        #[serde(rename = "dataStartRowIndex")]
        data_start_row_index: usize,
        #[serde(rename = "minimumDataRows")]
        minimum_data_rows: usize,
        #[serde(rename = "requiredDataRows")]
        required_data_rows: usize,
        #[serde(rename = "templateRowIndex")]
        template_row_index: usize,
        #[serde(rename = "footerRowCount")]
        footer_row_count: usize,
    },
    #[serde(rename = "table_cell")]
    TableCell {
        #[serde(rename = "tableIndex")]
        table_index: usize,
        #[serde(rename = "rowIndex")]
        row_index: usize,
        #[serde(rename = "columnIndex")]
        column_index: usize,
        #[serde(rename = "expandRows")]
        expand_rows: Option<WordRowExpansion>,
    },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WordRowExpansion {
    template_row_index: usize,
    insert_before_last_row: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct WordExportRequest {
    document_path: String,
    family_id: String,
    mapping_version: String,
    operations: Vec<WordWriteOperation>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct WordExportResult {
    document_path: String,
    updated_fields: usize,
    completed_at: String,
}

#[derive(Debug, Serialize)]
struct WordExportError {
    code: &'static str,
    message: String,
}

impl WordExportError {
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}

struct DocxEntry {
    name: String,
    bytes: Vec<u8>,
    compression: zip::CompressionMethod,
    unix_mode: Option<u32>,
    is_directory: bool,
}

fn is_tag_boundary(byte: Option<u8>) -> bool {
    byte.is_some_and(|value| value == b'>' || value == b'/' || value.is_ascii_whitespace())
}

fn find_element_ranges(xml: &str, tag: &str, range: std::ops::Range<usize>) -> Vec<(usize, usize)> {
    let open_pattern = format!("<w:{tag}");
    let close_pattern = format!("</w:{tag}>");
    let bytes = xml.as_bytes();
    let mut result = Vec::new();
    let mut cursor = range.start;

    while cursor < range.end {
        let Some(relative_start) = xml[cursor..range.end].find(&open_pattern) else {
            break;
        };
        let start = cursor + relative_start;
        let boundary_index = start + open_pattern.len();
        if !is_tag_boundary(bytes.get(boundary_index).copied()) {
            cursor = boundary_index;
            continue;
        }
        let Some(relative_open_end) = xml[boundary_index..range.end].find('>') else {
            break;
        };
        let open_end = boundary_index + relative_open_end + 1;
        if bytes.get(open_end.saturating_sub(2)) == Some(&b'/') {
            result.push((start, open_end));
            cursor = open_end;
            continue;
        }

        let mut depth = 1usize;
        let mut scan = open_end;
        let mut element_end = None;
        while scan < range.end {
            let next_open = xml[scan..range.end]
                .find(&open_pattern)
                .map(|position| scan + position);
            let next_close = xml[scan..range.end]
                .find(&close_pattern)
                .map(|position| scan + position);
            match (next_open, next_close) {
                (_, None) => break,
                (Some(open), Some(close))
                    if open < close
                        && is_tag_boundary(bytes.get(open + open_pattern.len()).copied()) =>
                {
                    depth += 1;
                    scan = open + open_pattern.len();
                }
                (_, Some(close)) => {
                    depth -= 1;
                    scan = close + close_pattern.len();
                    if depth == 0 {
                        element_end = Some(scan);
                        break;
                    }
                }
            }
        }
        if let Some(end) = element_end {
            result.push((start, end));
            cursor = end;
        } else {
            break;
        }
    }
    result
}

fn escape_xml_text(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
}

fn ensure_table_row(
    xml: &mut String,
    table_index: usize,
    row_index: usize,
    expansion: Option<&WordRowExpansion>,
) -> Result<(), WordExportError> {
    loop {
        let tables = find_element_ranges(xml, "tbl", 0..xml.len());
        let table = tables.get(table_index).copied().ok_or_else(|| {
            WordExportError::new(
                "mapping_target_missing",
                format!("找不到 Word 表格索引 {table_index}。"),
            )
        })?;
        let rows = find_element_ranges(xml, "tr", table.0..table.1);
        let needs_expansion = expansion.is_some_and(|rule| {
            rule.insert_before_last_row && row_index >= rows.len().saturating_sub(1)
        });
        if row_index < rows.len() && !needs_expansion {
            return Ok(());
        }
        let rule = expansion.ok_or_else(|| {
            WordExportError::new(
                "mapping_target_missing",
                format!("Word 表格缺少資料列索引 {row_index}。"),
            )
        })?;
        if !rule.insert_before_last_row || rows.len() < 2 {
            return Err(WordExportError::new(
                "mapping_target_missing",
                "Word 動態資料列設定無效。",
            ));
        }
        let template = rows.get(rule.template_row_index).copied().ok_or_else(|| {
            WordExportError::new("mapping_target_missing", "找不到可複製的 Word 範本資料列。")
        })?;
        let cloned_row = xml[template.0..template.1].to_owned();
        let insertion_index = rows.last().expect("rows length checked").0;
        xml.insert_str(insertion_index, &cloned_row);
    }
}

fn resize_table_data_rows(
    xml: &mut String,
    table_index: usize,
    data_start_row_index: usize,
    minimum_data_rows: usize,
    required_data_rows: usize,
    template_row_index: usize,
    footer_row_count: usize,
) -> Result<(), WordExportError> {
    let desired_data_rows = minimum_data_rows.max(required_data_rows);
    loop {
        let tables = find_element_ranges(xml, "tbl", 0..xml.len());
        let table = tables.get(table_index).copied().ok_or_else(|| {
            WordExportError::new(
                "mapping_target_missing",
                format!("找不到 Word 表格索引 {table_index}。"),
            )
        })?;
        let rows = find_element_ranges(xml, "tr", table.0..table.1);
        if rows.len() < data_start_row_index + footer_row_count {
            return Err(WordExportError::new(
                "mapping_target_missing",
                "Word 表格列結構與 mapping 不相容。",
            ));
        }
        let current_data_rows = rows.len() - data_start_row_index - footer_row_count;
        if current_data_rows == desired_data_rows {
            return Ok(());
        }
        if current_data_rows < desired_data_rows {
            let template = rows.get(template_row_index).copied().ok_or_else(|| {
                WordExportError::new("mapping_target_missing", "找不到可複製的 Word 範本資料列。")
            })?;
            let insertion_row_index = rows.len() - footer_row_count;
            let insertion_index = rows[insertion_row_index].0;
            let cloned_row = xml[template.0..template.1].to_owned();
            xml.insert_str(insertion_index, &cloned_row);
            continue;
        }

        let remove_start_row = data_start_row_index + desired_data_rows;
        let remove_end_row = data_start_row_index + current_data_rows - 1;
        xml.replace_range(rows[remove_start_row].0..rows[remove_end_row].1, "");
    }
}

fn replace_cell_text(
    xml: &mut String,
    table_index: usize,
    row_index: usize,
    column_index: usize,
    expansion: Option<&WordRowExpansion>,
    value: &str,
) -> Result<(), WordExportError> {
    ensure_table_row(xml, table_index, row_index, expansion)?;
    let tables = find_element_ranges(xml, "tbl", 0..xml.len());
    let table = tables[table_index];
    let rows = find_element_ranges(xml, "tr", table.0..table.1);
    let row = rows[row_index];
    let cells = find_element_ranges(xml, "tc", row.0..row.1);
    let cell = cells.get(column_index).copied().ok_or_else(|| {
        WordExportError::new(
            "mapping_target_missing",
            format!("Word 表格第 {row_index} 列缺少第 {column_index} 欄。"),
        )
    })?;
    let text_nodes = find_element_ranges(xml, "t", cell.0..cell.1);
    let escaped = escape_xml_text(value);

    if text_nodes.is_empty() {
        if value.is_empty() {
            return Ok(());
        }
        if let Some(position) = xml[cell.0..cell.1].rfind("</w:p>") {
            xml.insert_str(
                cell.0 + position,
                &format!("<w:r><w:t xml:space=\"preserve\">{escaped}</w:t></w:r>"),
            );
            return Ok(());
        }
        let paragraph_start = xml[cell.0..cell.1]
            .rfind("<w:p")
            .map(|position| cell.0 + position)
            .ok_or_else(|| {
                WordExportError::new("mapping_target_missing", "Word 儲存格內沒有可寫入的段落。")
            })?;
        let self_close = xml[paragraph_start..cell.1]
            .find("/>")
            .map(|position| paragraph_start + position)
            .ok_or_else(|| {
                WordExportError::new("mapping_target_missing", "Word 儲存格段落結構無效。")
            })?;
        xml.replace_range(
            self_close..self_close + 2,
            &format!("><w:r><w:t xml:space=\"preserve\">{escaped}</w:t></w:r></w:p>"),
        );
        return Ok(());
    }

    for (index, node) in text_nodes.iter().enumerate().rev() {
        let open_end = xml[node.0..node.1]
            .find('>')
            .map(|position| node.0 + position + 1)
            .ok_or_else(|| WordExportError::new("invalid_document", "Word 文字節點結構無效。"))?;
        let close_start = xml[open_end..node.1]
            .rfind("</w:t>")
            .map(|position| open_end + position)
            .ok_or_else(|| WordExportError::new("invalid_document", "Word 文字節點結構無效。"))?;
        xml.replace_range(
            open_end..close_start,
            if index == 0 { &escaped } else { "" },
        );
    }
    Ok(())
}

fn read_docx_entries(path: &Path) -> Result<Vec<DocxEntry>, WordExportError> {
    let file = File::open(path)
        .map_err(|error| WordExportError::new("invalid_document", error.to_string()))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|error| WordExportError::new("invalid_document", error.to_string()))?;
    let mut entries = Vec::with_capacity(archive.len());
    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|error| WordExportError::new("invalid_document", error.to_string()))?;
        let mut bytes = Vec::new();
        entry
            .read_to_end(&mut bytes)
            .map_err(|error| WordExportError::new("invalid_document", error.to_string()))?;
        entries.push(DocxEntry {
            name: entry.name().to_owned(),
            bytes,
            compression: entry.compression(),
            unix_mode: entry.unix_mode(),
            is_directory: entry.is_dir(),
        });
    }
    Ok(entries)
}

fn write_docx_entries(path: &Path, entries: &[DocxEntry]) -> Result<(), WordExportError> {
    let file = File::create_new(path)
        .map_err(|error| WordExportError::new("write_failed", error.to_string()))?;
    let mut writer = ZipWriter::new(file);
    for entry in entries {
        let mut options = SimpleFileOptions::default().compression_method(entry.compression);
        if let Some(mode) = entry.unix_mode {
            options = options.unix_permissions(mode);
        }
        if entry.is_directory {
            writer
                .add_directory(entry.name.as_str(), options)
                .map_err(|error| WordExportError::new("write_failed", error.to_string()))?;
        } else {
            writer
                .start_file(entry.name.as_str(), options)
                .map_err(|error| WordExportError::new("write_failed", error.to_string()))?;
            writer
                .write_all(&entry.bytes)
                .map_err(|error| WordExportError::new("write_failed", error.to_string()))?;
        }
    }
    writer
        .finish()
        .map_err(|error| WordExportError::new("write_failed", error.to_string()))?;
    Ok(())
}

fn inspect_docx(path: &Path) -> Result<WordDocumentInfo, WordExportError> {
    let is_docx = path
        .extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| extension.eq_ignore_ascii_case("docx"));
    if !is_docx {
        return Err(WordExportError::new(
            "invalid_document",
            "目前僅支援 .docx Word 文件。",
        ));
    }
    if !path.is_file() {
        return Err(WordExportError::new(
            "invalid_document",
            "指定的 Word 文件不存在或不是檔案。",
        ));
    }

    let metadata = fs::metadata(path).map_err(|error| {
        WordExportError::new(
            "invalid_document",
            format!("無法讀取 Word 文件資訊：{error}"),
        )
    })?;
    let file = File::open(path).map_err(|error| {
        WordExportError::new("invalid_document", format!("無法開啟 Word 文件：{error}"))
    })?;
    let mut archive = ZipArchive::new(file).map_err(|error| {
        WordExportError::new("invalid_document", format!("DOCX 結構無效：{error}"))
    })?;
    archive
        .by_name("[Content_Types].xml")
        .map_err(|_| WordExportError::new("invalid_document", "DOCX 缺少 [Content_Types].xml。"))?;
    archive
        .by_name("word/document.xml")
        .map_err(|_| WordExportError::new("invalid_document", "DOCX 缺少 word/document.xml。"))?;

    OpenOptions::new()
        .read(true)
        .write(true)
        .open(path)
        .map_err(|error| {
            WordExportError::new(
                "document_locked",
                format!("Word 文件目前不可寫入，可能已被鎖定：{error}"),
            )
        })?;

    let modified_at = metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs().to_string());
    Ok(WordDocumentInfo {
        path: path.to_string_lossy().into_owned(),
        file_name: path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("document.docx")
            .to_owned(),
        byte_length: metadata.len(),
        modified_at,
    })
}

#[tauri::command]
fn inspect_word_document(path: String) -> Result<WordDocumentInfo, WordExportError> {
    inspect_docx(Path::new(&path))
}

#[tauri::command]
fn write_word_document(request: WordExportRequest) -> Result<WordExportResult, WordExportError> {
    let target = PathBuf::from(&request.document_path);
    inspect_docx(&target)?;
    if request.operations.is_empty() {
        return Err(WordExportError::new(
            "mapping_not_configured",
            "欄位映射沒有產生任何寫入內容，Word 文件未被修改。",
        ));
    }

    if request.family_id.trim().is_empty() || request.mapping_version.trim().is_empty() {
        return Err(WordExportError::new(
            "mapping_not_configured",
            "Word mapping 識別資訊不完整。",
        ));
    }
    let updated_fields = request
        .operations
        .iter()
        .filter(|operation| matches!(&operation.target, WordFieldTarget::TableCell { .. }))
        .count();

    let mut entries = read_docx_entries(&target)?;
    let document = entries
        .iter_mut()
        .find(|entry| entry.name == "word/document.xml")
        .ok_or_else(|| WordExportError::new("invalid_document", "DOCX 缺少 word/document.xml。"))?;
    let mut document_xml = String::from_utf8(document.bytes.clone()).map_err(|_| {
        WordExportError::new("invalid_document", "word/document.xml 不是有效的 UTF-8。")
    })?;

    for operation in &request.operations {
        match &operation.target {
            WordFieldTarget::TableRows {
                table_index,
                data_start_row_index,
                minimum_data_rows,
                required_data_rows,
                template_row_index,
                footer_row_count,
            } => {
                resize_table_data_rows(
                    &mut document_xml,
                    *table_index,
                    *data_start_row_index,
                    *minimum_data_rows,
                    *required_data_rows,
                    *template_row_index,
                    *footer_row_count,
                )?;
            }
            WordFieldTarget::TableCell {
                table_index,
                row_index,
                column_index,
                expand_rows,
            } => {
                replace_cell_text(
                    &mut document_xml,
                    *table_index,
                    *row_index,
                    *column_index,
                    expand_rows.as_ref(),
                    &operation.value,
                )?;
            }
            WordFieldTarget::ContentControl { tag } => {
                return Err(WordExportError::new(
                    "mapping_target_unsupported",
                    format!(
                        "欄位 {} 使用尚未啟用的 Content Control tag：{tag}。",
                        operation.field_key
                    ),
                ));
            }
            WordFieldTarget::Bookmark { name } => {
                return Err(WordExportError::new(
                    "mapping_target_unsupported",
                    format!(
                        "欄位 {} 使用尚未啟用的 Bookmark：{name}。",
                        operation.field_key
                    ),
                ));
            }
        }
        let _display_format = &operation.format;
    }
    document.bytes = document_xml.into_bytes();

    let parent = target
        .parent()
        .ok_or_else(|| WordExportError::new("write_failed", "Word 文件路徑無效。"))?;
    let file_name = target
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("document.docx");
    let operation_id = Uuid::new_v4();
    let temp = parent.join(format!(".{file_name}.tmp-{operation_id}.docx"));
    let backup = parent.join(format!(".{file_name}.bak-{operation_id}.docx"));

    if let Err(error) = write_docx_entries(&temp, &entries) {
        let _ = fs::remove_file(&temp);
        return Err(error);
    }
    if let Err(error) = inspect_docx(&temp) {
        let _ = fs::remove_file(&temp);
        return Err(WordExportError::new(
            "write_failed",
            format!("暫存 DOCX 驗證失敗：{}", error.message),
        ));
    }

    fs::rename(&target, &backup).map_err(|error| {
        WordExportError::new(
            "document_locked",
            format!("無法建立 Word 安全備份：{error}"),
        )
    })?;
    if let Err(error) = fs::rename(&temp, &target) {
        let _ = fs::rename(&backup, &target);
        let _ = fs::remove_file(&temp);
        return Err(WordExportError::new(
            "write_failed",
            format!("無法替換 Word 文件：{error}"),
        ));
    }
    let _ = fs::remove_file(&backup);

    let completed_at = std::time::SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs().to_string())
        .unwrap_or_else(|_| "0".to_owned());
    Ok(WordExportResult {
        document_path: request.document_path,
        updated_fields,
        completed_at,
    })
}

#[cfg(test)]
mod word_export_tests {
    use super::{replace_cell_text, resize_table_data_rows, WordRowExpansion};

    fn sample_xml() -> String {
        "<w:document><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Other</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr><w:tr><w:tc><w:p/></w:tc><w:tc><w:p><w:r><w:t>1.75</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p/></w:tc><w:tc><w:p/></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Footer</w:t></w:r></w:p></w:tc><w:tc><w:p/></w:tc></w:tr></w:tbl></w:body></w:document>".to_owned()
    }

    #[test]
    fn writes_text_into_an_empty_table_cell() {
        let mut xml = sample_xml();
        replace_cell_text(&mut xml, 1, 1, 0, None, "Vertical & Top").unwrap();
        assert!(xml.contains("Vertical &amp; Top"));
        assert!(xml.contains("Other"));
    }

    #[test]
    fn clones_a_template_row_before_the_footer() {
        let mut xml = sample_xml();
        replace_cell_text(
            &mut xml,
            1,
            3,
            0,
            Some(&WordRowExpansion {
                template_row_index: 2,
                insert_before_last_row: true,
            }),
            "Added row",
        )
        .unwrap();
        assert!(xml.find("Added row").unwrap() < xml.find("Footer").unwrap());
    }

    #[test]
    fn resizes_only_the_data_row_region() {
        let mut xml = sample_xml();
        resize_table_data_rows(&mut xml, 1, 1, 2, 4, 2, 1).unwrap();
        assert_eq!(
            super::find_element_ranges(&xml, "tr", 0..xml.len()).len(),
            7
        );
        assert!(xml.contains("Header"));
        assert!(xml.contains("Footer"));
    }
}

fn open_database(path: &Path) -> Result<Connection, String> {
    let connection = Connection::open(path).map_err(|e| e.to_string())?;
    connection
        .execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;")
        .map_err(|e| e.to_string())?;
    connection
        .execute_batch(include_str!("../migrations/0001_initial.sql"))
        .map_err(|e| e.to_string())?;
    connection
        .execute_batch(include_str!("../migrations/0002_m44_attachments.sql"))
        .map_err(|e| e.to_string())?;
    let has_m44_roles: bool = connection
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version=3)",
            [],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    if !has_m44_roles {
        connection
            .execute_batch(include_str!("../migrations/0003_m44_attachment_roles.sql"))
            .map_err(|e| e.to_string())?;
    }
    let has_m44_metadata_sources: bool = connection
        .query_row(
            "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version=4)",
            [],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    if !has_m44_metadata_sources {
        connection
            .execute_batch(include_str!("../migrations/0004_m44_import_sources.sql"))
            .map_err(|e| e.to_string())?;
    }
    Ok(connection)
}

fn m44_data_mime_type(path: &Path) -> Option<&'static str> {
    match path.extension()?.to_str()?.to_ascii_lowercase().as_str() {
        "xlsx" => Some("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"),
        "xlsm" => Some("application/vnd.ms-excel.sheet.macroEnabled.12"),
        "xls" => Some("application/vnd.ms-excel"),
        "csv" => Some("text/csv"),
        _ => None,
    }
}

fn hash_m44_source(path: &Path, file_name: &str) -> Result<(String, u64), String> {
    let mut file = File::open(path).map_err(|error| format!("無法讀取 {file_name}：{error}"))?;
    let byte_length = file
        .metadata()
        .map_err(|error| format!("無法取得 {file_name} 的檔案大小：{error}"))?
        .len();
    let mut hasher = Sha256::new();
    let mut buffer = [0_u8; 64 * 1024];
    loop {
        let read = file
            .read(&mut buffer)
            .map_err(|error| format!("無法讀取 {file_name}：{error}"))?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok((format!("{:x}", hasher.finalize()), byte_length))
}

fn gcd_i128(mut left: i128, mut right: i128) -> i128 {
    left = left.abs();
    right = right.abs();
    while right != 0 {
        (left, right) = (right, left % right);
    }
    left.max(1)
}

fn rational(numerator: i128, denominator: i128) -> Rational {
    let divisor = gcd_i128(numerator, denominator);
    let sign = if denominator < 0 { -1 } else { 1 };
    Rational {
        numerator: numerator / divisor * sign,
        denominator: denominator.abs() / divisor,
    }
}

fn parse_m44_decimal(raw: &str) -> Option<Rational> {
    let value = raw.trim();
    if value.is_empty() {
        return None;
    }
    let (negative, unsigned) = match value.as_bytes().first() {
        Some(b'-') => (true, &value[1..]),
        Some(b'+') => (false, &value[1..]),
        _ => (false, value),
    };
    let mut parts = unsigned.split('.');
    let integer = parts.next()?;
    let fraction = parts.next().unwrap_or("");
    if parts.next().is_some()
        || (integer.is_empty() && fraction.is_empty())
        || !integer.bytes().all(|byte| byte.is_ascii_digit())
        || !fraction.bytes().all(|byte| byte.is_ascii_digit())
    {
        return None;
    }
    let scale = 10_i128.checked_pow(fraction.len() as u32)?;
    let digits = format!(
        "{}{}",
        if integer.is_empty() { "0" } else { integer },
        fraction
    );
    let mut numerator = digits.parse::<i128>().ok()?;
    if negative {
        numerator = -numerator;
    }
    Some(rational(numerator, scale))
}

fn rational_subtract(left: Rational, right: Rational) -> Rational {
    rational(
        left.numerator * right.denominator - right.numerator * left.denominator,
        left.denominator * right.denominator,
    )
}

fn rational_divide(left: Rational, right: Rational) -> Rational {
    rational(
        left.numerator * right.denominator,
        left.denominator * right.numerator,
    )
}

fn rational_compare(left: Rational, right: Rational) -> std::cmp::Ordering {
    (left.numerator * right.denominator).cmp(&(right.numerator * left.denominator))
}

fn exact_rational(value: Rational) -> String {
    let mut denominator = value.denominator;
    let mut twos = 0_u32;
    let mut fives = 0_u32;
    while denominator % 2 == 0 {
        denominator /= 2;
        twos += 1;
    }
    while denominator % 5 == 0 {
        denominator /= 5;
        fives += 1;
    }
    if denominator != 1 {
        return format!("{}/{}", value.numerator, value.denominator);
    }
    let places = twos.max(fives);
    let scaled = value.numerator * (10_i128.pow(places) / value.denominator);
    if places == 0 {
        return scaled.to_string();
    }
    let negative = scaled < 0;
    let digits = scaled.abs().to_string().chars().collect::<String>();
    let padded = format!("{:0>width$}", digits, width = places as usize + 1);
    let split = padded.len() - places as usize;
    let fraction = padded[split..].trim_end_matches('0');
    format!(
        "{}{}{}",
        if negative { "-" } else { "" },
        &padded[..split],
        if fraction.is_empty() {
            String::new()
        } else {
            format!(".{fraction}")
        }
    )
}

fn parse_m44_timestamp(raw: &str) -> Option<u64> {
    let value = raw.split_whitespace().collect::<Vec<_>>().join(" ");
    let period = if value.contains(" 上午 ") {
        Some(false)
    } else if value.contains(" 下午 ") {
        Some(true)
    } else {
        None
    };
    let normalized = value
        .replace(" 上午 ", " ")
        .replace(" 下午 ", " ")
        .replace('T', " ")
        .replace('-', "/");
    let mut parsed = NaiveDateTime::parse_from_str(&normalized, "%Y/%m/%d %H:%M:%S")
        .ok()
        .or_else(|| {
            NaiveDate::parse_from_str(&normalized, "%Y/%m/%d")
                .ok()?
                .and_hms_opt(0, 0, 0)
        })?;
    if let Some(pm) = period {
        let hour = parsed.hour();
        if hour == 0 || hour > 12 {
            return None;
        }
        parsed = parsed.with_hour(hour % 12 + if pm { 12 } else { 0 })?;
    }
    u64::try_from(parsed.and_utc().timestamp()).ok()
}

fn format_m44_time(timestamp: u64) -> String {
    chrono::DateTime::from_timestamp(timestamp as i64, 0)
        .expect("validated Time")
        .format("%Y-%m-%dT%H:%M:%S")
        .to_string()
}

struct M44SourceSeries {
    points: BTreeMap<u64, Rational>,
    source_rows: BTreeMap<u64, u64>,
}

impl std::ops::Deref for M44SourceSeries {
    type Target = BTreeMap<u64, Rational>;
    fn deref(&self) -> &Self::Target {
        &self.points
    }
}

fn attach_m44_source_rows(
    result: &mut M44ResultInfo,
    dropped: &M44SourceSeries,
    reference: &M44SourceSeries,
) -> Result<(), String> {
    let initial = parse_m44_timestamp(&result.t0).ok_or("起算時間格式無效。")?;
    let maximum = parse_m44_timestamp(&result.maximum_pair_time).ok_or("最大值時間格式無效。")?;
    result.initial_dropped_source_row = Some(
        *dropped
            .source_rows
            .get(&initial)
            .ok_or("找不到 Dropped 起算來源行號。")?,
    );
    result.initial_reference_source_row = Some(
        *reference
            .source_rows
            .get(&initial)
            .ok_or("找不到 Reference 起算來源行號。")?,
    );
    result.maximum_pair_dropped_source_row = Some(
        *dropped
            .source_rows
            .get(&maximum)
            .ok_or("找不到 Dropped 最大值來源行號。")?,
    );
    result.maximum_pair_reference_source_row = Some(
        *reference
            .source_rows
            .get(&maximum)
            .ok_or("找不到 Reference 最大值來源行號。")?,
    );
    Ok(())
}

// Only byte positions and line numbers are retained temporarily, never line content.
struct M44LineReader<R> {
    inner: R,
    first_content: std::rc::Rc<std::cell::RefCell<Vec<(u64, u64)>>>,
    offset: u64,
    line: u64,
    at_start: bool,
    previous_cr: bool,
}

impl<R: Read> Read for M44LineReader<R> {
    fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
        let length = self.inner.read(buffer)?;
        for byte in &buffer[..length] {
            if *byte == b'\r' {
                self.line += 1;
                self.at_start = true;
                self.previous_cr = true;
            } else if *byte == b'\n' {
                if !self.previous_cr {
                    self.line += 1;
                }
                self.at_start = true;
                self.previous_cr = false;
            } else {
                self.previous_cr = false;
                if self.at_start && !byte.is_ascii_whitespace() {
                    self.first_content
                        .borrow_mut()
                        .push((self.offset, self.line));
                    self.at_start = false;
                }
            }
            self.offset += 1;
        }
        Ok(length)
    }
}

fn read_m44_csv(path: &Path, label: &str) -> Result<M44SourceSeries, String> {
    let file = File::open(path).map_err(|error| format!("無法讀取 {label}：{error}"))?;
    let decoder = DecodeReaderBytesBuilder::new()
        .encoding(Some(BIG5))
        .build(file);
    let first_content = std::rc::Rc::new(std::cell::RefCell::new(Vec::new()));
    let tracked = M44LineReader {
        inner: decoder,
        first_content: first_content.clone(),
        offset: 0,
        line: 1,
        at_start: true,
        previous_cr: false,
    };
    let mut reader = csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .from_reader(tracked);
    let mut time_index = None;
    let mut voltage_index = None;
    let mut step_index = None;
    let mut points = BTreeMap::new();
    let mut source_rows = BTreeMap::new();
    for (row_index, record) in reader.records().enumerate() {
        let record =
            record.map_err(|error| format!("{label} 第 {} 列無法解析：{error}", row_index + 1))?;
        if time_index.is_none() {
            time_index = record
                .iter()
                .position(|value| value.trim().eq_ignore_ascii_case("Time"));
            voltage_index = record
                .iter()
                .position(|value| value.trim().eq_ignore_ascii_case("Voltage"));
            step_index = record
                .iter()
                .position(|value| value.trim().eq_ignore_ascii_case("Step"));
            if time_index.is_some() && voltage_index.is_some() {
                continue;
            }
            time_index = None;
            voltage_index = None;
            continue;
        }
        let time_raw = record
            .get(time_index.expect("header located"))
            .unwrap_or("")
            .trim();
        let value_raw = record
            .get(voltage_index.expect("header located"))
            .unwrap_or("");
        if (time_raw.is_empty() && value_raw.trim().is_empty())
            || (value_raw.trim().is_empty()
                && step_index.and_then(|i| record.get(i)).map(str::trim) == Some("0"))
        {
            continue;
        }
        let timestamp = parse_m44_timestamp(time_raw).ok_or_else(|| {
            format!(
                "{label} 第 {} 列的 Time 格式無效：{time_raw}",
                row_index + 1
            )
        })?;
        let value = parse_m44_decimal(value_raw)
            .ok_or_else(|| format!("{label} 第 {} 列的 Voltage 數值無效。", row_index + 1))?;
        if points.insert(timestamp, value).is_some() {
            return Err(format!("{label} 含有重複的 Time：{timestamp} 秒"));
        }
        let record_offset = record.position().ok_or("CSV 來源位置無效。")?.byte();
        let positions = first_content.borrow();
        let physical_line = positions
            .get(positions.partition_point(|(offset, _)| *offset < record_offset))
            .ok_or("CSV 來源行號無效。")?
            .1;
        source_rows.insert(timestamp, physical_line);
    }
    if time_index.is_none() || voltage_index.is_none() {
        return Err(format!("{label} 找不到 Time 與 Voltage 欄位。"));
    }
    if points.is_empty() {
        return Err(format!("{label} 沒有可用的 Time 與 Voltage 數據。"));
    }
    Ok(M44SourceSeries {
        points,
        source_rows,
    })
}

fn m44_stable_candidates(points: &BTreeMap<u64, Rational>) -> std::collections::BTreeSet<u64> {
    let ordered: Vec<_> = points.iter().collect();
    ordered
        .windows(10)
        .filter(|window| {
            let baseline = *window[0].1;
            baseline.numerator != 0
                && window[1..].iter().all(|(_, value)| {
                    let difference = rational_subtract(**value, baseline);
                    rational_compare(
                        rational(difference.numerator.abs() * 1000, difference.denominator),
                        rational(baseline.numerator.abs(), baseline.denominator),
                    )
                    .is_le()
                })
        })
        .map(|window| *window[0].0)
        .collect()
}

fn calculate_m44_pair(
    dropped: &BTreeMap<u64, Rational>,
    reference: &BTreeMap<u64, Rational>,
    generated_at: &str,
) -> Result<M44ResultInfo, String> {
    let common_times: Vec<_> = dropped
        .keys()
        .filter(|time| reference.contains_key(*time))
        .copied()
        .collect();
    if common_times.is_empty() {
        return Err("兩份檔案不存在相同的 Time，已停止計算。".into());
    }
    let dropped_candidates = m44_stable_candidates(dropped);
    let reference_candidates = m44_stable_candidates(reference);
    let t0 = common_times
        .into_iter()
        .find(|time| dropped_candidates.contains(time) && reference_candidates.contains(time))
        .ok_or("找不到兩檔穩定候選筆中 Time 相同的共同起算點（每檔至少需要 10 筆原始資料）。")?;
    let t1 = t0.checked_add(86400).ok_or("Time 範圍超出可計算上限。")?;
    let dropped_baseline = dropped[&t0];
    let reference_baseline = reference[&t0];
    let mut maximum_pair: Option<(Rational, Rational, Rational, u64)> = None;
    let mut valid_pair_count = 0_usize;
    for (timestamp, dropped_value) in dropped.range(t0..=t1) {
        let Some(reference_value) = reference.get(timestamp) else {
            continue;
        };
        if reference_value.numerator == 0 {
            return Err(format!(
                "Time {} 的 Reference Battery 電壓為 0，無法計算 Voltage difference (%)。",
                format_m44_time(*timestamp)
            ));
        }
        valid_pair_count += 1;
        let difference = rational_subtract(*dropped_value, *reference_value);
        let percent = rational_divide(
            rational(difference.numerator.abs() * 100, difference.denominator),
            *reference_value,
        );
        if maximum_pair.as_ref().map_or(true, |(maximum, _, _, _)| {
            rational_compare(percent, *maximum).is_gt()
        }) {
            maximum_pair = Some((percent, *dropped_value, *reference_value, *timestamp));
        }
    }
    let (percent, dropped_voltage, reference_voltage, maximum_time) =
        maximum_pair.ok_or("有效範圍內沒有成對資料。")?;
    let verdict = if rational_compare(percent, rational(5, 1)).is_gt() {
        "FAIL"
    } else {
        "PASS"
    };
    Ok(M44ResultInfo {
        rule_version: "m44-stable-before-pair-0p1-v7".into(),
        generated_at: generated_at.into(),
        t0: format_m44_time(t0),
        t1: format_m44_time(t1),
        valid_pair_count,
        initial_dropped_v: exact_rational(dropped_baseline),
        initial_reference_v: exact_rational(reference_baseline),
        maximum_pair_dropped_v: exact_rational(dropped_voltage),
        maximum_pair_reference_v: exact_rational(reference_voltage),
        maximum_pair_time: format_m44_time(maximum_time),
        initial_dropped_source_row: None,
        initial_reference_source_row: None,
        maximum_pair_dropped_source_row: None,
        maximum_pair_reference_source_row: None,
        voltage_difference_percent: exact_rational(percent),
        verdict: verdict.into(),
    })
}

#[cfg(test)]
mod m44_attachment_tests {
    use super::{
        calculate_m44_pair, m44_data_mime_type, parse_m44_timestamp, rational, read_m44_csv,
    };
    use encoding_rs::BIG5;
    use rusqlite::Connection;
    use std::{collections::BTreeMap, fs, path::Path};
    use uuid::Uuid;

    #[test]
    fn accepts_excel_and_csv_but_rejects_other_files() {
        assert_eq!(
            m44_data_mime_type(Path::new("drop.xlsx")),
            Some("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        );
        assert_eq!(
            m44_data_mime_type(Path::new("reference.CSV")),
            Some("text/csv")
        );
        assert_eq!(m44_data_mime_type(Path::new("report.pdf")), None);
    }

    #[test]
    fn stores_only_fixed_source_metadata_for_new_imports() {
        let connection = Connection::open_in_memory().unwrap();
        connection
            .execute_batch(include_str!("../migrations/0001_initial.sql"))
            .unwrap();
        connection
            .execute_batch(include_str!("../migrations/0002_m44_attachments.sql"))
            .unwrap();
        connection
            .execute_batch(include_str!("../migrations/0003_m44_attachment_roles.sql"))
            .unwrap();
        connection
            .execute_batch(include_str!("../migrations/0004_m44_import_sources.sql"))
            .unwrap();
        connection.execute(
            "INSERT INTO m44_import_sources (id, project_id, test_run_id, source_role, source_sha256, original_name, byte_length, mime_type, imported_at)
             VALUES ('source-1', 'project-1', 'run-1', 'dropped', 'abc', 'drop.csv', 999999999, 'text/csv', '2026-11-24T00:00:00Z')",
            [],
        ).unwrap();
        connection.execute(
            "INSERT INTO m44_import_sources (id, project_id, test_run_id, source_role, source_sha256, original_name, byte_length, mime_type, imported_at)
             VALUES ('source-2', 'project-1', 'run-1', 'dropped', 'def', 'replacement.csv', 12, 'text/csv', '2026-11-24T01:00:00Z')
             ON CONFLICT(test_run_id, source_role) DO UPDATE SET id=excluded.id, source_sha256=excluded.source_sha256, original_name=excluded.original_name, byte_length=excluded.byte_length, imported_at=excluded.imported_at",
            [],
        ).unwrap();
        let columns = connection
            .prepare("PRAGMA table_info(m44_import_sources)")
            .unwrap()
            .query_map([], |row| row.get::<_, String>(1))
            .unwrap()
            .collect::<Result<Vec<_>, _>>()
            .unwrap();
        assert!(!columns
            .iter()
            .any(|column| column == "content" || column == "raw_data"));
        let blob_count: i64 = connection
            .query_row("SELECT COUNT(*) FROM content_blobs", [], |row| row.get(0))
            .unwrap();
        assert_eq!(blob_count, 0);
        let source_count: i64 = connection
            .query_row("SELECT COUNT(*) FROM m44_import_sources", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(source_count, 1);
        let source_name: String = connection
            .query_row("SELECT original_name FROM m44_import_sources", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert_eq!(source_name, "replacement.csv");
    }

    fn at(seconds: u64) -> u64 {
        parse_m44_timestamp("2026/1/1 17:00:00").unwrap() + seconds
    }
    fn stable() -> BTreeMap<u64, super::Rational> {
        (0..10)
            .map(|second| (at(second), rational(100, 1)))
            .collect()
    }

    #[test]
    fn reads_cp950_time_ignoring_total_time_and_instrument_metadata() {
        let path = std::env::temp_dir().join(format!("m44-{}.csv", Uuid::new_v4()));
        let source = "No,Time,Step,ActionMode,Loop,Voltage,TotalTime\r\n1,00:00:01,0,StartTime,2026/9/18 17:04\r\n1,2026/9/18 下午 05:04:33,1,Discharge,0,17.073,invalid\r\n2,2026/9/19 上午 12:00:00,1,Discharge,0,17.5,invalid\r\n";
        let (encoded, _, _) = BIG5.encode(source);
        fs::write(&path, encoded).unwrap();
        let points = read_m44_csv(&path, "test").unwrap();
        fs::remove_file(path).unwrap();
        assert_eq!(points.len(), 2);
        assert_eq!(
            points[&parse_m44_timestamp("2026/9/19 00:00:00").unwrap()],
            rational(175, 10)
        );
        assert_eq!(
            parse_m44_timestamp("2026/9/19 下午 12:00:00"),
            parse_m44_timestamp("2026/9/19 12:00:00")
        );
        assert!(parse_m44_timestamp("2026/2/30 01:00:00").is_none());
        assert_eq!(
            parse_m44_timestamp("2026/9/19"),
            parse_m44_timestamp("2026/9/19 00:00:00")
        );
    }

    #[test]
    fn source_rows_include_header_metadata_blank_and_multiline_records() {
        let left_path = std::env::temp_dir().join(format!("m44-left-{}.csv", Uuid::new_v4()));
        let right_path = std::env::temp_dir().join(format!("m44-right-{}.csv", Uuid::new_v4()));
        let mut left = String::from("Time,Step,Voltage,Note\nunused,0,,\"meta\ncontinued\"\n\n");
        let mut right = String::from("Time,Step,Voltage,Note\nunused,0,,meta\n");
        for second in 0..10 {
            let row = format!("2026/1/1 17:00:{second:02},1,100,\n");
            left.push_str(&row);
            right.push_str(&row);
        }
        left.push_str("2026/1/1 17:00:20,1,90,\n");
        right.push_str("2026/1/1 17:00:20,1,100,\n");
        fs::write(&left_path, left).unwrap();
        fs::write(&right_path, right).unwrap();
        let dropped = read_m44_csv(&left_path, "Dropped").unwrap();
        let reference = read_m44_csv(&right_path, "Reference").unwrap();
        fs::remove_file(left_path).unwrap();
        fs::remove_file(right_path).unwrap();
        let mut result = calculate_m44_pair(&dropped, &reference, "test").unwrap();
        super::attach_m44_source_rows(&mut result, &dropped, &reference).unwrap();
        assert_eq!(result.initial_dropped_source_row, Some(5));
        assert_eq!(result.initial_reference_source_row, Some(3));
        assert_eq!(result.maximum_pair_dropped_source_row, Some(15));
        assert_eq!(result.maximum_pair_reference_source_row, Some(13));
    }

    #[test]
    fn initial_spike_is_excluded_at_point_one_percent_for_either_battery() {
        let mut spike: BTreeMap<_, _> = (0..11)
            .map(|second| (at(second), rational(17099, 1000)))
            .collect();
        spike.insert(at(0), rational(17174, 1000));
        let other: BTreeMap<_, _> = (0..11)
            .map(|second| (at(second), rational(16969, 1000)))
            .collect();
        for (dropped, reference) in [(&spike, &other), (&other, &spike)] {
            assert_eq!(
                calculate_m44_pair(dropped, reference, "test").unwrap().t0,
                "2026-01-01T17:00:01"
            );
        }
    }

    #[test]
    fn raw_stability_precedes_pairing_for_both_batteries() {
        let mut outlier: BTreeMap<_, _> = (0..20)
            .map(|second| (at(second), rational(100, 1)))
            .collect();
        outlier.insert(at(1), rational(999, 1));
        let missing: BTreeMap<_, _> = (0..20)
            .filter(|second| *second != 1)
            .map(|second| (at(second), rational(100, 1)))
            .collect();
        for (dropped, reference) in [(&outlier, &missing), (&missing, &outlier)] {
            assert_eq!(
                calculate_m44_pair(dropped, reference, "test").unwrap().t0,
                "2026-01-01T17:00:02"
            );
        }
        let mut sparse: BTreeMap<_, _> = (100..109)
            .map(|second| (at(second), rational(100, 1)))
            .collect();
        sparse.insert(at(0), rational(100, 1));
        let result = calculate_m44_pair(&stable(), &sparse, "test").unwrap();
        assert_eq!(result.valid_pair_count, 1);
        assert_eq!(result.t0, "2026-01-01T17:00:00");
    }

    #[test]
    fn stable_time_window_filters_outliers_and_counts_inclusive_endpoints() {
        let mut dropped = stable();
        let mut reference = stable();
        for points in [&mut dropped, &mut reference] {
            points.insert(at(0) - 1, rational(200, 1));
            points.insert(at(86400), rational(100, 1));
        }
        dropped.insert(at(20), rational(90, 1));
        reference.insert(at(20), rational(100, 1));
        dropped.insert(at(86401), rational(999, 1));
        reference.insert(at(86401), rational(1, 1));
        dropped.insert(at(30), rational(999, 1));
        let result = calculate_m44_pair(&dropped, &reference, "test").unwrap();
        assert_eq!(result.valid_pair_count, 12);
        assert_eq!(result.t0, "2026-01-01T17:00:00");
        assert_eq!(result.t1, "2026-01-02T17:00:00");
        assert_eq!(result.maximum_pair_time, "2026-01-01T17:00:20");
        assert_eq!(result.maximum_pair_dropped_v, "90");
        assert_eq!(result.voltage_difference_percent, "10");
        assert_eq!(result.verdict, "FAIL");
    }

    #[test]
    fn stability_boundary_zero_reference_and_earliest_ties() {
        let mut dropped = stable();
        let mut reference = stable();
        for seconds in 1..10 {
            dropped.insert(at(seconds), rational(1001, 10));
        }
        assert!(calculate_m44_pair(&dropped, &reference, "test").is_ok());
        dropped.insert(at(9), rational(10010000001, 100000000));
        assert!(calculate_m44_pair(&dropped, &reference, "test").is_err());
        dropped = stable();
        for seconds in [20, 21] {
            dropped.insert(at(seconds), rational(95, 1));
            reference.insert(at(seconds), rational(100, 1));
        }
        let result = calculate_m44_pair(&dropped, &reference, "test").unwrap();
        assert_eq!(result.maximum_pair_time, "2026-01-01T17:00:20");
        assert_eq!(result.voltage_difference_percent, "5");
        assert_eq!(result.verdict, "PASS");
        reference.insert(at(21), rational(0, 1));
        assert!(calculate_m44_pair(&dropped, &reference, "test")
            .unwrap_err()
            .contains("電壓為 0"));
        assert!(calculate_m44_pair(&BTreeMap::new(), &reference, "test").is_err());
        reference = stable();
        reference.remove(&at(0));
        assert!(calculate_m44_pair(&stable(), &reference, "test")
            .unwrap_err()
            .contains("起算點"));
    }

    #[test]
    #[ignore = "requires user-supplied CSV directory in M44_SAMPLE_DIR"]
    fn validates_external_time_csv_pair() {
        let directory = std::env::var("M44_SAMPLE_DIR").expect("M44_SAMPLE_DIR required");
        let dropped = read_m44_csv(
            &Path::new(&directory).join(
                std::env::var("M44_DROPPED_NAME")
                    .unwrap_or_else(|_| "Battery to be Dropped.CSV".into()),
            ),
            "Dropped",
        )
        .unwrap();
        let reference = read_m44_csv(
            &Path::new(&directory).join(
                std::env::var("M44_REFERENCE_NAME")
                    .unwrap_or_else(|_| "Reference Battery.CSV".into()),
            ),
            "Reference",
        )
        .unwrap();
        let mut result = calculate_m44_pair(&dropped, &reference, "validation").unwrap();
        super::attach_m44_source_rows(&mut result, &dropped, &reference).unwrap();
        println!("{}", serde_json::to_string(&result).unwrap());
    }
}

#[tauri::command]
fn import_m44_data_attachment(
    project_id: String,
    test_run_id: String,
    path: String,
    role: String,
    state: State<'_, AppState>,
) -> Result<M44AttachmentInfo, String> {
    if role != "dropped" && role != "reference" {
        return Err("匯入來源角色無效。".into());
    }
    let database_path = state
        .autosave_path
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .ok_or("尚未初始化資料庫")?;
    let mut connection = open_database(&database_path)?;
    let path = PathBuf::from(path);
    let mime_type =
        m44_data_mime_type(&path).ok_or("只允許匯入 .xlsx、.xlsm、.xls 或 .csv 檔案。")?;
    let file_name = path
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or("匯入檔名無效。")?
        .to_owned();
    let (sha256, byte_length) = hash_m44_source(&path, &file_name)?;
    let duplicate_count: i64 = connection
        .query_row(
            "SELECT
               (SELECT COUNT(*) FROM m44_import_sources WHERE test_run_id=?1 AND source_sha256=?2 AND source_role<>?3) +
               (SELECT COUNT(*) FROM test_run_attachments WHERE test_run_id=?1 AND blob_sha256=?2 AND attachment_role<>?3)",
            params![test_run_id, sha256, role],
            |row| row.get(0),
        )
        .map_err(|e| e.to_string())?;
    if duplicate_count > 0 {
        return Err(format!("此 Test Run 已匯入相同內容的來源檔案：{file_name}"));
    }

    let imported_at: String = connection
        .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |row| {
            row.get(0)
        })
        .map_err(|e| e.to_string())?;
    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    let id = Uuid::new_v4().to_string();
    transaction.execute(
        "INSERT INTO m44_import_sources (id, project_id, test_run_id, source_role, source_sha256, original_name, byte_length, mime_type, imported_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         ON CONFLICT(test_run_id, source_role) DO UPDATE SET
           id=excluded.id,
           project_id=excluded.project_id,
           source_sha256=excluded.source_sha256,
           original_name=excluded.original_name,
           byte_length=excluded.byte_length,
           mime_type=excluded.mime_type,
           imported_at=excluded.imported_at",
        params![id, project_id, test_run_id, role, sha256, file_name, byte_length as i64, mime_type, imported_at],
    ).map_err(|e| e.to_string())?;
    transaction.commit().map_err(|e| e.to_string())?;
    Ok(M44AttachmentInfo {
        id,
        role,
        file_name,
        byte_length,
        sha256,
        imported_at,
    })
}

#[tauri::command]
fn import_m44_data_pair(
    project_id: String,
    test_run_id: String,
    dropped_path: String,
    reference_path: String,
    state: State<'_, AppState>,
) -> Result<M44PairImportInfo, String> {
    let database_path = state
        .autosave_path
        .lock()
        .map_err(|error| error.to_string())?
        .clone()
        .ok_or("尚未初始化資料庫")?;
    let dropped_path = PathBuf::from(dropped_path);
    let reference_path = PathBuf::from(reference_path);
    for (path, label) in [
        (&dropped_path, "Battery to be Dropped"),
        (&reference_path, "Reference Battery"),
    ] {
        if m44_data_mime_type(path) != Some("text/csv") {
            return Err(format!(
                "{label}：目前已依實際樣本完成 CSV 計算；Excel 欄位格式尚未驗證，請先匯入 .csv。"
            ));
        }
    }

    let dropped_points = read_m44_csv(&dropped_path, "Battery to be Dropped CSV")?;
    let reference_points = read_m44_csv(&reference_path, "Reference Battery CSV")?;
    let dropped_name = dropped_path
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or("Battery to be Dropped 匯入檔名無效。")?
        .to_owned();
    let reference_name = reference_path
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or("Reference Battery 匯入檔名無效。")?
        .to_owned();
    let (dropped_sha256, dropped_byte_length) = hash_m44_source(&dropped_path, &dropped_name)?;
    let (reference_sha256, reference_byte_length) =
        hash_m44_source(&reference_path, &reference_name)?;
    if dropped_sha256 == reference_sha256 {
        return Err("兩個匯入口不可使用內容完全相同的檔案。".into());
    }

    let mut connection = open_database(&database_path)?;
    let imported_at: String = connection
        .query_row("SELECT strftime('%Y-%m-%dT%H:%M:%fZ','now')", [], |row| {
            row.get(0)
        })
        .map_err(|error| error.to_string())?;
    let mut result = calculate_m44_pair(&dropped_points, &reference_points, &imported_at)?;
    attach_m44_source_rows(&mut result, &dropped_points, &reference_points)?;
    drop(dropped_points);
    drop(reference_points);

    let attachments = vec![
        M44AttachmentInfo {
            id: Uuid::new_v4().to_string(),
            role: "dropped".into(),
            file_name: dropped_name,
            byte_length: dropped_byte_length,
            sha256: dropped_sha256,
            imported_at: imported_at.clone(),
        },
        M44AttachmentInfo {
            id: Uuid::new_v4().to_string(),
            role: "reference".into(),
            file_name: reference_name,
            byte_length: reference_byte_length,
            sha256: reference_sha256,
            imported_at: imported_at.clone(),
        },
    ];
    let transaction = connection
        .transaction()
        .map_err(|error| error.to_string())?;
    transaction
        .execute(
            "DELETE FROM m44_import_sources WHERE test_run_id=?1",
            params![test_run_id],
        )
        .map_err(|error| error.to_string())?;
    for attachment in &attachments {
        transaction.execute(
            "INSERT INTO m44_import_sources (id, project_id, test_run_id, source_role, source_sha256, original_name, byte_length, mime_type, imported_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'text/csv', ?8)",
            params![
                attachment.id,
                project_id,
                test_run_id,
                attachment.role,
                attachment.sha256,
                attachment.file_name,
                attachment.byte_length as i64,
                attachment.imported_at,
            ],
        ).map_err(|error| error.to_string())?;
    }
    transaction
        .execute(
            "DELETE FROM test_run_attachments WHERE test_run_id=?1",
            params![test_run_id],
        )
        .map_err(|error| error.to_string())?;
    transaction.execute(
        "DELETE FROM content_blobs
         WHERE NOT EXISTS (SELECT 1 FROM test_run_attachments WHERE blob_sha256=content_blobs.sha256)
           AND NOT EXISTS (SELECT 1 FROM attachments WHERE blob_sha256=content_blobs.sha256)
           AND NOT EXISTS (SELECT 1 FROM import_records WHERE blob_sha256=content_blobs.sha256)",
        [],
    ).map_err(|error| error.to_string())?;
    transaction.commit().map_err(|error| error.to_string())?;

    Ok(M44PairImportInfo {
        attachments,
        result,
    })
}

#[tauri::command]
fn remove_m44_data_source(
    id: String,
    test_run_id: String,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let database_path = state
        .autosave_path
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .ok_or("尚未初始化資料庫")?;
    let mut connection = open_database(&database_path)?;
    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    let removed_metadata = transaction
        .execute(
            "DELETE FROM m44_import_sources WHERE id=?1 AND test_run_id=?2",
            params![id, test_run_id],
        )
        .map_err(|e| e.to_string())?;
    if removed_metadata > 0 {
        return transaction.commit().map_err(|e| e.to_string());
    }
    let sha256: String = transaction
        .query_row(
            "SELECT blob_sha256 FROM test_run_attachments WHERE id=?1 AND test_run_id=?2",
            params![id, test_run_id],
            |row| row.get(0),
        )
        .map_err(|error| match error {
            rusqlite::Error::QueryReturnedNoRows => "找不到要移除的匯入來源。".to_owned(),
            other => other.to_string(),
        })?;
    transaction
        .execute(
            "DELETE FROM test_run_attachments WHERE id=?1 AND test_run_id=?2",
            params![id, test_run_id],
        )
        .map_err(|e| e.to_string())?;
    transaction.execute(
        "DELETE FROM content_blobs WHERE sha256=?1 AND NOT EXISTS (SELECT 1 FROM test_run_attachments WHERE blob_sha256=?1) AND NOT EXISTS (SELECT 1 FROM attachments WHERE blob_sha256=?1) AND NOT EXISTS (SELECT 1 FROM import_records WHERE blob_sha256=?1)",
        params![sha256],
    ).map_err(|e| e.to_string())?;
    transaction.commit().map_err(|e| e.to_string())
}

fn put_snapshot(connection: &Connection, snapshot: &Value) -> Result<(), String> {
    let id = snapshot
        .get("id")
        .and_then(Value::as_str)
        .ok_or("snapshot 缺少 id")?;
    let now = snapshot
        .get("updatedAt")
        .and_then(Value::as_str)
        .unwrap_or("1970-01-01T00:00:00Z");
    let content = serde_json::to_string(snapshot).map_err(|e| e.to_string())?;
    connection.execute(
        "INSERT INTO app_snapshots (id, schema_version, content_json, updated_at) VALUES (?1, 1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET content_json=excluded.content_json, updated_at=excluded.updated_at",
        params![id, content, now],
    ).map_err(|e| e.to_string())?;
    connection
        .execute(
            "INSERT INTO project_manifest (key, value) VALUES ('active_snapshot_id', ?1)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            params![id],
        )
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn read_snapshot(connection: &Connection) -> Result<Option<Value>, String> {
    let mut statement = connection.prepare(
        "SELECT content_json FROM app_snapshots WHERE id=(SELECT value FROM project_manifest WHERE key='active_snapshot_id')"
    ).map_err(|e| e.to_string())?;
    let result = statement.query_row([], |row| row.get::<_, String>(0));
    match result {
        Ok(json) => {
            let mut snapshot: Value = serde_json::from_str(&json).map_err(|e| e.to_string())?;
            reconcile_m44_attachments(connection, &mut snapshot)?;
            Ok(Some(snapshot))
        }
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[cfg(test)]
mod g15_persistence_tests {
    use super::{open_database, put_snapshot, read_snapshot};
    use serde_json::json;

    #[test]
    fn five_stress_values_survive_reopen_and_replacement_without_pdf_content() {
        let path = std::env::temp_dir().join(format!("g15-persistence-{}.iecproj", uuid::Uuid::new_v4()));
        let source = |values: [&str; 5]| json!({"role":"before","fileName":"test.pdf","byteLength":1000000,
            "sha256":"synthetic", "importedAt":"2026-01-01T00:00:00Z", "ruleVersion":"test", "tensileStrengthMpa":values});
        let mut snapshot = json!({"id":uuid::Uuid::new_v4().to_string(),"updatedAt":"2026-01-01T00:00:00Z",
            "groupsByTestItem":{"family-tubing-compatibility":[{"id":"run-1","g15Before":source(["10","11","12","13","14"])}]}});
        { let db = open_database(&path).unwrap(); put_snapshot(&db, &snapshot).unwrap(); }
        let db = open_database(&path).unwrap();
        let reopened = read_snapshot(&db).unwrap().unwrap();
        assert_eq!(reopened["groupsByTestItem"]["family-tubing-compatibility"][0]["g15Before"]["tensileStrengthMpa"][4], "14");
        assert!(!reopened.to_string().contains("rawData"));
        assert!(!reopened.to_string().contains("base64"));
        snapshot["groupsByTestItem"]["family-tubing-compatibility"][0]["g15Before"] = source(["20","21","22","23","24"]);
        put_snapshot(&db, &snapshot).unwrap();
        let count: i64 = db.query_row("SELECT COUNT(*) FROM app_snapshots", [], |r| r.get(0)).unwrap();
        assert_eq!(count, 1);
        assert_eq!(read_snapshot(&db).unwrap().unwrap()["groupsByTestItem"]["family-tubing-compatibility"][0]["g15Before"]["tensileStrengthMpa"][4], "24");
        drop(db);
        std::fs::remove_file(path).unwrap();
    }
}

fn reconcile_m44_attachments(connection: &Connection, snapshot: &mut Value) -> Result<(), String> {
    let has_sources: bool = connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='m44_import_sources')",
        [], |row| row.get(0),
    ).map_err(|error| error.to_string())?;
    let has_legacy: bool = connection.query_row(
        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='test_run_attachments')",
        [], |row| row.get(0),
    ).map_err(|error| error.to_string())?;
    if !has_sources && !has_legacy { return Ok(()); }
    let Some(groups) = snapshot
        .get_mut("groupsByTestItem")
        .and_then(Value::as_object_mut)
        .and_then(|items| items.get_mut("family-m4-drop"))
        .and_then(Value::as_array_mut)
    else {
        return Ok(());
    };
    let metadata_sql = if has_sources {
        "SELECT id, source_role, original_name, byte_length, source_sha256, imported_at
         FROM m44_import_sources
         WHERE test_run_id=?1 ORDER BY CASE source_role WHEN 'dropped' THEN 0 ELSE 1 END, imported_at, id"
    } else {
        "SELECT NULL, NULL, NULL, NULL, NULL, NULL WHERE 0 AND ?1 IS NOT NULL"
    };
    let mut metadata_statement = connection
        .prepare(metadata_sql)
        .map_err(|e| e.to_string())?;
    let legacy_sql = if has_legacy {
        "SELECT a.id, a.attachment_role, a.original_name, b.byte_length, a.blob_sha256, a.imported_at
         FROM test_run_attachments a JOIN content_blobs b ON b.sha256=a.blob_sha256
         WHERE a.test_run_id=?1 ORDER BY CASE a.attachment_role WHEN 'dropped' THEN 0 ELSE 1 END, a.imported_at, a.id"
    } else {
        "SELECT NULL, NULL, NULL, NULL, NULL, NULL WHERE 0 AND ?1 IS NOT NULL"
    };
    let mut legacy_statement = connection
        .prepare(legacy_sql)
        .map_err(|e| e.to_string())?;
    for group in groups {
        let Some(test_run_id) = group.get("id").and_then(Value::as_str) else {
            continue;
        };
        let mut attachments = metadata_statement
            .query_map(params![test_run_id], |row| {
                Ok(M44AttachmentInfo {
                    id: row.get(0)?,
                    role: row.get(1)?,
                    file_name: row.get(2)?,
                    byte_length: row.get::<_, i64>(3)? as u64,
                    sha256: row.get(4)?,
                    imported_at: row.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        let mut roles = attachments
            .iter()
            .map(|attachment| attachment.role.clone())
            .collect::<std::collections::HashSet<_>>();
        let legacy_attachments = legacy_statement
            .query_map(params![test_run_id], |row| {
                Ok(M44AttachmentInfo {
                    id: row.get(0)?,
                    role: row.get(1)?,
                    file_name: row.get(2)?,
                    byte_length: row.get::<_, i64>(3)? as u64,
                    sha256: row.get(4)?,
                    imported_at: row.get(5)?,
                })
            })
            .map_err(|e| e.to_string())?
            .collect::<Result<Vec<_>, _>>()
            .map_err(|e| e.to_string())?;
        for attachment in legacy_attachments {
            if roles.insert(attachment.role.clone()) {
                attachments.push(attachment);
            }
        }
        if attachments.is_empty() {
            continue;
        }
        if let Some(object) = group.as_object_mut() {
            object.insert(
                "m44Attachments".into(),
                serde_json::to_value(attachments).map_err(|e| e.to_string())?,
            );
        }
    }
    Ok(())
}

#[tauri::command]
fn load_project_snapshot(state: State<'_, AppState>) -> Result<Option<Value>, String> {
    let path = state
        .autosave_path
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .ok_or("尚未初始化資料庫")?;
    read_snapshot(&open_database(&path)?)
}

#[tauri::command]
fn save_project_snapshot(snapshot: Value, state: State<'_, AppState>) -> Result<(), String> {
    let path = state
        .autosave_path
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .ok_or("尚未初始化資料庫")?;
    let mut connection = open_database(&path)?;
    let transaction = connection.transaction().map_err(|e| e.to_string())?;
    put_snapshot(&transaction, &snapshot)?;
    transaction.commit().map_err(|e| e.to_string())
}

fn replace_case_autosave(connection: &mut Connection, previous_project_id: &str, snapshot: &Value) -> Result<(), String> {
    let next_project_id = snapshot.get("id").and_then(Value::as_str).ok_or("snapshot 缺少 id")?;
    if next_project_id == previous_project_id { return Err("重置後案件必須使用新的 id".into()); }
    connection.execute_batch("PRAGMA secure_delete=ON;").map_err(|error| error.to_string())?;
    let transaction = connection.transaction().map_err(|error| error.to_string())?;
    put_snapshot(&transaction, snapshot)?;
    delete_case_autosave_contents(&transaction, previous_project_id)?;
    transaction.commit().map_err(|error| error.to_string())?;
    let _ = connection.execute_batch("PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);");
    Ok(())
}

#[tauri::command]
fn reset_project_snapshot(previous_project_id: String, snapshot: Value, state: State<'_, AppState>) -> Result<(), String> {
    let path = state.autosave_path.lock().map_err(|error| error.to_string())?
        .clone().ok_or("尚未初始化資料庫")?;
    replace_case_autosave(&mut open_database(&path)?, &previous_project_id, &snapshot)
}

#[tauri::command]
fn save_project_as(
    path: String,
    snapshot: Value,
) -> Result<(), String> {
    let target = PathBuf::from(path);
    if target.extension().and_then(|v| v.to_str()) != Some("iecproj") {
        return Err("副檔名必須是 .iecproj".into());
    }
    let parent = target.parent().ok_or("無效的專案路徑")?;
    if target.exists() {
        let existing = fs::read(&target).map_err(|error| error.to_string())?;
        if serde_json::from_slice::<Value>(&existing).ok()
            .and_then(|value| value.get("format").and_then(Value::as_str).map(str::to_owned))
            .as_deref() == Some("IEC62368-SEALED-1") {
            return Err("不能用一般匯出覆蓋加密結案檔，請選擇其它檔名。".into());
        }
    }
    let temp = parent.join(format!(
        ".{}.tmp-{}",
        target
            .file_name()
            .and_then(|v| v.to_str())
            .unwrap_or("project.iecproj"),
        Uuid::new_v4()
    ));
    {
        let connection = open_database(&temp)?;
        put_snapshot(&connection, &snapshot)?;
        let integrity: String = connection
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .map_err(|e| e.to_string())?;
        if integrity != "ok" {
            return Err(format!("完整性檢查失敗：{integrity}"));
        }
        connection
            .execute_batch("PRAGMA wal_checkpoint(TRUNCATE);")
            .map_err(|e| e.to_string())?;
    }
    if target.exists() {
        let backup = target.with_extension("iecproj.bak");
        if backup.exists() {
            fs::remove_file(&backup).map_err(|e| e.to_string())?;
        }
        fs::rename(&target, &backup).map_err(|e| e.to_string())?;
        if let Err(error) = fs::rename(&temp, &target) {
            let _ = fs::rename(&backup, &target);
            return Err(error.to_string());
        }
        let _ = fs::remove_file(backup);
    } else {
        fs::rename(&temp, &target).map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn open_project(path: String) -> Result<Value, String> {
    let connection = Connection::open_with_flags(Path::new(&path), OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|error| error.to_string())?;
    let integrity: String = connection
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;
    if integrity != "ok" {
        return Err(format!("專案檔損壞：{integrity}"));
    }
    read_snapshot(&connection)?.ok_or("專案檔沒有可讀取的快照".into())
}

#[tauri::command]
fn read_sealed_project_file(path: String) -> Result<String, String> {
    let target = Path::new(&path);
    if target.extension().and_then(|value| value.to_str()) != Some("iecproj") {
        return Err("副檔名必須是 .iecproj".into());
    }
    fs::read_to_string(target).map_err(|error| error.to_string())
}

#[tauri::command]
fn write_sealed_project_file(path: String, content: String) -> Result<(), String> {
    let target = PathBuf::from(path);
    if target.extension().and_then(|value| value.to_str()) != Some("iecproj") {
        return Err("副檔名必須是 .iecproj".into());
    }
    let parsed: Value = serde_json::from_str(&content).map_err(|_| "加密案件檔格式無效")?;
    if parsed.get("format").and_then(Value::as_str) != Some("IEC62368-SEALED-1") {
        return Err("加密案件檔格式無效".into());
    }
    let project_id = parsed.get("projectId").and_then(Value::as_str).ok_or("加密案件缺少識別")?;
    let parent = target.parent().ok_or("無效的專案路徑")?;
    if target.exists() {
        let existing = fs::read(&target).map_err(|error| error.to_string())?;
        let existing_id = if existing.starts_with(b"SQLite format 3") {
            let connection = Connection::open_with_flags(&target, OpenFlags::SQLITE_OPEN_READ_ONLY)
                .map_err(|error| error.to_string())?;
            read_snapshot(&connection)?.and_then(|snapshot| snapshot.get("id").and_then(Value::as_str).map(str::to_owned))
        } else {
            serde_json::from_slice::<Value>(&existing).ok()
                .filter(|value| value.get("format").and_then(Value::as_str) == Some("IEC62368-SEALED-1"))
                .and_then(|value| value.get("projectId").and_then(Value::as_str).map(str::to_owned))
        };
        if existing_id.as_deref() != Some(project_id) {
            return Err("選取的檔案屬於其它案件，未覆蓋。".into());
        }
    }
    let temp = parent.join(format!(".sealed-{}.tmp", Uuid::new_v4()));
    {
        let mut file = File::create(&temp).map_err(|error| error.to_string())?;
        file.write_all(content.as_bytes()).map_err(|error| error.to_string())?;
        file.sync_all().map_err(|error| error.to_string())?;
    }
    let backup = parent.join(format!(".sealed-{}.bak", Uuid::new_v4()));
    if target.exists() {
        fs::rename(&target, &backup).map_err(|error| error.to_string())?;
        if let Err(error) = fs::rename(&temp, &target) {
            let _ = fs::rename(&backup, &target);
            return Err(error.to_string());
        }
        let _ = fs::remove_file(backup);
    } else {
        fs::rename(&temp, &target).map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn clear_case_autosave(project_id: String, state: State<'_, AppState>) -> Result<(), String> {
    let path = state.autosave_path.lock().map_err(|error| error.to_string())?
        .clone().ok_or("尚未初始化資料庫")?;
    let mut connection = open_database(&path)?;
    connection.execute_batch("PRAGMA secure_delete=ON;").map_err(|error| error.to_string())?;
    let transaction = connection.transaction().map_err(|error| error.to_string())?;
    delete_case_autosave_contents(&transaction, &project_id)?;
    transaction.commit().map_err(|error| error.to_string())?;
    connection.execute_batch("PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);")
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn delete_case_autosave_contents(connection: &Connection, project_id: &str) -> Result<(), String> {
    connection.execute("DELETE FROM app_snapshots WHERE id=?1", params![project_id])
        .map_err(|error| error.to_string())?;
    connection.execute(
        "DELETE FROM project_manifest WHERE key='active_snapshot_id' AND value=?1",
        params![project_id],
    ).map_err(|error| error.to_string())?;
    for table in ["m44_import_sources", "test_run_attachments", "attachments", "import_records"] {
        connection.execute(&format!("DELETE FROM {table} WHERE project_id=?1"), params![project_id])
            .map_err(|error| error.to_string())?;
    }
    connection.execute(
        "DELETE FROM content_blobs WHERE NOT EXISTS (SELECT 1 FROM test_run_attachments WHERE blob_sha256=content_blobs.sha256)
         AND NOT EXISTS (SELECT 1 FROM attachments WHERE blob_sha256=content_blobs.sha256)
         AND NOT EXISTS (SELECT 1 FROM import_records WHERE blob_sha256=content_blobs.sha256)",
        [],
    ).map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(test)]
mod reset_persistence_tests {
    use super::{open_database, put_snapshot, read_snapshot, replace_case_autosave};
    use rusqlite::params;
    use serde_json::json;

    #[test]
    fn reset_replaces_the_active_case_and_removes_the_old_snapshot() {
        let path = std::env::temp_dir().join(format!("reset-case-{}.iecproj", uuid::Uuid::new_v4()));
        let old = json!({"id":"old-case","updatedAt":"2026-01-01T00:00:00Z","groupsByTestItem":{"test":[{"rows":[{"value":"saved"}]}]}});
        let next = json!({"id":"new-case","updatedAt":"2026-01-02T00:00:00Z","groupsByTestItem":{},"selectedEditions":[]});
        let mut connection = open_database(&path).unwrap();
        put_snapshot(&connection, &old).unwrap();
        assert!(replace_case_autosave(&mut connection, "old-case", &old).is_err());
        assert_eq!(read_snapshot(&connection).unwrap().unwrap()["id"], "old-case");
        replace_case_autosave(&mut connection, "old-case", &next).unwrap();
        assert_eq!(read_snapshot(&connection).unwrap().unwrap(), next);
        let old_count: i64 = connection.query_row("SELECT COUNT(*) FROM app_snapshots WHERE id=?1", params!["old-case"], |row| row.get(0)).unwrap();
        assert_eq!(old_count, 0);
        drop(connection);
        std::fs::remove_file(path).unwrap();
    }
}

#[tauri::command]
fn delete_plain_project_source(path: String, project_id: String) -> Result<(), String> {
    let target = Path::new(&path);
    if target.extension().and_then(|value| value.to_str()) != Some("iecproj") {
        return Err("原案件副檔名無效".into());
    }
    if !target.is_file() {
        return Err("原案件檔不存在".into());
    }
    let connection = Connection::open_with_flags(target, OpenFlags::SQLITE_OPEN_READ_ONLY)
        .map_err(|error| error.to_string())?;
    let snapshot = read_snapshot(&connection)?.ok_or("原案件沒有可讀取資料")?;
    if snapshot.get("id").and_then(Value::as_str) != Some(project_id.as_str()) {
        return Err("原案件識別不符，未刪除檔案".into());
    }
    drop(connection);
    fs::remove_file(target).map_err(|error| error.to_string())?;
    for suffix in ["-wal", "-shm"] {
        let sidecar = PathBuf::from(format!("{}{}", target.display(), suffix));
        if sidecar.exists() {
            fs::remove_file(sidecar).map_err(|error| error.to_string())?;
        }
    }
    Ok(())
}

#[tauri::command]
fn write_result_word_file(path: String, bytes: Vec<u8>) -> Result<(), String> {
    let target = PathBuf::from(path);
    if target.extension().and_then(|value| value.to_str()) != Some("docx") {
        return Err("副檔名必須是 .docx".into());
    }
    let parent = target.parent().ok_or("無效的 Word 儲存路徑")?;
    let temp = parent.join(format!(".result-word-{}.tmp", Uuid::new_v4()));
    fs::write(&temp, bytes).map_err(|error| error.to_string())?;
    let valid = (|| -> Result<(), String> {
        let file = File::open(&temp).map_err(|error| error.to_string())?;
        let mut archive = ZipArchive::new(file).map_err(|error| error.to_string())?;
        archive.by_name("word/document.xml").map_err(|error| error.to_string())?;
        Ok(())
    })();
    if let Err(error) = valid {
        let _ = fs::remove_file(&temp);
        return Err(format!("Word 文件驗證失敗：{error}"));
    }
    if target.exists() {
        let backup = parent.join(format!(".result-word-{}.bak", Uuid::new_v4()));
        fs::rename(&target, &backup).map_err(|error| error.to_string())?;
        if let Err(error) = fs::rename(&temp, &target) {
            let _ = fs::rename(&backup, &target);
            return Err(error.to_string());
        }
        let _ = fs::remove_file(backup);
    } else {
        fs::rename(&temp, &target).map_err(|error| error.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState {
            autosave_path: Mutex::new(None),
        })
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            fs::create_dir_all(&data_dir)?;
            let path = data_dir.join("autosave.iecproj");
            open_database(&path).map_err(std::io::Error::other)?;
            *app.state::<AppState>()
                .autosave_path
                .lock()
                .map_err(|e| std::io::Error::other(e.to_string()))? = Some(path);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_project_snapshot,
            save_project_snapshot,
            reset_project_snapshot,
            save_project_as,
            open_project,
            read_sealed_project_file,
            write_sealed_project_file,
            clear_case_autosave,
            delete_plain_project_source,
            write_result_word_file,
            inspect_word_document,
            write_word_document,
            import_m44_data_attachment,
            import_m44_data_pair,
            remove_m44_data_source,
            y43::import_y43_pdf,
            g15::import_g15_pdf
        ])
        .run(tauri::generate_context!())
        .expect("failed to run IEC 62368-1 application");
}
