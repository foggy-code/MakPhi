"""Analisi strutturale (F7): interazioni, interfacce fra catene e conservazione mappata sulla struttura.

`POST /api/analysis` accoda un job `analysis` (risultato in `GET /api/jobs/{id}`); `GET /api/analysis/latest` dice
quale analisi completata è la più recente per una struttura (la pagina Qualità la mostra, il report la riassume) e
se ce n'è una più recente ancora in coda o in corso (la pagina la segue).
"""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from ..core import cache
from ..core.container import Core
from ..core.errors import AppError
from ..services.analysis import KIND, MAX_MSA_TEXT, AnalysisService
from .compute import StructureSource, _label, _project
from .deps import get_core

router = APIRouter(prefix="/api/analysis", tags=["Structural analysis"])


class MsaIn(BaseModel):
    job_id: Optional[str] = Field(None, max_length=64, description="Completed `align` job (`aligned` rows)")
    text: Optional[str] = Field(None, max_length=MAX_MSA_TEXT,
                                description="Alignment or sequences (FASTA, Clustal, Stockholm, …); sequences of "
                                            "different length are first aligned with the multiple alignment")
    row: Optional[str] = Field(None, max_length=200, description="Row with the sequence of the structure; empty = the "
                                                                 "most similar to each chain")
    tool: Literal["auto", "builtin", "clustalo", "mafft", "muscle"] = "auto"
    use_cache: bool = True


class AnalysisIn(BaseModel):
    project_id: Optional[str] = None
    source: StructureSource
    chains: list[str] = Field([], max_length=64, description="Chains for the conservation; empty = all")
    msa: Optional[MsaIn] = Field(None, description="Multiple alignment for the conservation (optional)")


@router.post("")
def submit_analysis(body: AnalysisIn, core: Core = Depends(get_core)) -> dict:
    params = body.model_dump()
    AnalysisService(core.jobs, core.compute).validate(params)  # errori subito, prima della coda
    return core.jobs.submit(KIND, params, project_id=_project(core, body.project_id),
                            title=f"Structural analysis · {_label(body.source)}")


@router.get("/latest")
def latest_analysis(type: Literal["template", "job", "upload"] = Query(..., description="Source type"),
                    id: Optional[str] = Query(None, max_length=200), job_id: Optional[str] = Query(None, max_length=64),
                    file: Optional[str] = Query(None, max_length=500), core: Core = Depends(get_core)) -> dict:
    """Most recent completed structural analysis on the given structure (null if there is none): same source
    and, if the file still exists, same content. `active_job_id`: analysis of the same source queued or running,
    started after the completed one (null if there is none)."""
    source = {"type": type, "id": id, "job_id": job_id, "file": file}
    try:
        path, _name = core.compute.resolve_structure(source)
        fingerprint: Optional[str] = cache.content_hash(path)
    except (AppError, OSError):
        fingerprint = None
    service = AnalysisService(core.jobs, core.compute)
    job = service.latest(source, fingerprint)
    active = service.active(source)
    if active and job and str(active.get("created_at") or "") < str(job.get("created_at") or ""):
        active = None  # l'analisi completata è stata lanciata dopo: è quella da mostrare
    return {"job_id": job["id"] if job else None, "finished_at": job.get("finished_at") if job else None,
            "active_job_id": active["id"] if active else None}
