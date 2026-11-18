use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs::{self, File, OpenOptions},
    path::{Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};
use tauri::{Manager, State};
use uuid::Uuid;
use zip::ZipArchive;

struct AppState {
    autosave_path: Mutex<Option<PathBuf>>,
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
    target: Value,
    value: String,
    format: Option<String>,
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
    inspect_docx(Path::new(&request.document_path))?;
    if request.operations.is_empty() {
        return Err(WordExportError::new(
            "mapping_not_configured",
            "欄位映射沒有產生任何寫入內容，Word 文件未被修改。",
        ));
    }

    // 本階段先固定安全邊界：實際 OOXML 定位器會隨第一個測項 mapping 一併實作及驗證。
    // 在定位器尚未通過測試前，後端不得以文字搜尋或重建整份 DOCX 的方式冒險寫檔。
    let operation = &request.operations[0];
    let _reserved_mapping_contract = (
        &request.family_id,
        &request.mapping_version,
        &operation.field_key,
        &operation.target,
        &operation.value,
        &operation.format,
    );
    Err(WordExportError::new(
        "mapping_not_configured",
        "此測試項目的 DOCX 定位器尚未實作，Word 文件未被修改。",
    ))
}

fn open_database(path: &Path) -> Result<Connection, String> {
    let connection = Connection::open(path).map_err(|e| e.to_string())?;
    connection
        .execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;")
        .map_err(|e| e.to_string())?;
    connection
        .execute_batch(include_str!("../migrations/0001_initial.sql"))
        .map_err(|e| e.to_string())?;
    Ok(connection)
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
        Ok(json) => serde_json::from_str(&json)
            .map(Some)
            .map_err(|e| e.to_string()),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(error) => Err(error.to_string()),
    }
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
fn save_project_as(path: String, snapshot: Value) -> Result<(), String> {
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
            write_word_document
        ])
        .run(tauri::generate_context!())
        .expect("failed to run IEC 62368-1 application");
}
