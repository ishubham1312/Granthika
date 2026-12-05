use std::collections::{HashMap, HashSet};
use std::env;
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use zeroize::{Zeroize, Zeroizing};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ConnectionMode {
    #[default]
    Server,
    Dsn,
    ConnectionString,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum EncryptMode {
    #[default]
    Off,
    Optional,
    Required,
}

/// Connection settings recovered from saved Granthika configuration, the
/// installed SOUL client, or environment overrides.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Settings {
    #[serde(default)]
    pub mode: ConnectionMode,
    pub server: String,
    pub port: u16,
    #[serde(default)]
    pub explicit_port: Option<u16>,
    pub instance: Option<String>,
    pub database: String,
    pub username: String,
    pub password: String,
    pub dsn: Option<String>,
    #[serde(default)]
    pub connection_string: Option<String>,
    #[serde(default)]
    pub encrypt: EncryptMode,
    #[serde(default = "default_true")]
    pub trust_cert: bool,
}

impl Zeroize for Settings {
    fn zeroize(&mut self) {
        self.server.zeroize();
        if let Some(inst) = self.instance.as_mut() {
            inst.zeroize();
        }
        self.database.zeroize();
        self.username.zeroize();
        self.password.zeroize();
        if let Some(dsn) = self.dsn.as_mut() {
            dsn.zeroize();
        }
        if let Some(cs) = self.connection_string.as_mut() {
            cs.zeroize();
        }
    }
}

impl Drop for Settings {
    fn drop(&mut self) {
        self.zeroize();
    }
}

