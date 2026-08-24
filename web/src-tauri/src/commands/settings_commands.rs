use std::fs;
use std::path::PathBuf;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;

fn settings_path() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or_else(|| "Cannot determine home directory".to_string())?;
    Ok(home.join(".folio").join("settings.json"))
}

/// Restrict a file to owner-only read/write (0600) and its parent directory to 0700.
#[cfg(unix)]
fn harden_permissions(path: &std::path::Path) {
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    if let Some(parent) = path.parent() {
        let _ = fs::set_permissions(parent, fs::Permissions::from_mode(0o700));
    }
}

#[cfg(not(unix))]
fn harden_permissions(_path: &std::path::Path) {}

#[tauri::command]
pub fn load_settings() -> Result<String, String> {
    let path = settings_path()?;
    if !path.exists() {
        return Ok("{}".to_string());
    }
    fs::read_to_string(&path).map_err(|e| format!("Failed to read settings: {}", e))
}

#[tauri::command]
pub fn save_settings(settings_json: String) -> Result<(), String> {
    let path = settings_path()?;
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create settings directory: {}", e))?;
    }
    fs::write(&path, settings_json).map_err(|e| format!("Failed to save settings: {}", e))?;
    harden_permissions(&path);
    Ok(())
}

#[derive(serde::Serialize)]
pub struct CustomPrompt {
    pub name: String,
    pub description: String,
    pub template: String,
}

/// Scan `~/.folio/prompts/*.md` for user-defined slash-command prompts.
/// File format: stem = command name, first line = description, rest = template
/// (with `{input}` placeholder). Missing directory is not an error.
#[tauri::command]
pub fn list_custom_prompts() -> Result<Vec<CustomPrompt>, String> {
    let dir = dirs::home_dir()
        .ok_or_else(|| "Cannot determine home directory".to_string())?
        .join(".folio")
        .join("prompts");
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut prompts = Vec::new();
    let entries = fs::read_dir(&dir).map_err(|e| format!("Failed to read prompts dir: {}", e))?;
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) != Some("md") {
            continue;
        }
        let stem = match path.file_stem().and_then(|s| s.to_str()) {
            Some(s) => s,
            None => continue,
        };
        // Command names: lowercase, [a-z0-9_-] only, must start with a letter.
        let name: String = stem
            .to_lowercase()
            .chars()
            .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
            .collect();
        if name.is_empty() || !name.chars().next().unwrap().is_ascii_alphabetic() {
            continue;
        }
        let content = match fs::read_to_string(&path) {
            Ok(c) => c,
            Err(_) => continue,
        };
        let mut lines = content.lines();
        let description = lines.next().unwrap_or("").trim().to_string();
        let template = lines.collect::<Vec<_>>().join("\n").trim().to_string();
        if template.is_empty() {
            continue;
        }
        prompts.push(CustomPrompt { name, description, template });
    }
    prompts.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(prompts)
}

#[tauri::command]
pub fn save_session(session_json: String) -> Result<(), String> {
    let dir = dirs::home_dir()
        .ok_or_else(|| "Cannot determine home directory".to_string())?
        .join(".folio");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create session directory: {}", e))?;
    let path = dir.join("session.json");
    fs::write(&path, session_json)
        .map_err(|e| format!("Failed to save session: {}", e))?;
    harden_permissions(&path);
    Ok(())
}

#[tauri::command]
pub fn load_session() -> Result<String, String> {
    let path = dirs::home_dir()
        .ok_or_else(|| "Cannot determine home directory".to_string())?
        .join(".folio")
        .join("session.json");
    if path.exists() {
        fs::read_to_string(&path).map_err(|e| format!("Failed to read session: {}", e))
    } else {
        Ok("{}".to_string())
    }
}
