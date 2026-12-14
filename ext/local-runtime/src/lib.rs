use nsh_core::prelude::*;
use std::{io::{BufRead, BufReader, Write}, path::PathBuf, process::{Child, Command, Stdio}, sync::{Arc, Mutex, LazyLock, mpsc, atomic::{AtomicBool, Ordering}}, time::{Duration, Instant}};

#[native_module("ovis/local-runtime")]
fn native(registry: &mut Registry) { registry.module::<LocalRuntime>(); }
struct Running { child: Arc<Mutex<Child>>, profile: PathBuf, cancelled: AtomicBool, url: Mutex<Option<String>> }
static RUNNING: LazyLock<Mutex<Option<Arc<Running>>>> = LazyLock::new(|| Mutex::new(None));
fn runtime_target() -> &'static str {
    match (std::env::consts::OS, std::env::consts::ARCH) {
        ("linux", "aarch64") => "linux-arm64", ("linux", "x86_64") => "linux-x64",
        ("macos", "aarch64") => "darwin-arm64", ("macos", "x86_64") => "darwin-x64",
        // Windows ARM64 uses the same pinned x64 sidecar processes as Windows x64.
        ("windows", "x86_64" | "aarch64") => "win32-x64", _ => "unsupported",
    }
}
fn resources() -> Result<PathBuf, String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let beside = exe.parent().ok_or("ovis.local/resourceDirectory")?;
    #[cfg(target_os = "macos")]
    let packaged = beside.join("../Resources/ovis");
    #[cfg(not(target_os = "macos"))]
    let packaged = beside.join("runtime");
    let root = if packaged.join("versions.json").is_file() { Some(packaged) } else {
        #[cfg(debug_assertions)] {
            let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../.ovis-nsh/runtime").join(runtime_target());
            if dev.join("versions.json").is_file() { Some(dev) } else { None }
        }
        #[cfg(not(debug_assertions))] { None }
    };
    if let Some(root) = root {
        let manifest: serde_json::Value = serde_json::from_slice(&std::fs::read(root.join("versions.json")).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        if manifest["target"].as_str() != Some(runtime_target()) { return Err("ovis.local/wrongTarget".into()); }
        return Ok(root);
    }
    Err("ovis.local/missing".into())
}
fn loopback_origin(value: &str) -> Result<String, String> {
    let parsed = url::Url::parse(value).map_err(|e| e.to_string())?;
    if parsed.scheme() != "http" || parsed.host_str() != Some("127.0.0.1") || parsed.port().is_none() || !parsed.username().is_empty() || parsed.password().is_some() || parsed.path() != "/" || parsed.query().is_some() || parsed.fragment().is_some() { return Err("ovis.local/unsafeOrigin".into()); }
    Ok(parsed.origin().ascii_serialization())
}
fn request_stop(running: &Running) -> Result<(), String> {
    running.cancelled.store(true, Ordering::SeqCst);
    let mut child = running.child.lock().map_err(|e| e.to_string())?;
    if child.try_wait().map_err(|e| e.to_string())?.is_none() {
        if let Some(stdin) = child.stdin.as_mut() { stdin.write_all(b"stop\n").map_err(|e| e.to_string())?; }
    }
    Ok(())
}
fn start(data: PathBuf) -> Result<String, String> {
    let profile = data.join("local");
    std::fs::create_dir_all(&profile).map_err(|e| e.to_string())?;
    #[cfg(unix)] { use std::os::unix::fs::PermissionsExt; std::fs::set_permissions(&profile, std::fs::Permissions::from_mode(0o700)).map_err(|e| e.to_string())?; }
    let (running, receiver) = {
        let mut state = RUNNING.lock().map_err(|e| e.to_string())?;
        if let Some(existing) = state.as_ref() {
            let alive = existing.child.lock().map_err(|e| e.to_string())?.try_wait().map_err(|e| e.to_string())?.is_none();
            if alive {
                if existing.profile != profile { return Err("ovis.local/profileBusy".into()); }
                if let Some(url) = existing.url.lock().map_err(|e| e.to_string())?.as_ref() { return Ok(url.clone()); }
                return Err("ovis.local/busy".into());
            }
        }
        let root = resources()?;
        let server = root.join("server").join(if cfg!(windows) { "ovis-server.exe" } else { "ovis-server" });
        let host = root.join("ovis-nsh-host.js");
        let mut command = Command::new(&server);
        command.env("BUN_BE_BUN", "1").arg("--no-env-file").arg(&host).arg(&profile).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::inherit());
        for (key, _) in std::env::vars_os() {
            let name = key.to_string_lossy();
            if name.starts_with("HERDR_") || name.starts_with("HC_") || name.starts_with("OVIS_") { command.env_remove(key); }
        }
        #[cfg(unix)] {
            use std::os::unix::process::CommandExt;
            // setsid is async-signal-safe; the supervisor/bridge leave the UI's process session.
            unsafe { command.pre_exec(|| { if libc::setsid() == -1 { Err(std::io::Error::last_os_error()) } else { Ok(()) } }); }
        }
        #[cfg(windows)]
        let mut child = {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            const CREATE_NEW_PROCESS_GROUP: u32 = 0x0000_0200;
            const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;
            command.creation_flags(CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB);
            match command.spawn() {
                Ok(child) => child,
                Err(err) if err.kind() == std::io::ErrorKind::PermissionDenied => {
                    // Parent job objects without JOB_OBJECT_LIMIT_BREAKAWAY_OK reject CREATE_BREAKAWAY_FROM_JOB with ERROR_ACCESS_DENIED (os error 5).
                    command.creation_flags(CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP);
                    command.spawn().map_err(|e| e.to_string())?
                }
                Err(err) => return Err(err.to_string()),
            }
        };
        #[cfg(not(windows))]
        let mut child = command.spawn().map_err(|e| e.to_string())?;
        let stdout = child.stdout.take().ok_or("ovis.local/output")?;
        let (tx, receiver) = mpsc::channel();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                let Ok(line) = line else { break };
                if let Ok(event) = serde_json::from_str::<serde_json::Value>(&line) {
                    match event["kind"].as_str() {
                        Some("ready") => { let _ = tx.send(Ok(event["url"].as_str().unwrap_or_default().to_owned())); }
                        Some("error") => { let _ = tx.send(Err(event["text"].as_str().unwrap_or("ovis.local/failed").to_owned())); }
                        _ => {}
                    }
                }
            }
        });
        let running = Arc::new(Running { child: Arc::new(Mutex::new(child)), profile, cancelled: AtomicBool::new(false), url: Mutex::new(None) });
        *state = Some(running.clone());
        (running, receiver)
    };
    let deadline = Instant::now() + Duration::from_secs(190);
    let result = loop {
        if running.cancelled.load(Ordering::SeqCst) { break Err("ovis.local/cancelled".into()); }
        match receiver.recv_timeout(Duration::from_millis(50)) {
            Ok(result) => break result.and_then(|value| loopback_origin(&value)),
            Err(mpsc::RecvTimeoutError::Disconnected) => break Err("ovis.local/exited".into()),
            Err(_) if Instant::now() >= deadline => break Err("ovis.local/timeout".into()),
            Err(_) => {}
        }
    };
    match result {
        Ok(url) if !running.cancelled.load(Ordering::SeqCst) => { *running.url.lock().map_err(|e| e.to_string())? = Some(url.clone()); Ok(url) }
        result => { request_stop(&running)?; Err(result.err().unwrap_or("ovis.local/cancelled".into())) }
    }
}
fn stop() -> Result<(), String> {
    let current = RUNNING.lock().map_err(|e| e.to_string())?.clone();
    let Some(running) = current else { return Ok(()) };
    request_stop(&running)?;
    let deadline = Instant::now() + Duration::from_secs(160);
    loop {
        if running.child.lock().map_err(|e| e.to_string())?.try_wait().map_err(|e| e.to_string())?.is_some() { break; }
        if Instant::now() >= deadline { return Err("ovis.local/stopTimeout".into()); }
        std::thread::sleep(Duration::from_millis(25));
    }
    let mut state = RUNNING.lock().map_err(|e| e.to_string())?;
    if state.as_ref().is_some_and(|value| Arc::ptr_eq(value, &running)) { *state = None; }
    Ok(())
}

