# `.iecproj` 專案檔格式

## MVP：SQLite 單檔容器

`.iecproj` 本身是 SQLite 3 資料庫。結構化資料存於一般資料表；原始 Excel/CSV/儀器檔與附件存於 content-addressed BLOB，搭配 SHA-256、MIME type、原始檔名、來源與匯入時間。優點是交易一致性、備份簡單、離線可攜且真正只有一個檔案。

大型檔案造成的 database growth 是已知限制。資料量基準若顯示不合適，v2 可改為 ZIP64 容器（`project.sqlite` + `blobs/<sha256>`），對外仍為單一 `.iecproj`；manifest 版本可辨識兩種格式。

## 安全寫入

1. 只在同一磁碟、同一目錄建立 `<name>.iecproj.tmp-<uuid>`。
2. 將目前資料庫以 SQLite backup API 複製至暫存檔。
3. 對暫存檔執行 `PRAGMA integrity_check`，寫入 manifest/checksum，flush + fsync。
4. Windows 使用可替換檔案的原子 rename；原檔先保留為短期 `.bak`，成功後再清理。
5. 啟動時若發現暫存檔，依 checksum 提供復原，不直接覆蓋原檔。

原始輸入、正規化資料與計算結果不可互相覆寫；結果須保存完整精度、規則版本、輸入快照與產生時間，顯示層才套用四捨五入。
