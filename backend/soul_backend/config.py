"""Configuration for the SOUL 3.0 clone backend.

The original SOUL client keeps its connection settings in the registry under
HKCU\\Software\\VB and VBA Program Settings\\SOUL.  We read the same values so
the clone talks to exactly the same SQL Server database as the installed
client.  Environment variables can override any value for portable builds.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache

REG_PATH = r"Software\VB and VBA Program Settings\SOUL"


def _read_registry() -> dict[str, str]:
    values: dict[str, str] = {}
    try:
        import winreg

        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, REG_PATH) as key:
            for sub in ("Connection String", "Server IP", "User Name", "Password",
                        "ODBC Data Source Name"):
                try:
                    with winreg.OpenKey(key, sub) as sk:
                        count = winreg.QueryInfoKey(sk)[1]
                        for index in range(count):
                            name, value, _ = winreg.EnumValue(sk, index)
                            values[f"{sub}/{name}"] = str(value)
                except OSError:
                    pass
            # Some installs store values directly under the root key.
            count = winreg.QueryInfoKey(key)[1]
            for index in range(count):
                name, value, _ = winreg.EnumValue(key, index)
                values.setdefault(name, str(value))
    except Exception:
        pass
    return values


def _parse_connection_string(cs: str) -> dict[str, str]:
    result: dict[str, str] = {}
    for part in cs.split(";"):
        if "=" in part:
            k, v = part.split("=", 1)
            result[k.strip().lower()] = v.strip()
    return result


@dataclass(frozen=True)
class Settings:
    server: str
    database: str
    username: str
    password: str
    driver: str
    dsn: str | None

    @property
    def connection_string(self) -> str:
        if self.driver:
            return (
                f"DRIVER={{{self.driver}}};SERVER={self.server};DATABASE={self.database};"
                f"UID={self.username};PWD={self.password};TrustServerCertificate=yes;"
            )
        if self.dsn:
            return f"DSN={self.dsn};UID={self.username};PWD={self.password};DATABASE={self.database};"
        return (
            f"DRIVER={{SQL Server}};SERVER={self.server};DATABASE={self.database};"
            f"UID={self.username};PWD={self.password};"
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    reg = _read_registry()
    cs = reg.get("Connection String/ConnectionString", "")
    parsed = _parse_connection_string(cs)

    server = os.getenv("SOUL_DB_SERVER") or reg.get("Server IP/serverip") or parsed.get("server") or ""
    if not server:
        # The original client falls back to a local SQL Express instance.
        server = r".\SQLEXPRESS"
    database = os.getenv("SOUL_DB_NAME") or parsed.get("database") or "SOUL30New1"
    username = os.getenv("SOUL_DB_USER") or reg.get("User Name/UserName") or parsed.get("uid") or "sa"
    password = os.getenv("SOUL_DB_PASSWORD") or reg.get("Password/Password") or parsed.get("pwd") or ""
    dsn = os.getenv("SOUL_DB_DSN") or reg.get("ODBC Data Source Name/ODBCDataSourceName") or None

    driver = os.getenv("SOUL_DB_DRIVER", "").strip()
    if not driver:
        # Prefer a modern driver when present.  The fallback works on stock
        # Windows installations (and is what the original application uses).
        installed = []
        try:
            installed = [d.upper() for d in __import__("pyodbc").drivers()]
        except Exception:
            pass
        for candidate in ("ODBC Driver 18 for SQL Server", "ODBC Driver 17 for SQL Server",
                          "ODBC Driver 13 for SQL Server", "SQL Server Native Client 11.0"):
            if not installed or candidate.upper() in installed:
                driver = candidate
                break
        if not driver:
            driver = "SQL Server"

    return Settings(server=server, database=database, username=username,
                    password=password, driver=driver, dsn=dsn)


settings = get_settings()
