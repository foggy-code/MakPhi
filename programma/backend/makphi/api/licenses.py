"""Licenze dei programmi esterni (MODELLER, ProSA II, PROCHECK)."""

from __future__ import annotations

import anyio.to_thread
from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel

from ..core.container import Core
from .deps import get_core, read_upload

router = APIRouter(prefix="/api/licenses", tags=["Licenses"])


class ModellerKeyIn(BaseModel):
    key: str


@router.get("")
def licenses_status(core: Core = Depends(get_core)) -> dict:
    return core.licenses.status()


@router.put("/modeller")
def set_modeller_key(body: ModellerKeyIn, core: Core = Depends(get_core)) -> dict:
    """Tests the key with MODELLER and saves it only if it is accepted."""
    return core.licenses.set_modeller_key(body.key)


@router.delete("/modeller")
def remove_modeller_key(core: Core = Depends(get_core)) -> dict:
    return core.licenses.remove_modeller_key()


@router.post("/prosa")
async def upload_prosa_license(file: UploadFile = File(...), core: Core = Depends(get_core)) -> dict:
    data = await read_upload(file, limit=64 * 1024)
    # lo stato restituito prova MODELLER con un processo esterno: in un thread, non nel loop
    return await anyio.to_thread.run_sync(core.licenses.set_prosa_license, data)


@router.delete("/prosa")
def remove_prosa_license(core: Core = Depends(get_core)) -> dict:
    return core.licenses.remove_prosa_license()
