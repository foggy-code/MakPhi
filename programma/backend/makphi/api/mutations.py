"""Mutagenesi in silico e scansione di alanina (F9.2): avvio dei job `mutate` e `alascan`, varianti di UniProt,
cronologia per struttura.

I risultati sono quelli dei job (`GET /api/jobs/{id}`); i modelli (selvatico ottimizzato e mutante) sono file del job
con il loro rapporto di qualità (`/api/jobs/{id}/quality/<file>`) e il report HTML del mutante
(`/api/jobs/{id}/report/<mutante>`, sezione Mutagenesi; per la scansione `/api/jobs/{id}/report`).
"""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from ..core.container import Core
from ..domain import mutations as domain
from ..services.mutations import ALASCAN, MUTATE, MutationService
from .compute import StructureSource, _label, _project
from .deps import get_core

router = APIRouter(prefix="/api", tags=["Mutagenesis"])


class MutateIn(BaseModel):
    project_id: Optional[str] = None
    source: StructureSource
    mutations: str = Field(..., max_length=2000, description="Notation A:K48R; several mutations separated by commas")
    energy: bool = Field(False, description="Energy difference with OpenMM (minimization of wild type, mutant and "
                                            "reference tripeptides)")
    seed: int = Field(domain.SEED, ge=-50000, le=-2, description="MODELLER seed of the first model")


class ScanSelection(BaseModel):
    mode: Literal["residues", "interface", "pocket"] = "residues"
    residues: str = Field("", max_length=4000, description="mode=residues only: A:30, A:43, A:45-48")
    chain: Optional[str] = Field(None, max_length=4, description="mode=interface only: interface residues of this "
                                                                 "chain (empty = all)")
    pocket_job: Optional[str] = Field(None, max_length=64, description="mode=pocket only: completed `pockets` job")
    pocket: Optional[int] = Field(None, ge=1, description="mode=pocket only: number of the fpocket pocket")


class AlaScanIn(BaseModel):
    project_id: Optional[str] = None
    source: StructureSource
    selection: ScanSelection
    energy: bool = Field(False, description="Energy difference with OpenMM for each residue (slow)")
    seed: int = Field(domain.SEED, ge=-50000, le=-2)


def _service(core: Core) -> MutationService:
    return MutationService(core.jobs, core.compute)


@router.post("/mutate")
def submit_mutate(body: MutateIn, core: Core = Depends(get_core)) -> dict:
    params = body.model_dump()
    muts = _service(core).validate_mutate(params)  # errori subito, prima della coda
    # forma canonica, con la catena sempre scritta: si rilegge anche su una struttura con una catena senza nome e altre
    params["mutations"] = domain.notation(muts, canonical=True)
    return core.jobs.submit(MUTATE, params, project_id=_project(core, body.project_id),
                            title=f"Mutagenesis · {_label(body.source)} {domain.notation(muts)}"[:200])


@router.post("/alascan")
def submit_alascan(body: AlaScanIn, core: Core = Depends(get_core)) -> dict:
    params = body.model_dump()
    muts, _skipped, selection = _service(core).validate_scan(params)
    return core.jobs.submit(ALASCAN, params, project_id=_project(core, body.project_id),
                            title=f"Alanine scan · {_label(body.source)} ({len(muts)} residues)")


def _source(type: str, id: Optional[str], job_id: Optional[str], file: Optional[str]) -> dict:
    return {"type": type, "id": id, "job_id": job_id, "file": file}


@router.get("/mutations/variants")
def uniprot_variants(accession: str = Query(..., max_length=20, description="UniProtKB accession"),
                     type: Literal["template", "job", "upload"] = Query(..., description="Source type"),
                     id: Optional[str] = Query(None, max_length=200), job_id: Optional[str] = Query(None, max_length=64),
                     file: Optional[str] = Query(None, max_length=500), chain: Optional[str] = Query(None, max_length=4),
                     core: Core = Depends(get_core)) -> dict:
    """Natural and mutagenesis variants from UniProt (7-day cache) mapped onto the numbering of the structure."""
    return _service(core).variants(accession, _source(type, id, job_id, file), chain)


@router.get("/mutations/history")
def mutation_history(type: Literal["template", "job", "upload"] = Query(..., description="Source type"),
                     id: Optional[str] = Query(None, max_length=200), job_id: Optional[str] = Query(None, max_length=64),
                     file: Optional[str] = Query(None, max_length=500), core: Core = Depends(get_core)) -> list[dict]:
    """Mutagenesis and alanine scan jobs on the same structure, most recent first."""
    return _service(core).history(_source(type, id, job_id, file))
