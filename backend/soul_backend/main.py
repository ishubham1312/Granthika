"""SOUL 3.0 clone backend application entry point."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from .cache import clear as clear_read_cache
from .database import close_pool
from .routers import (
    acquisition,
    admin,
    auth,
    catalog,
    circulation,
    circulation_extra,
    dashboard,
    members,
    serials,
)


class WriteCacheInvalidation:
    """Drop cached reference reads after any successful write.

    Implemented as a tiny ASGI middleware so GET requests pay no
    BaseHTTPMiddleware overhead.
    """

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope.get("method") in {"GET", "HEAD", "OPTIONS"}:
            await self.app(scope, receive, send)
            return

        status = 500

        async def send_wrapper(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = int(message.get("status", 500))
            await send(message)

        await self.app(scope, receive, send_wrapper)
        if 200 <= status < 400:
            clear_read_cache()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    close_pool()


app = FastAPI(title="SOUL 3.0 Clone API", version="3.0.4", lifespan=lifespan)

app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)
app.add_middleware(WriteCacheInvalidation)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=86400,
)

for module in (
    auth,
    dashboard,
    members,
    catalog,
    circulation,
    circulation_extra,
    acquisition,
    serials,
    admin,
):
    app.include_router(module.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "version": "3.0.4"}


def run() -> None:
    import uvicorn

    port = int(os.getenv("SOUL_BACKEND_PORT", "8756"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    run()
