"""Small in-process TTL cache for read-heavy reference data.

Only stable lookups (templates, master lists, library details) are cached.
Dynamic transaction lists and dashboard counters are always read live.  Any
successful write through the API clears the whole cache, so locally edited
master data is never shown stale to the same client.
"""
from __future__ import annotations

import threading
import time
from typing import Any, Callable, Hashable

MAX_ENTRIES = 256

_lock = threading.RLock()
_store: dict[Hashable, tuple[float, Any]] = {}
_key_locks: dict[Hashable, threading.Lock] = {}
_key_locks_guard = threading.Lock()


class _Miss:
    __slots__ = ()


MISS = _Miss()


def get(key: Hashable) -> Any:
    with _lock:
        item = _store.get(key)
        if item is None:
            return MISS
        expires, value = item
        if expires <= time.monotonic():
            _store.pop(key, None)
            return MISS
        return value


def set(key: Hashable, value: Any, ttl: float) -> Any:
    if ttl <= 0:
        return value
    now = time.monotonic()
    with _lock:
        if len(_store) >= MAX_ENTRIES:
            for stale in [k for k, (exp, _) in _store.items() if exp <= now]:
                _store.pop(stale, None)
            if len(_store) >= MAX_ENTRIES:
                _store.pop(next(iter(_store)), None)
        _store[key] = (now + ttl, value)
    return value


def get_or_set(key: Hashable, ttl: float, loader: Callable[[], Any]) -> Any:
    value = get(key)
    if value is not MISS:
        return value
    # Collapse concurrent cold misses for the same key into one database load.
    with _key_locks_guard:
        key_lock = _key_locks.setdefault(key, threading.Lock())
    with key_lock:
        value = get(key)
        if value is not MISS:
            return value
        return set(key, loader(), ttl)


def clear(prefix: str | None = None) -> None:
    with _lock:
        if not prefix:
            _store.clear()
            return
        for key in [k for k in _store if isinstance(k, str) and k.startswith(prefix)]:
            _store.pop(key, None)
