pub mod sidecar;

use sidecar::{SidecarManager, SidecarStatus};
use tauri::{Manager, RunEvent, State};

#[tauri::command]
fn server_status(state: State<'_, SidecarManager>) -> SidecarStatus {
    state.status()
}

#[tauri::command]
fn server_logs(state: State<'_, SidecarManager>) -> Vec<String> {
    state.logs()
}

#[tauri::command]
fn start_server(
    state: State<'_, SidecarManager>,
    binary: Option<String>,
    port: Option<u16>,
) -> Result<SidecarStatus, String> {
    let bin = binary.unwrap_or_else(|| "magnetar-server".to_string());
    state.start(&bin, port.unwrap_or(11434))
}

#[tauri::command]
fn stop_server(state: State<'_, SidecarManager>) -> SidecarStatus {
    state.stop();
    state.status()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(SidecarManager::default())
        .invoke_handler(tauri::generate_handler![
            server_status,
            server_logs,
            start_server,
            stop_server
        ])
        .build(tauri::generate_context!())
        .expect("error while building Magnetar UI");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            let manager = app_handle.state::<SidecarManager>();
            manager.stop();
        }
    });
}
