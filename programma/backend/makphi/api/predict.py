"""Confronto con un predittore esterno di struttura (F9.3): avvio del job `predict` e ricerca del più recente.

Il risultato è quello del job (`GET /api/jobs/{id}`): predizione salvata tra i file, confronto con il modello nel
formato dell'allineamento strutturale (per il componente StructuralComparison) ed esito motivato. Il consenso e il
report lo includono con `predict_job` (rotte del consenso e del report in api/jobs.py).
"""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from ..core.container import Core
from ..services.predict import KIND, PredictService
from .compute import SeqIn, StructureSource, _label, _project
from .deps import get_core

router = APIRouter(prefix="/api", tags=["External prediction"])


class PredictIn(BaseModel):
    project_id: Optional[str] = None
    predictor: Literal["esmfold", "alphafold"] = Field(
        "esmfold", description="esmfold = ESMFold service (the sequence leaves the computer, the esmfold_remote "
                               "consent is required); alphafold = AlphaFold DB model for the accession (only the "
                               "accession is sent)")
    source: Optional[StructureSource] = Field(None, description="Model to compare with the prediction")
    chain: Optional[str] = Field(None, max_length=4, description="Chain of the model; empty = the first")
    sequence: Optional[SeqIn] = Field(None, description="Sequence to predict; empty = that of the chain of the model")
    accession: Optional[str] = Field(None, max_length=40, description="alphafold only: UniProt accession or "
                                                                      "AF-<ACC>-F<n>")


def _service(core: Core) -> PredictService:
    return PredictService(core.jobs, core.compute)


@router.post("/predict")
def submit_predict(body: PredictIn, core: Core = Depends(get_core)) -> dict:
    """`predict` job: errors immediately, before the queue (consent to send, sequence, structure, accession)."""
    params = body.model_dump()
    req = _service(core).request(params, core.settings.get())
    what = "ESMFold prediction" if body.predictor == "esmfold" else f"AlphaFold DB model {req['accession']}"
    subject = _label(body.source) if body.source else req["name"]
    return core.jobs.submit(KIND, params, project_id=_project(core, body.project_id),
                            title=f"{what} · {subject}" + (" (comparison)" if body.source else ""))


@router.get("/predict/latest")
def latest_prediction(type: Literal["template", "job", "upload"] = Query(..., description="Source type"),
                      id: Optional[str] = Query(None, max_length=200), job_id: Optional[str] = Query(None, max_length=64),
                      file: Optional[str] = Query(None, max_length=500), core: Core = Depends(get_core)) -> dict:
    """Most recent completed comparison with a prediction on the structure (null if there is none) and the one in
    progress, like `/api/analysis/latest`."""
    return _service(core).lookup({"type": type, "id": id, "job_id": job_id, "file": file})
