"""Avviso per email alla fine delle pipeline: stato del server di posta (in sola lettura: si configura da file o da
server.env, mai dall'interfaccia) ed email di prova (services/notify.py)."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..core.container import Core
from .deps import get_core

router = APIRouter(prefix="/api/notify", tags=["Notifications"])


class TestIn(BaseModel):
    to: str = Field(..., max_length=254)


@router.get("")
def notify_status(core: Core = Depends(get_core)) -> dict:
    """Mail server configuration, read only (without the password: only whether it is set)."""
    return core.notify.status()


@router.post("/test")
def send_test(body: TestIn, core: Core = Depends(get_core)) -> dict:
    """Immediately sends a test email to the given recipient: at most one every 30 s and five per hour for the whole
    server, otherwise 429 `rate_limited` with the wait (services/notify.py)."""
    return core.notify.send_test(body.to)
