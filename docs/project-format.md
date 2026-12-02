# `.iecproj` 專案檔格式

## MVP：SQLite 單檔容器

`.iecproj` 本身是 SQLite 3 資料庫。新匯入流程只保存必要數值、計算結果與來源追溯資訊（例如 SHA-256、原始檔名與匯入時間）；不得保存完整 Excel、CSV、PDF 或 RAW DATA。早期資料表仍包含 BLOB 結構以保留既有專案的有效資料，但新增溫升匯入不寫入該表。

新匯入的專案容量應隨白名單內的點位與 condition 數量變化，不得隨來源 PDF 大小或其完整 RAW DATA 筆數等比例增加。舊專案若已有原始檔 BLOB，必須先驗證必要資料已獨立保留，才能另行規劃無損清理。

## 安全寫入

1. 只在同一磁碟、同一目錄建立 `<name>.iecproj.tmp-<uuid>`。
2. 將目前資料庫以 SQLite backup API 複製至暫存檔。
3. 對暫存檔執行 `PRAGMA integrity_check`，寫入 manifest/checksum，flush + fsync。
4. Windows 使用可替換檔案的原子 rename；原檔先保留為短期 `.bak`，成功後再清理。
5. 啟動時若發現暫存檔，依 checksum 提供復原，不直接覆蓋原檔。

原始輸入、正規化資料與計算結果不可互相覆寫；結果須保存完整精度、規則版本、輸入快照與產生時間，顯示層才套用四捨五入。
