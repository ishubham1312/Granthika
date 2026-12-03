use std::env;

/// Connection settings recovered from the installed SOUL client, with the same
/// environment-variable overrides the Python backend accepted.
#[derive(Clone, Debug)]
pub struct Settings {
    pub server: String,
    pub port: u16,
    pub instance: Option<String>,
    pub database: String,
    pub username: String,
    pub password: String,
    pub dsn: Option<String>,
}

#[cfg(windows)]
fn read_registry() -> std::collections::HashMap<String, String> {
    use std::collections::HashMap;
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let mut values = HashMap::new();
    let Ok(root) = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\VB and VBA Program Settings\SOUL")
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
fn read_registry() -> std::collections::HashMap<String, String> {
    std::collections::HashMap::new()
}

#[cfg(windows)]
fn read_dsn(name: &str) -> std::collections::HashMap<String, String> {
    use std::collections::HashMap;
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let mut values = HashMap::new();
    let Ok(key) = RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(format!(r"Software\ODBC\ODBC.INI\{name}"))
    else {
        return values;
    };
    for item in key.enum_values().flatten() {
        values.insert(item.0.to_lowercase(), item.1.to_string());
    }
    values
}

#[cfg(not(windows))]
fn read_dsn(_name: &str) -> std::collections::HashMap<String, String> {
    std::collections::HashMap::new()
}

fn parse_connection_string(cs: &str) -> std::collections::HashMap<String, String> {
    let mut result = std::collections::HashMap::new();
    for part in cs.split(';') {
        if let Some((key, value)) = part.split_once('=') {
            result.insert(key.trim().to_lowercase(), value.trim().to_string());
        }
    }
    result
}

fn split_server(value: &str) -> (String, Option<String>, Option<u16>) {
    let mut server = value.trim().to_string();
    if let Some(rest) = server.strip_prefix("tcp:") {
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
        instance = Some(inst.trim().to_string());
        server = if host.trim().is_empty() || host.trim() == "." {
            "localhost".to_string()
        } else {
            host.trim().to_string()
        };
    }
    (server, instance, port)
}

impl Settings {
    pub fn load() -> Self {
        let reg = read_registry();
        let cs = reg
            .get("Connection String/ConnectionString")
            .cloned()
            .unwrap_or_default();
        let parsed = parse_connection_string(&cs);

        let dsn = env::var("SOUL_DB_DSN")
            .ok()
            .or_else(|| reg.get("ODBC Data Source Name/ODBCDataSourceName").cloned())
            .filter(|v| !v.trim().is_empty());
        let dsn_values = dsn.as_deref().map(read_dsn).unwrap_or_default();

        let mut server = env::var("SOUL_DB_SERVER").ok().filter(|v| !v.trim().is_empty());
        if server.is_none() {
            server = reg
                .get("Server IP/serverip")
                .cloned()
                .or_else(|| parsed.get("server").cloned())
                .or_else(|| dsn_values.get("server").cloned())
                .filter(|v| !v.trim().is_empty());
        }
        let server = server.unwrap_or_else(|| r".\SQLEXPRESS".to_string());
        let (host, instance, port) = split_server(&server);

        let database = env::var("SOUL_DB_NAME")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .or_else(|| parsed.get("database").cloned())
            .or_else(|| dsn_values.get("database").cloned())
            .unwrap_or_else(|| "SOUL30New1".to_string());

        let username = env::var("SOUL_DB_USER")
            .ok()
            .filter(|v| !v.trim().is_empty())
            .or_else(|| reg.get("User Name/UserName").cloned())
            .or_else(|| parsed.get("uid").cloned())
            .or_else(|| dsn_values.get("uid").cloned())
            .unwrap_or_else(|| "sa".to_string());

        let password = env::var("SOUL_DB_PASSWORD")
            .ok()
            .or_else(|| reg.get("Password/Password").cloned())
            .or_else(|| parsed.get("pwd").cloned())
            .or_else(|| dsn_values.get("pwd").cloned())
            .unwrap_or_default();

        Self {
            server: host,
            port: port.unwrap_or(1433),
            instance,
            database,
            username,
            password,
            dsn,
        }
    }
}