fn default_true() -> bool {
    true
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PublicConfig {
    pub mode: ConnectionMode,
    pub server: String,
    pub port: Option<u16>,
    pub instance: Option<String>,
    pub database: String,
    pub username: String,
    pub has_password: bool,
    pub dsn: Option<String>,
    pub connection_string_masked: Option<String>,
    pub encrypt: EncryptMode,
    pub trust_cert: bool,
}

impl Settings {
    pub fn to_public(&self) -> PublicConfig {
        PublicConfig {
            mode: self.mode,
            server: match (&self.instance, self.explicit_port) {
                (Some(inst), None) if !inst.is_empty() && !self.server.contains('\\') => {
                    format!("{}\\{inst}", self.server)
                }
                _ => self.server.clone(),
            },
            port: self.explicit_port,
            instance: self.instance.clone(),
            database: self.database.clone(),
            username: self.username.clone(),
            has_password: !self.password.is_empty(),
            dsn: self.dsn.clone(),
            connection_string_masked: None,
            encrypt: self.encrypt,
            trust_cert: self.trust_cert,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OdbcDsnInfo {
    pub name: String,
    pub scope: String,
    pub driver: String,
    pub server: String,
    pub database: String,
    pub username: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SetupInput {
    #[serde(default)]
    pub mode: ConnectionMode,
    #[serde(default)]
    pub server: String,
    #[serde(default)]
    pub port: Option<u16>,
    #[serde(default)]
    pub instance: Option<String>,
    #[serde(default)]
    pub database: String,
    #[serde(default)]
    pub username: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub keep_existing_password: bool,
    #[serde(default)]
    pub use_detected_password: bool,
    #[serde(default)]
    pub dsn: Option<String>,
    #[serde(default)]
    pub connection_string: Option<String>,
    #[serde(default)]
    pub encrypt: EncryptMode,
    #[serde(default = "default_true")]
    pub trust_cert: bool,
}

#[derive(Clone, Debug)]
pub struct StartupSettings {
    pub settings: Settings,
    pub configured: bool,
    pub source: String,
    pub soul_detected: Option<Settings>,
}

pub fn config_file_path() -> PathBuf {
    if let Some(appdata) = env::var_os("APPDATA") {
        return PathBuf::from(appdata).join("Granthika").join("db-config.json");
    }
    if let Some(xdg) = env::var_os("XDG_CONFIG_HOME") {
        return PathBuf::from(xdg).join("granthika").join("db-config.json");
    }
    if let Some(home) = env::var_os("HOME") {
        return PathBuf::from(home)
            .join(".config")
            .join("granthika")
            .join("db-config.json");
    }
    PathBuf::from("granthika-db-config.json")
}

#[cfg(windows)]
mod dpapi {
    use base64::Engine;
    use std::ptr;
    use zeroize::Zeroizing;

    const CRYPTPROTECT_UI_FORBIDDEN: u32 = 0x1;
    const ENTROPY_V1: &[u8] = b"GranthikaDbConfigV1";
    const ENTROPY_V2: &[u8] = b"GranthikaDbConfigV2";
    const PREFIX: &str = "dpapi:";

    #[repr(C)]
    struct DataBlob {
        cb_data: u32,
        pb_data: *mut u8,
    }

    #[link(name = "crypt32")]
    extern "system" {
        fn CryptProtectData(
            p_data_in: *const DataBlob,
            sz_data_descr: *const u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut core::ffi::c_void,
            p_prompt_struct: *mut core::ffi::c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;

        fn CryptUnprotectData(
            p_data_in: *const DataBlob,
            ppsz_data_descr: *mut *mut u16,
            p_optional_entropy: *const DataBlob,
            pv_reserved: *mut core::ffi::c_void,
            p_prompt_struct: *mut core::ffi::c_void,
            dw_flags: u32,
            p_data_out: *mut DataBlob,
        ) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn LocalFree(hmem: *mut core::ffi::c_void) -> *mut core::ffi::c_void;
    }

    pub fn is_sealed(value: &str) -> bool {
        value.starts_with(PREFIX)
    }

    fn seal_with_entropy(plain: &str, entropy_bytes: &[u8]) -> Result<String, String> {
        if plain.is_empty() || is_sealed(plain) {
            return Ok(plain.to_string());
        }
        let in_blob = DataBlob {
            cb_data: u32::try_from(plain.len()).map_err(|_| "Secret too large".to_string())?,
            pb_data: plain.as_ptr() as *mut u8,
        };
        let entropy = DataBlob {
            cb_data: entropy_bytes.len() as u32,
            pb_data: entropy_bytes.as_ptr() as *mut u8,
        };
        let mut out = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let ok = unsafe {
            CryptProtectData(
                &in_blob,
                ptr::null(),
                &entropy,
                ptr::null_mut(),
                ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 || out.pb_data.is_null() {
            return Err("Windows DPAPI failed to encrypt database credential.".to_string());
        }
        let bytes = unsafe { std::slice::from_raw_parts(out.pb_data, out.cb_data as usize) };
        let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
        unsafe {
            LocalFree(out.pb_data.cast());
        }
        Ok(format!("{PREFIX}{encoded}"))
    }

    pub fn seal_v2(plain: &str) -> Result<String, String> {
        seal_with_entropy(plain, ENTROPY_V2)
    }

    fn unseal_with_entropy(value: &str, entropy_bytes: &[u8]) -> Option<Zeroizing<String>> {
        let Some(b64) = value.strip_prefix(PREFIX) else {
            return Some(Zeroizing::new(value.to_string()));
        };
        let mut raw = Zeroizing::new(base64::engine::general_purpose::STANDARD.decode(b64.trim()).ok()?);
        let in_blob = DataBlob {
            cb_data: u32::try_from(raw.len()).ok()?,
            pb_data: raw.as_mut_ptr(),
        };
        let entropy = DataBlob {
            cb_data: entropy_bytes.len() as u32,
            pb_data: entropy_bytes.as_ptr() as *mut u8,
        };
        let mut out = DataBlob {
            cb_data: 0,
            pb_data: ptr::null_mut(),
        };
        let ok = unsafe {
            CryptUnprotectData(
                &in_blob,
                ptr::null_mut(),
                &entropy,
                ptr::null_mut(),
                ptr::null_mut(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 || out.pb_data.is_null() {
            return None;
        }
        let bytes = Zeroizing::new(
            unsafe { std::slice::from_raw_parts(out.pb_data, out.cb_data as usize) }.to_vec(),
        );
        unsafe {
            ptr::write_bytes(out.pb_data, 0, out.cb_data as usize);
            LocalFree(out.pb_data.cast());
        }
        String::from_utf8(bytes.to_vec()).ok().map(Zeroizing::new)
    }

    pub fn unseal_v1(value: &str) -> Option<String> {
        unseal_with_entropy(value, ENTROPY_V1).map(|z| z.to_string())
    }

    pub fn unseal_v2(value: &str) -> Option<Zeroizing<String>> {
        unseal_with_entropy(value, ENTROPY_V2)
    }
}

#[cfg(not(windows))]
mod dpapi {
    use zeroize::Zeroizing;

    pub fn seal_v2(plain: &str) -> Result<String, String> {
        Ok(plain.to_string())
    }
    pub fn unseal_v1(value: &str) -> Option<String> {
        Some(value.to_string())
    }
    pub fn unseal_v2(value: &str) -> Option<Zeroizing<String>> {
        Some(Zeroizing::new(value.to_string()))
    }
}

#[derive(Serialize, Deserialize)]
struct SealedEnvelope {
    format: String,
    sealed: String,
}

const ENVELOPE_FORMAT_V2: &str = "dpapi-v2";

pub fn save_config_file(settings: &Settings) -> Result<(), String> {
    let path = config_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Unable to create configuration folder: {e}"))?;
    }
    let mut stored = settings.clone();
    // Never persist raw connection strings to disk; parsed fields carry all parameters.
    stored.connection_string = None;
    let payload = Zeroizing::new(
        serde_json::to_string(&stored)
            .map_err(|e| format!("Unable to serialize configuration: {e}"))?,
    );
    let sealed = dpapi::seal_v2(&payload)?;
    let envelope = SealedEnvelope {
        format: ENVELOPE_FORMAT_V2.to_string(),
        sealed,
    };
    let json = serde_json::to_string_pretty(&envelope)
        .map_err(|e| format!("Unable to serialize sealed configuration: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Unable to save configuration file: {e}"))?;
    Ok(())
}

pub fn load_saved_config_file() -> Option<Settings> {
    let path = config_file_path();
    let raw = Zeroizing::new(fs::read_to_string(path).ok()?);
    if let Ok(env) = serde_json::from_str::<SealedEnvelope>(&raw) {
        if env.format == ENVELOPE_FORMAT_V2 && !env.sealed.is_empty() {
            let plain_json = dpapi::unseal_v2(&env.sealed)?;
            let mut settings = serde_json::from_str::<Settings>(&plain_json).ok()?;
            settings.connection_string = None;
            return Some(settings);
        }
    }
    // Legacy v1 per-field DPAPI migration -> re-save as full-envelope dpapi-v2.
    let mut settings = serde_json::from_str::<Settings>(&raw).ok()?;
    settings.password = dpapi::unseal_v1(&settings.password)?;
    settings.connection_string = None;
    let _ = save_config_file(&settings);
    Some(settings)
}

#[cfg(windows)]
fn read_registry() -> HashMap<String, String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let mut values = HashMap::new();
    let Ok(root) =
        RegKey::predef(HKEY_CURRENT_USER).open_subkey(r"Software\VB and VBA Program Settings\SOUL")
    else {
        return values;
    };
    for sub in [
        "Connection String",
        "Server IP",
        "User Name",
        "Password",
        "ODBC Data Source Name",
    ] {
        if let Ok(key) = root.open_subkey(sub) {
            for item in key.enum_values().flatten() {
                values.insert(format!("{sub}/{}", item.0), item.1.to_string());
            }
        }
    }
    for item in root.enum_values().flatten() {
        values.entry(item.0).or_insert_with(|| item.1.to_string());
    }
    values
}

#[cfg(not(windows))]
fn read_registry() -> HashMap<String, String> {
    HashMap::new()
}

#[cfg(windows)]
fn read_dsn(name: &str) -> HashMap<String, String> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let sub_paths = [
        (HKEY_CURRENT_USER, format!(r"Software\ODBC\ODBC.INI\{name}")),
        (HKEY_LOCAL_MACHINE, format!(r"SOFTWARE\ODBC\ODBC.INI\{name}")),
        (
            HKEY_LOCAL_MACHINE,
            format!(r"SOFTWARE\WOW6432Node\ODBC\ODBC.INI\{name}"),
        ),
    ];

    let mut values = HashMap::new();
    for (hive, path) in sub_paths {
        if let Ok(key) = RegKey::predef(hive).open_subkey(&path) {
            for item in key.enum_values().flatten() {
                values
                    .entry(item.0.to_lowercase())
                    .or_insert_with(|| item.1.to_string());
            }
        }
    }
    values
}

#[cfg(not(windows))]
fn read_dsn(_name: &str) -> HashMap<String, String> {
    HashMap::new()
}

#[cfg(windows)]
pub fn list_odbc_dsns() -> Vec<OdbcDsnInfo> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
    use winreg::RegKey;

    let sources = [
        (HKEY_CURRENT_USER, r"Software\ODBC\ODBC.INI", "User"),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\ODBC\ODBC.INI",
            "System (32-bit)",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\ODBC\ODBC.INI",
            "System (64-bit)",
        ),
    ];

    let mut out = Vec::new();
    let mut seen = HashSet::new();
    for (hive, base_path, scope) in sources {
        let Ok(ini) = RegKey::predef(hive).open_subkey(base_path) else {
            continue;
        };
        let Ok(ds_list) = ini.open_subkey("ODBC Data Sources") else {
            continue;
        };
        for (name, driver_val) in ds_list.enum_values().flatten() {
            let key_lower = format!("{}|{}", name.to_lowercase(), scope);
            if !seen.insert(key_lower) {
                continue;
            }
            let driver = driver_val.to_string();
            let mut server = String::new();
            let mut database = String::new();
            let mut username = String::new();
            if let Ok(dsn_key) = ini.open_subkey(&name) {
                for (k, v) in dsn_key.enum_values().flatten() {
                    match k.to_lowercase().as_str() {
                        "server" | "address" => server = v.to_string(),
                        "database" => database = v.to_string(),
                        "lastuser" | "uid" => username = v.to_string(),
                        _ => {}
                    }
                }
            }
            out.push(OdbcDsnInfo {
                name,
                scope: scope.to_string(),
                driver,
                server,
                database,
                username,
            });
        }
    }
    out
}

#[cfg(not(windows))]
pub fn list_odbc_dsns() -> Vec<OdbcDsnInfo> {
    Vec::new()
}

pub fn parse_connection_string(cs: &str) -> HashMap<String, String> {
    let mut result = HashMap::new();
    for part in cs.split(';') {
        if let Some((key, value)) = part.split_once('=') {
            let k = key.trim().to_lowercase();
            let v = value.trim().trim_matches('"').to_string();
            if !k.is_empty() {
                result.insert(k, v);
            }
        }
    }
    result
}

pub fn split_server(value: &str) -> (String, Option<String>, Option<u16>) {
    let mut server = value.trim().to_string();
    if let Some(rest) = server
        .strip_prefix("tcp:")
        .or_else(|| server.strip_prefix("TCP:"))
    {
        server = rest.to_string();
    }
    let mut port = None;
    if let Some((host, tail)) = server.rsplit_once(',') {
        if let Ok(value) = tail.trim().parse::<u16>() {
            port = Some(value);
            server = host.trim().to_string();
        }
    }
    let mut instance = None;
    if let Some((host, inst)) = server.rsplit_once('\\') {
        let inst_clean = inst.trim();
        if !inst_clean.is_empty() {
            instance = Some(inst_clean.to_string());
        }
        server = if host.trim().is_empty() || host.trim() == "." {
            "localhost".to_string()
        } else {
            host.trim().to_string()
        };
    } else if server.trim() == "." || server.trim() == "(local)" {
        server = "localhost".to_string();
    }
    (server, instance, port)
}

fn first_non_empty<'a>(map: &'a HashMap<String, String>, keys: &[&str]) -> Option<String> {
    keys.iter()
        .find_map(|k| map.get(*k).filter(|v| !v.trim().is_empty()).cloned())
}

fn load_soul_registry_settings() -> Option<Settings> {
    let reg = read_registry();
    if reg.is_empty() {
        return None;
    }

    let cs = reg
        .get("Connection String/ConnectionString")
        .cloned()
        .unwrap_or_default();
    let parsed = parse_connection_string(&cs);

    let dsn = reg
        .get("ODBC Data Source Name/ODBCDataSourceName")
        .filter(|v| !v.trim().is_empty())
        .cloned();
    let dsn_values = dsn.as_deref().map(read_dsn).unwrap_or_default();

    let raw_server = reg
        .get("Server IP/serverip")
        .cloned()
        .or_else(|| first_non_empty(&parsed, &["server", "data source", "addr", "address"]))
        .or_else(|| first_non_empty(&dsn_values, &["server", "address"]))
        .filter(|v| !v.trim().is_empty());

    let database = first_non_empty(&parsed, &["database", "initial catalog"])
        .or_else(|| dsn_values.get("database").cloned())
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "SOUL30New1".to_string());

    let username = reg
        .get("User Name/UserName")
        .cloned()
        .or_else(|| first_non_empty(&parsed, &["uid", "user id", "user", "username"]))
        .or_else(|| first_non_empty(&dsn_values, &["uid", "lastuser"]))
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "sa".to_string());

    let password = reg
        .get("Password/Password")
        .cloned()
        .or_else(|| first_non_empty(&parsed, &["pwd", "password"]))
        .or_else(|| dsn_values.get("pwd").cloned())
        .unwrap_or_default();

    if raw_server.is_none() && dsn.is_none() && cs.trim().is_empty() {
        return None;
    }

    let mode = if dsn.is_some()
        && reg
            .get("Server IP/serverip")
            .map(|s| s.trim().is_empty())
            .unwrap_or(true)
    {
        ConnectionMode::Dsn
    } else {
        ConnectionMode::Server
    };

    let (host, instance, port) = split_server(raw_server.as_deref().unwrap_or(r".\SQLEXPRESS"));

    Some(Settings {
        mode,
        server: host,
        port: port.unwrap_or(1433),
        explicit_port: port,
        instance,
        database,
        username,
        password,
        dsn,
        connection_string: None,
        encrypt: EncryptMode::Off,
        trust_cert: true,
    })
}

fn load_env_override() -> Option<Settings> {
    let has_server = env::var("SOUL_DB_SERVER")
        .ok()
        .filter(|v| !v.trim().is_empty());
    let has_dsn = env::var("SOUL_DB_DSN").ok().filter(|v| !v.trim().is_empty());
    let has_name = env::var("SOUL_DB_NAME")
        .ok()
        .filter(|v| !v.trim().is_empty());
    let has_user = env::var("SOUL_DB_USER")
        .ok()
        .filter(|v| !v.trim().is_empty());
    let has_pass = env::var("SOUL_DB_PASSWORD").ok();

    if has_server.is_none() && has_dsn.is_none() {
        return None;
    }

    let dsn_values = has_dsn.as_deref().map(read_dsn).unwrap_or_default();
    let server_raw = has_server
        .or_else(|| dsn_values.get("server").cloned())
        .unwrap_or_else(|| r".\SQLEXPRESS".to_string());
    let (host, instance, port) = split_server(&server_raw);

    let database = has_name
        .or_else(|| dsn_values.get("database").cloned())
        .unwrap_or_else(|| "SOUL30New1".to_string());
    let username = has_user
        .or_else(|| first_non_empty(&dsn_values, &["uid", "lastuser"]))
        .unwrap_or_else(|| "sa".to_string());
    let password = has_pass
        .or_else(|| dsn_values.get("pwd").cloned())
        .unwrap_or_default();

    Some(Settings {
        mode: if has_dsn.is_some() && env::var("SOUL_DB_SERVER").ok().filter(|v| !v.trim().is_empty()).is_none() {
            ConnectionMode::Dsn
        } else {
            ConnectionMode::Server
        },
        server: host,
        port: port.unwrap_or(1433),
        explicit_port: port,
        instance,
        database,
        username,
        password,
        dsn: has_dsn,
        connection_string: None,
        encrypt: EncryptMode::Off,
        trust_cert: true,
    })
}

impl Settings {
    pub fn load() -> Self {
        Self::load_startup().settings
    }

    pub fn load_startup() -> StartupSettings {
        if let Some(env_settings) = load_env_override() {
            return StartupSettings {
                settings: env_settings,
                configured: true,
                source: "env".to_string(),
                soul_detected: None,
            };
        }

        if let Some(saved) = load_saved_config_file() {
            return StartupSettings {
                settings: saved,
                configured: true,
                source: "saved".to_string(),
                soul_detected: None,
            };
        }

        let soul_detected = load_soul_registry_settings();

        let dev_token = env::var("GRANTHIKA_DEV_TOKEN")
            .map(|v| !v.trim().is_empty())
            .unwrap_or(false);

        if let Some(soul) = soul_detected.clone() {
            return StartupSettings {
                settings: soul,
                configured: dev_token,
                source: "soul_registry".to_string(),
                soul_detected,
            };
        }

        let (host, instance, port) = split_server(r".\SQLEXPRESS");
        StartupSettings {
            settings: Settings {
                mode: ConnectionMode::Server,
                server: host,
                port: port.unwrap_or(1433),
                explicit_port: port,
                instance,
                database: "SOUL30New1".to_string(),
                username: "sa".to_string(),
                password: String::new(),
                dsn: None,
                connection_string: None,
                encrypt: EncryptMode::Off,
                trust_cert: true,
            },
            configured: dev_token,
            source: "default".to_string(),
            soul_detected: None,
        }
    }

    pub fn from_setup_input(
        input: &SetupInput,
        current: &Settings,
        soul: Option<&Settings>,
    ) -> Result<Self, String> {
        for value in [
            input.server.as_str(),
            input.instance.as_deref().unwrap_or(""),
            input.database.as_str(),
            input.username.as_str(),
            input.dsn.as_deref().unwrap_or(""),
            input.connection_string.as_deref().unwrap_or(""),
        ] {
            if value.chars().any(|ch| matches!(ch, '\r' | '\n' | '\0')) {
                return Err("Configuration fields cannot contain control or newline characters.".to_string());
            }
        }

        let resolved_password = if !input.password.is_empty() {
            input.password.clone()
        } else if input.use_detected_password {
            soul.map(|s| s.password.clone()).unwrap_or_default()
        } else if input.keep_existing_password {
            current.password.clone()
        } else {
            String::new()
        };

        match input.mode {
            ConnectionMode::Server => {
                let raw_server = input.server.trim();
                if raw_server.is_empty() {
                    return Err("Please enter the SQL Server host, IP, or instance.".to_string());
                }
                let (host, parsed_instance, parsed_port) = split_server(raw_server);
                let instance = input
                    .instance
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
                    .or(parsed_instance);
                let explicit_port = input.port.or(parsed_port);
                let database = input.database.trim();
                if database.is_empty() {
                    return Err("Please enter the database name.".to_string());
                }
                let username = input.username.trim();
                if username.is_empty() {
                    return Err("Please enter the SQL Server username.".to_string());
                }
                Ok(Self {
                    mode: ConnectionMode::Server,
                    server: host,
                    port: explicit_port.unwrap_or(1433),
                    explicit_port,
                    instance,
                    database: database.to_string(),
                    username: username.to_string(),
                    password: resolved_password,
                    dsn: None,
                    connection_string: None,
                    encrypt: input.encrypt,
                    trust_cert: input.trust_cert,
                })
            }
            ConnectionMode::Dsn => {
                let dsn_name = input
                    .dsn
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| "Please select or enter an ODBC DSN name.".to_string())?;
                let dsn_values = read_dsn(dsn_name);
                if dsn_values.is_empty() {
                    return Err(format!(
                        "ODBC DSN \"{dsn_name}\" was not found in Windows ODBC settings."
                    ));
                }
                let server_raw = first_non_empty(&dsn_values, &["server", "address"])
                    .ok_or_else(|| {
                        format!("ODBC DSN \"{dsn_name}\" does not specify a SQL Server.")
                    })?;
                let (host, instance, parsed_port) = split_server(&server_raw);
                let database = {
                    let typed = input.database.trim();
                    if !typed.is_empty() {
                        typed.to_string()
                    } else {
                        dsn_values
                            .get("database")
                            .filter(|v| !v.trim().is_empty())
                            .cloned()
                            .unwrap_or_else(|| "SOUL30New1".to_string())
                    }
                };
                let username = {
                    let typed = input.username.trim();
                    if !typed.is_empty() {
                        typed.to_string()
                    } else {
                        first_non_empty(&dsn_values, &["uid", "lastuser"])
                            .unwrap_or_else(|| "sa".to_string())
                    }
                };
                let password = if !resolved_password.is_empty() {
                    resolved_password
                } else {
                    dsn_values.get("pwd").cloned().unwrap_or_default()
                };
                Ok(Self {
                    mode: ConnectionMode::Dsn,
                    server: host,
                    port: parsed_port.unwrap_or(1433),
                    explicit_port: parsed_port,
                    instance,
                    database,
                    username,
                    password,
                    dsn: Some(dsn_name.to_string()),
                    connection_string: None,
                    encrypt: input.encrypt,
                    trust_cert: input.trust_cert,
                })
            }
            ConnectionMode::ConnectionString => {
                let raw_cs = input
                    .connection_string
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| "Please enter a connection string.".to_string())?;
                let parsed = parse_connection_string(raw_cs);
                let dsn = parsed.get("dsn").filter(|v| !v.trim().is_empty()).cloned();
                let dsn_values = dsn.as_deref().map(read_dsn).unwrap_or_default();

                let server_raw = first_non_empty(
                    &parsed,
                    &["server", "data source", "addr", "address", "network address"],
                )
                .or_else(|| first_non_empty(&dsn_values, &["server", "address"]))
                .ok_or_else(|| {
                    "Connection string must include Server, Data Source, or a valid DSN."
                        .to_string()
                })?;

                let (host, instance, parsed_port) = split_server(&server_raw);
                let explicit_port = parsed_port.or_else(|| {
                    parsed
                        .get("port")
                        .and_then(|v| v.trim().parse::<u16>().ok())
                });

                let database = first_non_empty(&parsed, &["database", "initial catalog"])
                    .or_else(|| dsn_values.get("database").cloned())
                    .unwrap_or_else(|| "SOUL30New1".to_string());
                let username = first_non_empty(&parsed, &["uid", "user id", "user", "username"])
                    .or_else(|| first_non_empty(&dsn_values, &["uid", "lastuser"]))
                    .unwrap_or_else(|| "sa".to_string());
                let password = first_non_empty(&parsed, &["pwd", "password"])
                    .or_else(|| dsn_values.get("pwd").cloned())
                    .unwrap_or(resolved_password);

                let encrypt = match parsed
                    .get("encrypt")
                    .map(|v| v.trim().to_lowercase())
                    .as_deref()
                {
                    Some("yes" | "true" | "1" | "mandatory" | "strict") => EncryptMode::Required,
                    Some("optional") => EncryptMode::Optional,
                    Some("no" | "false" | "0") => EncryptMode::Off,
                    _ => input.encrypt,
                };
                let trust_cert = match parsed
                    .get("trustservercertificate")
                    .map(|v| v.trim().to_lowercase())
                    .as_deref()
                {
                    Some("no" | "false" | "0") => false,
                    Some("yes" | "true" | "1") => true,
                    _ => input.trust_cert,
                };

                Ok(Self {
                    mode: ConnectionMode::Server,
                    server: host,
                    port: explicit_port.unwrap_or(1433),
                    explicit_port,
                    instance,
                    database,
                    username,
                    password,
                    dsn,
                    connection_string: None,
                    encrypt,
                    trust_cert,
                })
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn split_server_handles_instances_and_ports() {
        assert_eq!(
            split_server(r".\SQLEXPRESS"),
            ("localhost".into(), Some("SQLEXPRESS".into()), None)
        );
        assert_eq!(
            split_server("tcp:192.168.1.10,1433"),
            ("192.168.1.10".into(), None, Some(1433))
        );
        assert_eq!(
            split_server(r"LIBSERVER\SOULDB,14330"),
            ("LIBSERVER".into(), Some("SOULDB".into()), Some(14330))
        );
    }

    #[test]
    fn connection_string_supports_odbc_and_adonet_keys() {
        let base = Settings::load_startup().settings;
        let input = SetupInput {
            mode: ConnectionMode::ConnectionString,
            server: String::new(),
            port: None,
            instance: None,
            database: String::new(),
            username: String::new(),
            password: String::new(),
            keep_existing_password: false,
            use_detected_password: false,
            dsn: None,
            connection_string: Some(
                "Data Source=10.0.0.5,1435;Initial Catalog=SOUL30;User ID=sa;Password=secret;Encrypt=yes;TrustServerCertificate=false;"
                    .to_string(),
            ),
            encrypt: EncryptMode::Off,
            trust_cert: true,
        };
        let resolved = Settings::from_setup_input(&input, &base, None).unwrap();
        assert_eq!(resolved.server, "10.0.0.5");
        assert_eq!(resolved.explicit_port, Some(1435));
        assert_eq!(resolved.database, "SOUL30");
        assert_eq!(resolved.username, "sa");
        assert_eq!(resolved.password, "secret");
        assert_eq!(resolved.encrypt, EncryptMode::Required);
        assert!(!resolved.trust_cert);
    }

    #[test]
    fn server_mode_keeps_existing_password_only_when_requested() {
        let mut current = Settings::load_startup().settings;
        current.password = "existing-pass".to_string();

        let input = SetupInput {
            mode: ConnectionMode::Server,
            server: "127.0.0.1".to_string(),
            port: Some(1433),
            instance: None,
            database: "SOUL30New1".to_string(),
            username: "sa".to_string(),
            password: String::new(),
            keep_existing_password: true,
            use_detected_password: false,
            dsn: None,
            connection_string: None,
            encrypt: EncryptMode::Off,
            trust_cert: true,
        };
        let resolved = Settings::from_setup_input(&input, &current, None).unwrap();
        assert_eq!(resolved.password, "existing-pass");
    }
}
