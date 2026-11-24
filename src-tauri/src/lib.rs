use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions},
    io::{Read, Write},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, UNIX_EPOCH},
};
use tauri::{Manager, State};
use uuid::Uuid;
use zip::{write::SimpleFileOptions, ZipArchive, ZipWriter};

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

#[cfg(test)]
mod m44_attachment_tests {
    use super::m44_data_mime_type;
    use rusqlite::Connection;
    use std::path::Path;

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

fn reconcile_m44_attachments(connection: &Connection, snapshot: &mut Value) -> Result<(), String> {
    let Some(groups) = snapshot
        .get_mut("groupsByTestItem")
        .and_then(Value::as_object_mut)
        .and_then(|items| items.get_mut("family-m4-drop"))
        .and_then(Value::as_array_mut)
    else {
        return Ok(());
    };
    let mut metadata_statement = connection
        .prepare(
            "SELECT id, source_role, original_name, byte_length, source_sha256, imported_at
             FROM m44_import_sources
             WHERE test_run_id=?1 ORDER BY CASE source_role WHEN 'dropped' THEN 0 ELSE 1 END, imported_at, id",
        )
        .map_err(|e| e.to_string())?;
    let mut legacy_statement = connection
        .prepare(
            "SELECT a.id, a.attachment_role, a.original_name, b.byte_length, a.blob_sha256, a.imported_at
             FROM test_run_attachments a JOIN content_blobs b ON b.sha256=a.blob_sha256
             WHERE a.test_run_id=?1 ORDER BY CASE a.attachment_role WHEN 'dropped' THEN 0 ELSE 1 END, a.imported_at, a.id",
        )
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
fn save_project_snapshot(snapshot: Value, state: State<'_, AppState>) -> Result<(), String> {
    let path = state
        .autosave_path
        .lock()
        .map_err(|e| e.to_string())?
        .clone()
        .ok_or("尚未初始化資料庫")?;
    let connection = open_database(&path)?;
    put_snapshot(&connection, &snapshot)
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
fn save_project_as(
    path: String,
    snapshot: Value,
    state: State<'_, AppState>,
) -> Result<(), String> {
    let target = PathBuf::from(path);
    if target.extension().and_then(|v| v.to_str()) != Some("iecproj") {
        return Err("副檔名必須是 .iecproj".into());
    }
    let parent = target.parent().ok_or("無效的專案路徑")?;
    let temp = parent.join(format!(
        ".{}.tmp-{}",
        target
            .file_name()
            .and_then(|v| v.to_str())
            .unwrap_or("project.iecproj"),
        Uuid::new_v4()
    ));
    {
        let source_path = state
            .autosave_path
            .lock()
            .map_err(|e| e.to_string())?
            .clone()
            .ok_or("尚未初始化資料庫")?;
        let source = open_database(&source_path)?;
        let mut destination = Connection::open(&temp).map_err(|e| e.to_string())?;
        let backup =
            rusqlite::backup::Backup::new(&source, &mut destination).map_err(|e| e.to_string())?;
        backup
            .run_to_completion(5, Duration::from_millis(50), None)
            .map_err(|e| e.to_string())?;
        drop(backup);
        drop(destination);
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
    let connection = open_database(Path::new(&path))?;
    let integrity: String = connection
        .query_row("PRAGMA integrity_check", [], |row| row.get(0))
        .map_err(|e| e.to_string())?;
    if integrity != "ok" {
        return Err(format!("專案檔損壞：{integrity}"));
    }
    read_snapshot(&connection)?.ok_or("專案檔沒有可讀取的快照".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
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
            save_project_snapshot,
            load_project_snapshot,
            save_project_as,
            open_project,
            inspect_word_document,
            write_word_document,
            import_m44_data_attachment,
            remove_m44_data_source
        ])
        .run(tauri::generate_context!())
        .expect("failed to run IEC 62368-1 application");
}
