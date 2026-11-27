use chrono::Utc;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{fs::File, io::Read, path::Path, process::Command};
use windows::{
    core::HSTRING,
    Data::Pdf::{PdfDocument, PdfPageRenderOptions},
    Globalization::Language,
    Graphics::Imaging::BitmapDecoder,
    Media::Ocr::OcrEngine,
    Storage::{Streams::InMemoryRandomAccessStream, StorageFile},
};

const RULE_VERSION: &str = "g15-five-stress-ocr-v1";
const MAX_PDF_BYTES: u64 = 20 * 1024 * 1024;
const ROW_Y: [f32; 5] = [0.234, 0.251, 0.268, 0.285, 0.302];

#[derive(Clone, Debug)]
struct Word {
    x: f32,
    y: f32,
    text: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct G15PdfExtraction {
    role: String,
    file_name: String,
    byte_length: u64,
    sha256: String,
    imported_at: String,
    rule_version: String,
    tensile_strength_mpa: [String; 5],
}

fn near(word: &Word, x: f32, y: f32, dx: f32, dy: f32) -> bool {
    (word.x - x).abs() <= dx && (word.y - y).abs() <= dy
}

fn find_cell(words: &[Word], x: f32, y: f32, label: &str) -> Result<String, String> {
    let matches = words
        .iter()
        .filter(|word| near(word, x, y, 0.026, 0.007))
        .collect::<Vec<_>>();
    if matches.len() != 1 {
        return Err(format!("無法可靠辨識 {label}；請確認 PDF 採固定版型且影像清晰。"));
    }
    Ok(matches[0].text.clone())
}

fn valid_decimal(raw: &str) -> bool {
    let mut parts = raw.split('.');
    let integer = parts.next().unwrap_or_default();
    let fraction = parts.next();
    !integer.is_empty()
        && integer.bytes().all(|byte| byte.is_ascii_digit())
        && fraction.is_some_and(|digits| !digits.is_empty() && digits.bytes().all(|byte| byte.is_ascii_digit()))
        && parts.next().is_none()
        && raw.parse::<f64>().is_ok_and(|value| value.is_finite() && value > 0.0)
}

fn extract_measurements(words: &[Word], role: &str) -> Result<[String; 5], String> {
    let has_word = |text: &str, x: f32, y: f32| {
        words.iter().any(|word| word.text.eq_ignore_ascii_case(text) && near(word, x, y, 0.035, 0.014))
    };
    if !has_word("Maximum", 0.241, 0.183)
        || !has_word("Load", 0.241, 0.200)
        || !has_word("mm", 0.370, 0.218)
        || !has_word("MPa", 0.886, 0.217)
    {
        return Err("PDF 表格標題或欄位位置與已確認版型不同。".into());
    }
    let phase = if role == "before" { "Before" } else { "After" };
    if !words.iter().any(|word| word.text.eq_ignore_ascii_case(phase) && (word.x - 0.27).abs() < 0.08 && (word.y - 0.706).abs() < 0.025)
        || !words.iter().any(|word| word.text.eq_ignore_ascii_case("aged") && (word.x - 0.30).abs() < 0.06 && (word.y - 0.706).abs() < 0.025)
    {
        return Err(format!("PDF 頁尾未辨識到 {phase} aged；請確認匯入框與檔案相符。"));
    }
    let mut stress = Vec::with_capacity(5);
    for (index, y) in ROW_Y.into_iter().enumerate() {
        let row = (index + 1).to_string();
        let number_words = words.iter().filter(|word| near(word, 0.111, y, 0.026, 0.007)).collect::<Vec<_>>();
        // Windows OCR occasionally omits the printed 4 in this fixed report.
        // The fifth stress cell and the adjacent numbered rows must still pass.
        if !(index == 3 && number_words.is_empty()) && (number_words.len() != 1 || number_words[0].text != row) {
            return Err(format!("PDF 缺少編號 {row} 的量測列。"));
        }
        let tensile = find_cell(words, 0.886, y, &format!("第 {row} 筆應力"))?;
        if !valid_decimal(&tensile) {
            return Err(format!("第 {row} 筆量測值不是有效的正數。"));
        }
        stress.push(tensile);
    }
    Ok(stress.try_into().expect("five rows"))
}

async fn read_words(path: &Path) -> Result<Vec<Word>, String> {
    let path_string = path.to_str().ok_or("PDF 路徑含無法辨識的字元。")?;
    let file = StorageFile::GetFileFromPathAsync(&HSTRING::from(path_string))
        .map_err(|error| error.to_string())?
        .await.map_err(|error| error.to_string())?;
    let pdf = PdfDocument::LoadFromFileAsync(&file)
        .map_err(|error| error.to_string())?
        .await.map_err(|error| format!("無法開啟 PDF：{error}"))?;
    if pdf.PageCount().map_err(|error| error.to_string())? != 1 {
        return Err("G.15 PDF 必須是單頁固定版型。".into());
    }
    let page = pdf.GetPage(0).map_err(|error| error.to_string())?;
    let options = PdfPageRenderOptions::new().map_err(|error| error.to_string())?;
    options.SetDestinationWidth(1400).map_err(|error| error.to_string())?;
    let stream = InMemoryRandomAccessStream::new().map_err(|error| error.to_string())?;
    page.RenderWithOptionsToStreamAsync(&stream, &options)
        .map_err(|error| error.to_string())?
        .await.map_err(|error| format!("PDF 頁面轉圖失敗：{error}"))?;
    stream.Seek(0).map_err(|error| error.to_string())?;
    let decoder = BitmapDecoder::CreateAsync(&stream)
        .map_err(|error| error.to_string())?
        .await.map_err(|error| error.to_string())?;
    let bitmap = decoder.GetSoftwareBitmapAsync()
        .map_err(|error| error.to_string())?
        .await.map_err(|error| error.to_string())?;
    let width = bitmap.PixelWidth().map_err(|error| error.to_string())? as f32;
    let height = bitmap.PixelHeight().map_err(|error| error.to_string())? as f32;
    if (width / height - 612.0 / 792.0).abs() > 0.01 {
        return Err("PDF 頁面尺寸與固定版型不同。".into());
    }
    let language = Language::CreateLanguage(&HSTRING::from("en-US")).map_err(|error| error.to_string())?;
    let ocr = OcrEngine::TryCreateFromLanguage(&language)
        .map_err(|error| error.to_string())?;
    let result = ocr.RecognizeAsync(&bitmap)
        .map_err(|error| error.to_string())?
        .await.map_err(|error| format!("Windows OCR 辨識失敗：{error}"))?;
    let mut words = Vec::new();
    for line in result.Lines().map_err(|error| error.to_string())? {
        for word in line.Words().map_err(|error| error.to_string())? {
            let rect = word.BoundingRect().map_err(|error| error.to_string())?;
            words.push(Word {
                x: (rect.X + rect.Width / 2.0) / width,
                y: (rect.Y + rect.Height / 2.0) / height,
                text: word.Text().map_err(|error| error.to_string())?.to_string(),
            });
        }
    }
    page.Close().map_err(|error| error.to_string())?;
    Ok(words)
}

#[tauri::command]
pub async fn import_g15_pdf(path: String, role: String) -> Result<G15PdfExtraction, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if role != "before" && role != "after" { return Err("未知的 PDF 匯入角色。".into()); }
        let output = Command::new(std::env::current_exe().map_err(|error| error.to_string())?)
            .args(["--g15-pdf-worker", &role, &path])
            .output().map_err(|error| format!("無法啟動 PDF 處理程序：{error}"))?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).trim().to_owned()
                .chars().take(500).collect::<String>());
        }
        serde_json::from_slice::<G15PdfExtraction>(&output.stdout)
            .map_err(|error| format!("PDF 處理結果無法讀取：{error}"))
    })
        .await.map_err(|error| error.to_string())?
}