/// Starts and stops this app's private local Ovis bridge without a WebView.
#[module]
pub struct LocalRuntime;
#[module]
impl LocalRuntime {
    /// Starts the bundled runtime and returns its loopback origin after readiness.
    pub async fn start() -> Result<String, String> {
        let data = data_dir().ok_or("ovis.local/dataDirectory")?;
        blocking(move || start(data)).await.map_err(|e| e.to_string())?
    }
    /// Gracefully stops only the bridge; detached herdr-core terminals remain running.
    pub async fn stop() -> Result<(), String> {
        set_keep_awake_impl(false);
        blocking(stop).await.map_err(|e| e.to_string())?
    }
    /// Returns cross-platform host metadata and local runtime state as JSON.
    pub async fn host_info() -> Result<String, String> {
        let data = data_dir();
        blocking(move || Ok(host_info_json(data.as_deref()))).await.map_err(|e| e.to_string())?
    }
    /// Prevents or allows idle system sleep while agents are working.
    pub async fn set_keep_awake(enabled: bool) -> Result<(), String> {
        blocking(move || { set_keep_awake_impl(enabled); Ok(()) }).await.map_err(|e| e.to_string())?
    }
    /// Returns whether the computer is currently running on battery power.
    pub async fn on_battery() -> Result<bool, String> {
        blocking(move || Ok(is_on_battery())).await.map_err(|e| e.to_string())?
    }
}

