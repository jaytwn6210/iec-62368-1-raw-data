fn main() {
    let mut args = std::env::args();
    let _ = args.next();
    if args.next().as_deref() == Some("--y43-pdf-worker") {
        let role = args.next().unwrap_or_default();
        let path = args.next().unwrap_or_default();
        match iec_62368_raw_data_lib::y43::import_y43_pdf_worker(path, role) {
            Ok(value) => println!("{}", serde_json::to_string(&value).expect("serialize Y.4.3 extraction")),
            Err(error) => { eprintln!("{error}"); std::process::exit(1); }
        }
        return;
    }
    if std::env::args().nth(1).as_deref() == Some("--g15-pdf-worker") {
        let role = std::env::args().nth(2).unwrap_or_default();
        let path = std::env::args().nth(3).unwrap_or_default();
        match iec_62368_raw_data_lib::g15::import_g15_pdf_worker(path, role) {
            Ok(value) => println!("{}", serde_json::to_string(&value).expect("serialize G.15 extraction")),
            Err(error) => { eprintln!("{error}"); std::process::exit(1); }
        }
        return;
    }
    iec_62368_raw_data_lib::run();
}
