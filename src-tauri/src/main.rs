// Timberwright desktop shell. The whole application is the web front end in ../dist; this shell only opens a
// window on it. No commands, no network access, no plugins.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("error while running Timberwright");
}