#[cfg(windows)]
mod power {
    use std::sync::{LazyLock, mpsc};
    #[repr(C)]
    struct SystemPowerStatus {
        ac_line_status: u8,
        battery_flag: u8,
        battery_life_percent: u8,
        system_status_flag: u8,
        battery_life_time: u32,
        battery_full_life_time: u32,
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn SetThreadExecutionState(es_flags: u32) -> u32;
        fn GetSystemPowerStatus(lp_system_power_status: *mut SystemPowerStatus) -> i32;
    }
    const ES_CONTINUOUS: u32 = 0x8000_0000;
    const ES_SYSTEM_REQUIRED: u32 = 0x0000_0001;
    // SetThreadExecutionState is per-thread, so keep one dedicated thread alive for the app lifetime.
    static KEEP_AWAKE_TX: LazyLock<mpsc::Sender<bool>> = LazyLock::new(|| {
        let (tx, rx) = mpsc::channel::<bool>();
        std::thread::spawn(move || {
            for enabled in rx {
                let flags = if enabled { ES_CONTINUOUS | ES_SYSTEM_REQUIRED } else { ES_CONTINUOUS };
                // SAFETY: SetThreadExecutionState only updates this dedicated thread's execution flags.
                unsafe { SetThreadExecutionState(flags); }
            }
        });
        tx
    });
    pub fn set_keep_awake(enabled: bool) { let _ = KEEP_AWAKE_TX.send(enabled); }
    pub fn on_battery() -> bool {
        let mut status = SystemPowerStatus {
            ac_line_status: 255, battery_flag: 0, battery_life_percent: 255,
            system_status_flag: 0, battery_life_time: u32::MAX, battery_full_life_time: u32::MAX,
        };
        // SAFETY: `status` is a valid mutable pointer matching Win32 SYSTEM_POWER_STATUS.
        let ok = unsafe { GetSystemPowerStatus(&mut status) };
        ok != 0 && status.ac_line_status == 0
    }
}

