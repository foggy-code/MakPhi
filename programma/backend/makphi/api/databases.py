"""Database locali: stato, aggiornamento di pdbaa, indice MMseqs2, UniClust30 per QMEAN."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from ..core.container import Core
from .deps import get_core

router = APIRouter(prefix="/api/databases", tags=["Database"])


@router.get("")
def databases_status(core: Core = Depends(get_core)) -> dict:
    return core.databases.status()


@router.post("/pdbaa/update")
def update_pdbaa(core: Core = Depends(get_core)) -> dict:
    return core.jobs.submit("db_update_pdbaa", {}, title="Update of the pdbaa database (NCBI)")


@router.post("/mmseqs/build")
def build_mmseqs(index: bool = True, core: Core = Depends(get_core)) -> dict:
    """MMseqs2 database from pdbaa (in the data folder) and, if requested, fast index on this computer."""
    return core.jobs.submit("db_build_mmseqs", {"index": index}, title="MMseqs2 database from pdbaa")


class ConvertIn(BaseModel):
    database: str = Field(..., min_length=1, max_length=300)


@router.post("/uniclust/convert")
def convert_uniclust(body: ConvertIn, core: Core = Depends(get_core)) -> dict:
    """Converts a UniClust30 database in HH-suite 2 format for HH-suite 3 (it recreates the cs219, only once)."""
    return core.jobs.submit("db_convert_uniclust", {"database": body.database},
                            title=f"Conversion of {body.database.rsplit('/', 1)[-1]} for HH-suite 3")


class LocalCopyIn(BaseModel):
    database: str = Field(..., min_length=1, max_length=300)
    action: Literal["copy", "remove"] = "copy"


@router.post("/uniclust/local")
def local_uniclust(body: LocalCopyIn, core: Core = Depends(get_core)) -> dict:
    """Copies the indexes and cs219 of a UniClust30 database to this computer (much faster HHblits with
    Docker Desktop), or deletes the copy."""
    name = body.database.rsplit("/", 1)[-1]
    title = (f"Local copy of the indexes of {name}" if body.action == "copy"
             else f"Removal of the local copy of {name}")
    return core.jobs.submit("db_local_uniclust", {"database": body.database, "action": body.action}, title=title)


@router.post("/mmseqs/index")
def index_mmseqs(core: Core = Depends(get_core)) -> dict:
    """Only the local fast index (e.g. after moving the USB drive to another computer)."""
    return core.jobs.submit("db_index_mmseqs", {}, title="Fast MMseqs2 index on this computer")
