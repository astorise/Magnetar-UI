use std::collections::VecDeque;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;

use serde::Serialize;

const MAX_LOG_LINES: usize = 200;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum SidecarPhase {
    Stopped,
    Running,
    Exited,
}

#[derive(Clone, Debug, Serialize)]
pub struct SidecarStatus {
    pub phase: SidecarPhase,
    pub pid: Option<u32>,
    pub port: u16,
    pub last_exit_code: Option<i32>,
}

/// Manages a local `magnetar-server` child process with bounded log buffering
/// and clean shutdown.
pub struct SidecarManager {
    inner: Mutex<SidecarInner>,
}

struct SidecarInner {
    child: Option<Child>,
    port: u16,
    last_exit_code: Option<i32>,
    logs: VecDeque<String>,
}

impl Default for SidecarManager {
    fn default() -> Self {
        Self::new(11434)
    }
}

impl SidecarManager {
    pub fn new(port: u16) -> Self {
        Self {
            inner: Mutex::new(SidecarInner {
                child: None,
                port,
                last_exit_code: None,
                logs: VecDeque::with_capacity(MAX_LOG_LINES),
            }),
        }
    }

    pub fn push_log(&self, line: impl Into<String>) {
        if let Ok(mut guard) = self.inner.lock() {
            if guard.logs.len() >= MAX_LOG_LINES {
                guard.logs.pop_front();
            }
            guard.logs.push_back(line.into());
        }
    }

    pub fn logs(&self) -> Vec<String> {
        self.inner
            .lock()
            .map(|g| g.logs.iter().cloned().collect())
            .unwrap_or_default()
    }

    pub fn status(&self) -> SidecarStatus {
        let Ok(mut guard) = self.inner.lock() else {
            return SidecarStatus {
                phase: SidecarPhase::Stopped,
                pid: None,
                port: 11434,
                last_exit_code: None,
            };
        };

        if let Some(child) = guard.child.as_mut() {
            match child.try_wait() {
                Ok(Some(exit)) => {
                    guard.last_exit_code = exit.code();
                    guard.child = None;
                    SidecarStatus {
                        phase: SidecarPhase::Exited,
                        pid: None,
                        port: guard.port,
                        last_exit_code: guard.last_exit_code,
                    }
                }
                Ok(None) => SidecarStatus {
                    phase: SidecarPhase::Running,
                    pid: Some(child.id()),
                    port: guard.port,
                    last_exit_code: None,
                },
                Err(_) => SidecarStatus {
                    phase: SidecarPhase::Exited,
                    pid: None,
                    port: guard.port,
                    last_exit_code: guard.last_exit_code,
                },
            }
        } else {
            SidecarStatus {
                phase: SidecarPhase::Stopped,
                pid: None,
                port: guard.port,
                last_exit_code: guard.last_exit_code,
            }
        }
    }

    pub fn start(&self, binary: &str, port: u16) -> Result<SidecarStatus, String> {
        self.stop();
        let child = Command::new(binary)
            .args(["--host", "127.0.0.1", "--port", &port.to_string()])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|err| format!("failed to start {binary}: {err}"))?;

        let pid = child.id();
        if let Ok(mut guard) = self.inner.lock() {
            guard.port = port;
            guard.last_exit_code = None;
            guard.child = Some(child);
        }
        self.push_log(format!("Started {binary} (pid={pid}) on 127.0.0.1:{port}"));
        Ok(self.status())
    }

    pub fn stop(&self) {
        let mut child_opt = None;
        if let Ok(mut guard) = self.inner.lock() {
            child_opt = guard.child.take();
        }
        if let Some(mut child) = child_opt {
            let _ = child.kill();
            let _ = child.wait();
            self.push_log("Stopped magnetar-server sidecar");
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn initial_status_is_stopped() {
        let manager = SidecarManager::new(11434);
        let status = manager.status();
        assert_eq!(status.phase, SidecarPhase::Stopped);
        assert_eq!(status.pid, None);
        assert_eq!(status.port, 11434);
    }

    #[test]
    fn log_ring_buffer_caps_at_max_lines() {
        let manager = SidecarManager::default();
        for idx in 0..(MAX_LOG_LINES + 25) {
            manager.push_log(format!("line-{idx}"));
        }
        let logs = manager.logs();
        assert_eq!(logs.len(), MAX_LOG_LINES);
        assert_eq!(logs.first().unwrap(), "line-25");
    }
}
