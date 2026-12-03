"""Thin ADO/ODBC access layer mirroring SOULClsLib.DBConnect.

A small connection pool keeps the SQL Server login/ODBC handshake out of the
request path.  Connections are checked out exclusively, any open transaction is
rolled back when they are returned, and broken connections are discarded rather
than handed to the next request.
"""
from __future__ import annotations

import atexit
import base64
import datetime as _dt
import decimal
import os
import queue
import threading
from contextlib import contextmanager
from typing import Any, Iterable

import pyodbc

from .config import settings

_POOL_SIZE = max(1, int(os.getenv("SOUL_DB_POOL_SIZE", "8")))
_POOL_WAIT = max(1.0, float(os.getenv("SOUL_DB_POOL_WAIT", "20")))
_QUERY_TIMEOUT = max(1, int(os.getenv("SOUL_DB_QUERY_TIMEOUT", "120")))


def connect() -> pyodbc.Connection:
    conn = pyodbc.connect(settings.connection_string, timeout=20, autocommit=False)
    try:
        conn.timeout = _QUERY_TIMEOUT
    except Exception:
        pass
    return conn


class _ConnectionPool:
    """Bounded LIFO pool of pyodbc connections."""

    def __init__(self, size: int) -> None:
        self.size = size
        self._free: queue.LifoQueue[pyodbc.Connection] = queue.LifoQueue(maxsize=size)
        self._created = 0
        self._lock = threading.Lock()
        self._closed = False

    def acquire(self) -> pyodbc.Connection:
        try:
            conn = self._free.get_nowait()
        except queue.Empty:
            with self._lock:
                if self._created < self.size:
                    self._created += 1
                    try:
                        return connect()
                    except Exception:
                        self._created -= 1
                        raise
            try:
                return self._free.get(timeout=_POOL_WAIT)
            except queue.Empty as exc:
                raise RuntimeError(
                    "Timed out waiting for a database connection."
                ) from exc
        if self._closed:
            try:
                conn.close()
            except Exception:
                pass
            raise RuntimeError("Database pool is closed.")
        return conn

    def release(self, conn: pyodbc.Connection) -> None:
        broken = self._closed
        if not broken:
            try:
                conn.rollback()
            except Exception:
                broken = True
        if broken:
            try:
                conn.close()
            except Exception:
                pass
            with self._lock:
                self._created = max(0, self._created - 1)
            return
        try:
            self._free.put_nowait(conn)
        except queue.Full:
            try:
                conn.close()
            except Exception:
                pass
            with self._lock:
                self._created = max(0, self._created - 1)

    def close(self) -> None:
        self._closed = True
        while True:
            try:
                conn = self._free.get_nowait()
            except queue.Empty:
                break
            try:
                conn.close()
            except Exception:
                pass
        with self._lock:
            self._created = 0

    def status(self) -> dict[str, int]:
        return {
            "size": self.size,
            "created": self._created,
            "idle": self._free.qsize(),
        }


_pool = _ConnectionPool(_POOL_SIZE)


@contextmanager
def db():
    conn = _pool.acquire()
    try:
        yield conn
    finally:
        _pool.release(conn)


def pool_status() -> dict[str, int]:
    return _pool.status()


def close_pool() -> None:
    _pool.close()


atexit.register(close_pool)


def _clean(value: Any) -> Any:
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (_dt.datetime, _dt.date, _dt.time)):
        return value.isoformat(sep=" ") if isinstance(value, _dt.datetime) else value.isoformat()
    if isinstance(value, (bytes, bytearray, memoryview)):
        return base64.b64encode(bytes(value)).decode("ascii")
    return value


def row_to_dict(cursor: pyodbc.Cursor, row: pyodbc.Row) -> dict[str, Any]:
    return {d[0]: _clean(v) for d, v in zip(cursor.description, row)}


def fetchall(conn: pyodbc.Connection, sql: str, params: Iterable[Any] = ()) -> list[dict[str, Any]]:
    cur = conn.cursor()
    try:
        cur.execute(sql, tuple(params))
        if cur.description is None:
            return []
        return [row_to_dict(cur, row) for row in cur.fetchall()]
    finally:
        cur.close()


def fetchone(conn: pyodbc.Connection, sql: str, params: Iterable[Any] = ()) -> dict[str, Any] | None:
    cur = conn.cursor()
    try:
        cur.execute(sql, tuple(params))
        if cur.description is None:
            return None
        row = cur.fetchone()
        return row_to_dict(cur, row) if row is not None else None
    finally:
        cur.close()


def scalar(conn: pyodbc.Connection, sql: str, params: Iterable[Any] = (), default: Any = None) -> Any:
    cur = conn.cursor()
    try:
        cur.execute(sql, tuple(params))
        row = cur.fetchone()
        if row is None:
            return default
        value = row[0]
        return default if value is None else _clean(value)
    finally:
        cur.close()


def execute(conn: pyodbc.Connection, sql: str, params: Iterable[Any] = ()) -> int:
    cur = conn.cursor()
    try:
        cur.execute(sql, tuple(params))
        return cur.rowcount
    finally:
        cur.close()


def execute_many(conn: pyodbc.Connection, statements: list[tuple[str, Iterable[Any]]]) -> None:
    cur = conn.cursor()
    try:
        for sql, params in statements:
            cur.execute(sql, tuple(params))
    finally:
        cur.close()


def next_value(conn: pyodbc.Connection, sql: str, params: Iterable[Any] = (), start: int = 1) -> int:
    value = scalar(conn, sql, params)
    return int(value) + 1 if value is not None else start