#[cfg(not(windows))]
mod power {
    use std::process::{Child, Command, Stdio};
    use std::sync::{LazyLock, Mutex};
    static INHIBITOR: LazyLock<Mutex<Option<Child>>> = LazyLock::new(|| Mutex::new(None));
    pub fn set_keep_awake(enabled: bool) {
        let Ok(mut guard) = INHIBITOR.lock() else { return };
        if !enabled {
            if let Some(mut child) = guard.take() { let _ = child.kill(); let _ = child.wait(); }
            return;
        }
        if let Some(child) = guard.as_mut() {
            if child.try_wait().ok().flatten().is_none() { return; }
            *guard = None;
        }
        #[cfg(target_os = "macos")]
        let spawned = Command::new("/usr/bin/caffeinate")
            .args(["-i", "-w", &std::process::id().to_string()])
            .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().ok();
        #[cfg(not(target_os = "macos"))]
        let spawned = Command::new("systemd-inhibit")
            .args(["--what=idle", "--who=Ovis NSH", "--why=Agent working", "--mode=block", "sleep", "infinity"])
            .stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).spawn().ok();
        *guard = spawned;
    }
    pub fn on_battery() -> bool {
        #[cfg(target_os = "macos")]
        {
            if let Ok(output) = Command::new("/usr/bin/pmset").args(["-g", "batt"]).output() {
                return String::from_utf8_lossy(&output.stdout).contains("Battery Power");
            }
            false
        }
        #[cfg(not(target_os = "macos"))]
        {
            let Ok(entries) = std::fs::read_dir("/sys/class/power_supply") else { return false };
            for entry in entries.flatten() {
                if let Ok(status) = std::fs::read_to_string(entry.path().join("status")) {
                    if status.trim().eq_ignore_ascii_case("Discharging") { return true; }
                }
            }
            false
        }
    }
}

fn set_keep_awake_impl(enabled: bool) { power::set_keep_awake(enabled); }
fn is_on_battery() -> bool { power::on_battery() }

fn read_hostname() -> String {
    for key in ["HOSTNAME", "COMPUTERNAME"] {
        if let Ok(value) = std::env::var(key) {
            let trimmed = value.trim();
            if !trimmed.is_empty() { return trimmed.to_owned(); }
        }
    }
    #[cfg(unix)]
    {
        let mut buf = [0u8; 256];
        // SAFETY: `gethostname` writes a NUL-terminated string up to `buf.len()` bytes.
        let rc = unsafe { libc::gethostname(buf.as_mut_ptr().cast(), buf.len()) };
        if rc == 0 {
            let end = buf.iter().position(|&b| b == 0).unwrap_or(buf.len());
            if let Ok(name) = std::str::from_utf8(&buf[..end]) {
                let trimmed = name.trim();
                if !trimmed.is_empty() { return trimmed.to_owned(); }
            }
        }
    }
    if let Ok(text) = std::fs::read_to_string("/etc/hostname") {
        let trimmed = text.trim();
        if !trimmed.is_empty() { return trimmed.to_owned(); }
    }
    "This PC".to_owned()
}

fn read_home_dir() -> Option<String> {
    #[cfg(windows)]
    {
        if let Ok(profile) = std::env::var("USERPROFILE") {
            if !profile.trim().is_empty() { return Some(profile); }
        }
        if let (Ok(drive), Ok(path)) = (std::env::var("HOMEDRIVE"), std::env::var("HOMEPATH")) {
            let joined = format!("{drive}{path}");
            if !joined.trim().is_empty() { return Some(joined); }
        }
    }
    if let Ok(home) = std::env::var("HOME") {
        if !home.trim().is_empty() { return Some(home); }
    }
    None
}