pub fn import_g15_pdf_worker(path: String, role: String) -> Result<G15PdfExtraction, String> {
    if role != "before" && role != "after" {
        return Err("未知的 PDF 匯入角色。".into());
    }
    let source = Path::new(&path);
    if !source.is_file() || !source.extension().is_some_and(|value| value.eq_ignore_ascii_case("pdf")) {
        return Err("請選擇 PDF 檔案。".into());
    }
    let file_name = source.file_name().and_then(|value| value.to_str()).ok_or("檔名無法辨識。")?.to_owned();
    let byte_length = source.metadata().map_err(|error| error.to_string())?.len();
    if byte_length == 0 || byte_length > MAX_PDF_BYTES {
        return Err("PDF 檔案大小必須介於 1 byte 與 20 MB 之間。".into());
    }
    let mut file = File::open(source).map_err(|error| format!("無法讀取 PDF：{error}"))?;
    let mut signature = [0_u8; 5];
    file.read_exact(&mut signature).map_err(|error| error.to_string())?;
    if &signature != b"%PDF-" {
        return Err("檔案內容不是 PDF。".into());
    }
    let mut hasher = Sha256::new();
    hasher.update(signature);
    let mut buffer = [0_u8; 64 * 1024];
    loop {
        let read = file.read(&mut buffer).map_err(|error| error.to_string())?;
        if read == 0 { break; }
        hasher.update(&buffer[..read]);
    }
    drop(file);
    let words = tauri::async_runtime::block_on(read_words(source))?;
    let tensile_strength_mpa = extract_measurements(&words, &role)?;
    Ok(G15PdfExtraction {
        role,
        file_name,
        byte_length,
        sha256: format!("{:x}", hasher.finalize()),
        imported_at: Utc::now().to_rfc3339(),
        rule_version: RULE_VERSION.into(),
        tensile_strength_mpa,
    })
}

