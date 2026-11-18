use rusqlite::{params, Connection};
use serde_json::Value;
use std::{fs, path::{Path, PathBuf}, sync::Mutex};
use tauri::{Manager, State};
use uuid::Uuid;

struct AppState {
    autosave_path: Mutex<Option<PathBuf>>,
}

fn open_database(path: &Path) -> Result<Connection, String> {
    let connection = Connection::open(path).map_err(|e| e.to_string())?;
    connection.execute_batch("PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;").map_err(|e| e.to_string())?;
    connection.execute_batch(include_str!("../migrations/0001_initial.sql")).map_err(|e| e.to_string())?;
    Ok(connection)
}

fn put_snapshot(connection: &Connection, snapshot: &Value) -> Result<(), String> {
    let id = snapshot.get("id").and_then(Value::as_str).ok_or("snapshot 缺少 id")?;
    let now = snapshot.get("updatedAt").and_then(Value::as_str).unwrap_or("1970-01-01T00:00:00Z");
    let content = serde_json::to_string(snapshot).map_err(|e| e.to_string())?;
    connection.execute(
        "INSERT INTO app_snapshots (id, schema_version, content_json, updated_at) VALUES (?1, 1, ?2, ?3)
         ON CONFLICT(id) DO UPDATE SET content_json=excluded.content_json, updated_at=excluded.updated_at",
        params![id, content, now],
    ).map_err(|e| e.to_string())?;
    connection.execute(
        "INSERT INTO project_manifest (key, value) VALUES ('active_snapshot_id', ?1)
         ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        params![id],
    ).map_err(|e| e.to_string())?;
    Ok(())
}

fn read_snapshot(connection: &Connection) -> Result<Option<Value>, String> {
    let mut statement = connection.prepare(
        "SELECT content_json FROM app_snapshots WHERE id=(SELECT value FROM project_manifest WHERE key='active_snapshot_id')"
    ).map_err(|e| e.to_string())?;
    let result = statement.query_row([], |row| row.get::<_, String>(0));
    match result {
        Ok(json) => serde_json::from_str(&json).map(Some).map_err(|e| e.to_string()),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
fn save_project_snapshot(snapshot: Value, state: State<'_, AppState>) -> Result<(), String> {
    let path = state.autosave_path.lock().map_err(|e| e.to_string())?.clone().ok_or("尚未初始化資料庫")?;
    let connection = open_database(&path)?;
    put_snapshot(&connection, &snapshot)
}

#[tauri::command]
fn load_project_snapshot(state: State<'_, AppState>) -> Result<Option<Value>, String> {
    let path = state.autosave_path.lock().map_err(|e| e.to_string())?.clone().ok_or("尚未初始化資料庫")?;
    read_snapshot(&open_database(&path)?)
}

#[tauri::command]
fn save_project_as(path: String, snapshot: Value) -> Result<(), String> {
    let target = PathBuf::from(path);
    if target.extension().and_then(|v| v.to_str()) != Some("iecproj") { return Err("副檔名必須是 .iecproj".into()); }
    let parent = target.parent().ok_or("無效的專案路徑")?;
    let temp = parent.join(format!(".{}.tmp-{}", target.file_name().and_then(|v| v.to_str()).unwrap_or("project.iecproj"), Uuid::new_v4()));
    {
        let connection = open_database(&temp)?;
        put_snapshot(&connection, &snapshot)?;
        let integrity: String = connection.query_row("PRAGMA integrity_check", [], |row| row.get(0)).map_err(|e| e.to_string())?;
        if integrity != "ok" { return Err(format!("完整性檢查失敗：{integrity}")); }
        connection.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);").map_err(|e| e.to_string())?;
    }
    if target.exists() {
        let backup = target.with_extension("iecproj.bak");
        if backup.exists() { fs::remove_file(&backup).map_err(|e| e.to_string())?; }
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
    let integrity: String = connection.query_row("PRAGMA integrity_check", [], |row| row.get(0)).map_err(|e| e.to_string())?;
    if integrity != "ok" { return Err(format!("專案檔損壞：{integrity}")); }
    read_snapshot(&connection)?.ok_or("專案檔沒有可讀取的快照".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState { autosave_path: Mutex::new(None) })
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            fs::create_dir_all(&data_dir)?;
            let path = data_dir.join("autosave.iecproj");
            open_database(&path).map_err(std::io::Error::other)?;
            *app.state::<AppState>().autosave_path.lock().map_err(|e| std::io::Error::other(e.to_string()))? = Some(path);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![save_project_snapshot, load_project_snapshot, save_project_as, open_project])
        .run(tauri::generate_context!())
        .expect("failed to run IEC 62368-1 application");
}