fn discover_desktop_origins(home: Option<&str>, private_data: Option<&std::path::Path>) -> Vec<serde_json::Value> {
    let mut found = Vec::new();
    let mut candidates: Vec<(&str, PathBuf)> = Vec::new();
    if let Some(data) = private_data {
        candidates.push(("private", data.join("local").join("desktop.json")));
    }
    if let Some(home) = home {
        let home_path = PathBuf::from(home);
        #[cfg(target_os = "linux")]
        {
            let config = std::env::var_os("XDG_CONFIG_HOME")
                .map(PathBuf::from)
                .unwrap_or_else(|| home_path.join(".config"));
            candidates.push(("ovis-desktop", config.join("Ovis").join("desktop.json")));
            candidates.push(("ovis-desktop", config.join("ovis").join("desktop.json")));
        }
        #[cfg(target_os = "macos")]
        {
            let support = home_path.join("Library").join("Application Support");
            candidates.push(("ovis-desktop", support.join("Ovis").join("desktop.json")));
        }
        #[cfg(target_os = "windows")]
        {
            if let Some(appdata) = std::env::var_os("APPDATA").map(PathBuf::from) {
                candidates.push(("ovis-desktop", appdata.join("Ovis").join("desktop.json")));
            } else {
                candidates.push(("ovis-desktop", home_path.join("AppData").join("Roaming").join("Ovis").join("desktop.json")));
            }
        }
    }
    for (kind, record_path) in candidates {
        let Ok(bytes) = std::fs::read(&record_path) else { continue };
        let Ok(parsed) = serde_json::from_slice::<serde_json::Value>(&bytes) else { continue };
        if let Some(port) = parsed["port"].as_u64() {
            if (1..=65535).contains(&port) {
                let origin = format!("http://127.0.0.1:{port}");
                if loopback_origin(&origin).is_ok() {
                    let ready = parsed["server"]["ready"].as_bool().unwrap_or(false);
                    found.push(serde_json::json!({
                        "kind": kind,
                        "origin": origin,
                        "port": port,
                        "ready": ready,
                    }));
                }
            }
        }
    }
    found
}

fn host_info_json(private_data: Option<&std::path::Path>) -> String {
    let hostname = read_hostname();
    let home = read_home_dir();
    let active_origin = RUNNING
        .lock()
        .ok()
        .and_then(|guard| guard.as_ref().cloned())
        .and_then(|running| running.url.lock().ok().and_then(|url| url.clone()));
    let bundled = resources().is_ok();
    let discovered = discover_desktop_origins(home.as_deref(), private_data);
    serde_json::json!({
        "hostname": hostname,
        "home": home,
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "target": runtime_target(),
        "bundled": bundled,
        "activeOrigin": active_origin,
        "discovered": discovered,
    })
    .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ready_requires_exact_loopback_origin() {
        assert_eq!(loopback_origin("http://127.0.0.1:7317").unwrap(), "http://127.0.0.1:7317");
        for value in ["http://127.0.0.1:7317@evil.example", "http://127.0.0.1:7317/path", "https://127.0.0.1:7317", "http://localhost:7317", "http://127.0.0.1:7317?code=secret"] { assert!(loopback_origin(value).is_err()); }
    }
    #[cfg(unix)]
    #[test]
    fn stop_reaches_a_pending_child_without_readiness() {
        let child = Command::new("/bin/sh").args(["-c", "read line; test \"$line\" = stop"]).stdin(Stdio::piped()).spawn().unwrap();
        let pending = Running { child: Arc::new(Mutex::new(child)), profile: PathBuf::new(), cancelled: AtomicBool::new(false), url: Mutex::new(None) };
        request_stop(&pending).unwrap();
        assert!(pending.cancelled.load(Ordering::SeqCst));
        assert!(pending.child.lock().unwrap().wait().unwrap().success());
    }
    #[test]
    fn host_info_reports_valid_json_and_non_empty_hostname() {
        let raw = host_info_json(None);
        let parsed: serde_json::Value = serde_json::from_str(&raw).unwrap();
        assert!(!parsed["hostname"].as_str().unwrap().is_empty());
        assert_eq!(parsed["os"].as_str().unwrap(), std::env::consts::OS);
        assert_eq!(parsed["arch"].as_str().unwrap(), std::env::consts::ARCH);
        assert!(parsed["discovered"].is_array());
    }
}