#[cfg(test)]
mod tests {
    use super::{extract_measurements, valid_decimal, Word};

    fn word(x: f32, y: f32, text: &str) -> Word { Word { x, y, text: text.into() } }

    #[test]
    fn parses_five_data_rows_from_the_fixed_report() {
        let mut words = vec![word(0.241, 0.183, "Maximum"), word(0.241, 0.200, "Load"),
            word(0.370, 0.218, "mm"), word(0.886, 0.217, "MPa"),
            word(0.252, 0.706, "Before"), word(0.301, 0.706, "aged")];
        for (index, y) in [0.234, 0.251, 0.268, 0.285, 0.302].into_iter().enumerate() {
            words.extend([word(0.111, y, &(index + 1).to_string()), word(0.370, y, "300.000"), word(0.886, y, "10.000")]);
        }
        words.extend([word(0.886, 0.319, "999.999")]);
        let stress = extract_measurements(&words, "before").unwrap();
        assert_eq!(stress, ["10.000", "10.000", "10.000", "10.000", "10.000"]);
        assert!(extract_measurements(&words, "after").is_err());
    }

    #[test]
    fn rejects_ambiguous_and_invalid_cells() {
        assert!(!valid_decimal("6.4O0"));
        assert!(!valid_decimal("-2.000"));
        assert!(!valid_decimal("0"));
    }

    #[test]
    fn only_allows_the_observed_missing_four_label_when_all_stress_rows_exist() {
        let mut words = vec![word(0.241, 0.183, "Maximum"), word(0.241, 0.200, "Load"),
            word(0.370, 0.218, "mm"), word(0.886, 0.217, "MPa"),
            word(0.252, 0.706, "After"), word(0.301, 0.706, "aged")];
        for (index, y) in [0.234, 0.251, 0.268, 0.285, 0.302].into_iter().enumerate() {
            if index != 3 { words.push(word(0.111, y, &(index + 1).to_string())); }
            words.push(word(0.886, y, "7.000"));
        }
        assert!(extract_measurements(&words, "after").is_ok());
        words.retain(|item| !(item.text == "7.000" && (item.y - 0.285).abs() < 0.001));
        assert!(extract_measurements(&words, "after").is_err());
    }

}
