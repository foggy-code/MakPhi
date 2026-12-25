"""Avvio dei calcoli: ricerca template, allineamenti, MODELLER, qualità, QMEAN, pipeline."""

from __future__ import annotations

from pathlib import Path
from typing import Literal, Optional

import anyio.to_thread
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile
from fastapi.responses import PlainTextResponse, Response
from pydantic import BaseModel, Field

from ..core.container import Core
from ..core.errors import AppError
from ..services.pipeline import public_job
from ..services.structure_tools import StructureToolsService
from .deps import get_core, read_upload

router = APIRouter(prefix="/api", tags=["Computations"])


class SeqIn(BaseModel):
    name: str = "target"
    sequence: str


class TemplateRef(BaseModel):
    id: str
    chains: list[str] = []
    hetatm: bool = False


class StructureSource(BaseModel):
    type: Literal["template", "job", "upload"]
    id: Optional[str] = None
    job_id: Optional[str] = None
    file: Optional[str] = None
    chain: Optional[str] = None


class SearchIn(BaseModel):
    project_id: Optional[str] = None
    query: SeqIn
    engine: Literal["rcsb", "ncbi", "local", "mmseqs", "alphafold"] = "rcsb"
    evalue: float = Field(10.0, gt=0, le=1000)
    max_hits: int = Field(50, ge=1, le=500)
    taxid: str = ""
    use_cache: bool = Field(True, description="False = recompute ignoring the computation cache (and update it)")
    uniprot: str = Field("", max_length=20, description="alphafold engine only: UniProt accession of the sequence; "
                                                        "empty = most similar proteins from NCBI BLAST on Swiss-Prot")


class AlignIn(BaseModel):
    project_id: Optional[str] = None
    mode: Literal["pairwise", "multiple", "structural"] = "pairwise"
    records: list[SeqIn] = []
    structures: list[StructureSource] = []
    kind: Literal["protein", "nucleic"] = "protein"
    algorithm: Literal["global", "local"] = "global"
    matrix: str = ""
    gap_open: float = Field(10.0, ge=0, le=100)
    gap_extend: float = Field(0.5, ge=0, le=100)
    tool: Literal["auto", "builtin", "clustalo", "mafft", "muscle", "tmalign", "usalign"] = "auto"
    use_cache: bool = Field(True, description="Multiple and structural only: False = recompute ignoring the "
                                              "computation cache (and update it)")


class ComplexChainIn(BaseModel):
    template_chain: str = Field(..., max_length=4, description="Template chain that models this chain")
    sequence: str = Field("", max_length=20_000)
    name: str = Field("", max_length=200)
    same_as: Optional[str] = Field(None, max_length=4, description="Same sequence as the given chain (of the "
                                                                   "template): homo-oligomers")


class ComplexIn(BaseModel):
    """Target with several chains (F5.3): for each template chain the target sequence, in order."""
    name: str = Field("complex", max_length=200)
    # limiti (2–12 catene, residui totali) con messaggi chiari in domain/complexes.parse_target
    chains: list[ComplexChainIn] = Field(..., max_length=64)


class Align2dIn(BaseModel):
    project_id: Optional[str] = None
    target: Optional[SeqIn] = None
    templates: list[TemplateRef]
    complex: Optional[ComplexIn] = None


class ModelIn(BaseModel):
    project_id: Optional[str] = None
    target: Optional[SeqIn] = None
    alignment: Optional[str] = None
    templates: list[TemplateRef]
    options: dict = {}
    quality: Literal["best", "all", "none"] = "best"
    extended_quality: bool = False
    qmean: bool = Field(False, description="QMEAN on the best model, queued when the modeling is completed")
    complex: Optional[ComplexIn] = Field(None, description="Complex mode: one template, one sequence per chain")


class LoopIn(BaseModel):
    project_id: Optional[str] = None
    source: StructureSource
    chain: str = "A"
    start: int
    end: int
    models: int = Field(4, ge=1, le=50)
    level: Literal["very_fast", "fast", "slow"] = "fast"


class QualityIn(BaseModel):
    project_id: Optional[str] = None
    source: StructureSource
    dope: bool = True
    procheck: bool = True
    prosa: bool = True


class QmeanIn(BaseModel):
    project_id: Optional[str] = None
    source: StructureSource
    mode: Optional[Literal["auto", "local", "remote"]] = None
    method: Literal["auto", "QMEAN", "QMEANDisCo"] = "auto"
    fallback: Optional[bool] = Field(None, description="Fallback to SWISS-MODEL; empty = as in Settings")
    database: Optional[str] = Field(None, max_length=300, description="UniClust30/UniRef30 version")


class PipelineIn(BaseModel):
    project_id: Optional[str] = None
    name: str = ""
    fasta: str = ""
    records: list[SeqIn] = []
    template_mode: Literal["auto", "fixed", "multi"] = Field(
        "auto", description="auto = the best template of the search; fixed = chosen templates; multi = up to "
                            "max_templates complementary templates of the search")
    max_templates: int = Field(3, ge=2, le=5, description="multi mode only: maximum templates per sequence")
    templates: list[TemplateRef] = []
    fixed_combination: Literal["combined", "each"] = Field(
        "combined", description="Fixed templates only: combined = one model per sequence with all the templates; each "
                                "= one model for each sequence × template pair (M × N)")
    engine: Literal["rcsb", "ncbi", "local", "mmseqs", "alphafold"] = "rcsb"
    evalue: float = Field(1e-3, gt=0, le=100)
    twilight: dict = {"filter": False, "identity": 25.0, "coverage": 40.0}
    options: dict = {"models": 3, "refinement": "fast"}
    quality: bool = True
    extended_quality: bool = False
    qmean: bool = Field(False, description="QMEAN on the best model of each sequence, queued when the pipeline is "
                                           "completed")
    qmean_scope: Literal["best", "all"] = Field(
        "best", description="Sequences × templates pipelines with QMEAN only: best = the best model of each sequence; "
                            "all = all the pairs (the best ones first)")
    parallel: int = Field(2, ge=1, le=256)
    notify_email: str = Field("", max_length=254, description="Address to which a notice is sent at the end (without "
                                                              "results); empty = no notice")
    use_cache: bool = Field(True, description="Template search: False = recompute ignoring the computation cache (and "
                                              "update it)")


def _project(core: Core, project_id: Optional[str]) -> Optional[str]:
    if project_id:
        core.projects.get(project_id)
        core.projects.touch(project_id)
    return project_id


@router.post("/search")
def submit_search(body: SearchIn, core: Core = Depends(get_core)) -> dict:
    params = body.model_dump()
    if body.engine == "alphafold" and body.uniprot.strip():
        from ..engines import remote

        params["uniprot"] = remote.validate_uniprot_accession(body.uniprot)  # errore subito, prima della coda
    else:
        params["uniprot"] = ""
    label = "AlphaFold DB" if body.engine == "alphafold" else body.engine.upper()
    title = f"Template search ({label}) · {body.query.name}"
    return core.jobs.submit("search", params, project_id=_project(core, body.project_id), title=title)


@router.post("/align")
def submit_align(body: AlignIn, core: Core = Depends(get_core)) -> dict:
    if body.mode == "structural":
        names = " vs ".join((s.id or s.file or "?") + (f":{s.chain}" if s.chain else "") for s in body.structures)
        title = f"Structural alignment · {names}"
    else:
        title = f"{'Multiple' if body.mode == 'multiple' else 'Pairwise'} alignment · {len(body.records)} sequences"
    return core.jobs.submit("align", body.model_dump(), project_id=_project(core, body.project_id), title=title)


def _complex(body: ModelIn | Align2dIn) -> Optional[str]:
    """Validazione immediata del complesso (catene, sequenze, limiti, un solo template): etichetta per il titolo del
    job, es. "ubd (2 catene)"."""
    if body.complex is None:
        return None
    from ..domain import complexes
    from ..services.compute import complex_templates

    target = complexes.parse_target(body.complex.model_dump())
    complex_templates(target, [t.model_dump() for t in body.templates])
    return f"{target['name']} ({len(target['chains'])} chains)"


@router.post("/align2d")
def submit_align2d(body: Align2dIn, core: Core = Depends(get_core)) -> dict:
    label = _complex(body)
    if label is None and not (body.target and body.target.sequence):
        raise AppError("Specify the target sequence.", code="target_required")
    title = f"MODELLER alignment · {label or body.target.name} on {', '.join(t.id for t in body.templates)}"
    return core.jobs.submit("align2d", body.model_dump(), project_id=_project(core, body.project_id), title=title)


@router.post("/model")
def submit_model(body: ModelIn, core: Core = Depends(get_core)) -> dict:
    label = _complex(body)
    if label is None and not body.alignment and not (body.target and body.target.sequence):
        raise AppError("Specify a target sequence or a PIR alignment.", code="target_required")
    from ..engines import modeller

    modeller.parse_options(body.options)  # errori di validazione immediati, prima di accodare il job
    target = label or (body.target.name if body.target else "PIR")
    title = f"Model {target} · {', '.join(t.id for t in body.templates)}"
    return core.jobs.submit("model", body.model_dump(), project_id=_project(core, body.project_id), title=title)


@router.post("/model/loop")
def submit_loop(body: LoopIn, core: Core = Depends(get_core)) -> dict:
    title = f"Loop refinement {body.start}-{body.end}:{body.chain}"
    return core.jobs.submit("loop", body.model_dump(), project_id=_project(core, body.project_id), title=title)


def _label(source: StructureSource) -> str:
    return source.id or (Path(source.file).name if source.file else "structure")


@router.post("/quality")
def submit_quality(body: QualityIn, core: Core = Depends(get_core)) -> dict:
    core.compute.resolve_structure(body.source.model_dump())
    return core.jobs.submit("quality", body.model_dump(), project_id=_project(core, body.project_id),
                            title=f"Quality · {_label(body.source)}")


@router.post("/quality/upload")
async def upload_for_quality(file: UploadFile = File(...), project_id: Optional[str] = Form(None),
                             dope: bool = Form(True), procheck: bool = Form(True), prosa: bool = Form(True),
                             core: Core = Depends(get_core)) -> dict:
    from .files import store_structure

    data = await read_upload(file)

    def submit() -> dict:  # lettura della struttura e scritture su disco e database: in un thread, fuori dal loop
        stored = store_structure(core, file.filename or "", data)
        params = {"project_id": project_id, "source": stored["source"], "dope": dope, "procheck": procheck,
                  "prosa": prosa}
        return core.jobs.submit("quality", params, project_id=_project(core, project_id),
                                title=f"Quality · {stored['label']}")

    return await anyio.to_thread.run_sync(submit)


@router.post("/qmean")
def submit_qmean(body: QmeanIn, core: Core = Depends(get_core)) -> dict:
    core.compute.resolve_structure(body.source.model_dump())
    return core.jobs.submit("qmean", body.model_dump(), project_id=_project(core, body.project_id),
                            title=f"QMEAN · {_label(body.source)}")


@router.get("/qmean/latest")
def latest_qmean(type: Literal["template", "job", "upload"] = Query(..., description="Source type"),
                 id: Optional[str] = Query(None, max_length=200), job_id: Optional[str] = Query(None, max_length=64),
                 file: Optional[str] = Query(None, max_length=500), core: Core = Depends(get_core)) -> dict:
    """Most recent completed QMEAN on the structure (null if there is none) and the one queued or running, like
    `/api/analysis/latest`: the Quality page also finds the automatic QMEAN of modeling and pipelines."""
    source = {"type": type, "id": id, "job_id": job_id, "file": file}
    return StructureToolsService(core.jobs, core.compute).lookup("qmean", source)


@router.post("/pipeline")
def submit_pipeline(body: PipelineIn, core: Core = Depends(get_core)) -> dict:
    params = body.model_dump()
    if params["notify_email"].strip():  # server di posta configurato e indirizzo valido, prima della coda
        params["notify_email"] = core.notify.check_recipient(params["notify_email"])
    return public_job(core.pipeline.submit(params, _project(core, body.project_id)))


@router.get("/pipeline/{job_id}/items")
def pipeline_items(job_id: str, page: int = 1, size: int = 25, status: Optional[str] = None, sort: str = "idx",
                   direction: str = "asc", q: str = "", sequence: Optional[int] = Query(None, ge=0),
                   template: Optional[int] = Query(None, ge=0), best: bool = False,
                   core: Core = Depends(get_core)) -> dict:
    """`sequence`, `template` and `best` (only the best of each sequence) apply to M × N pipelines."""
    return core.pipeline.items(job_id, page=page, size=size, status=status, sort=sort, direction=direction,
                               search_text=q, sequence=sequence, template=template, best_only=best)


@router.get("/pipeline/{job_id}/matrix")
def pipeline_matrix(job_id: str, page: Optional[int] = Query(None, ge=1, description="Page of sequences; empty = the "
                                                                                     "whole matrix"),
                    size: int = Query(50, ge=1, le=500, description="Sequences per page"),
                    core: Core = Depends(get_core)) -> dict:
    """M × N pipeline: sequences × templates matrix with the metrics of each pair, whole or one page of sequences,
    with the summary of the whole matrix (`summary`)."""
    return core.pipeline.matrix(job_id, page=page, size=size)


@router.get("/pipeline/{job_id}/items/{idx}")
def pipeline_item(job_id: str, idx: int, core: Core = Depends(get_core)) -> dict:
    return core.pipeline.item(job_id, idx)


@router.get("/pipeline/{job_id}/export.csv", response_class=PlainTextResponse)
def pipeline_csv(job_id: str, core: Core = Depends(get_core)) -> Response:
    core.jobs.get(job_id, include_result=False)
    return Response(core.pipeline.export_csv(job_id), media_type="text/csv",
                    headers={"Content-Disposition": f'attachment; filename="pipeline_{job_id}.csv"'})


@router.post("/pipeline/{job_id}/export")
def pipeline_export(job_id: str, core: Core = Depends(get_core)) -> dict:
    """Prepares the ZIP of the models in the background (`pipeline_export` job, with progress): when the job is completed
    the archive is the `result.file` file of the job. If one is already queued or running for the pipeline it is returned."""
    return public_job(core.exports.submit(job_id))


@router.get("/pipeline/{job_id}/export")
def pipeline_export_latest(job_id: str, core: Core = Depends(get_core)) -> Optional[dict]:
    """Most recent ZIP of the models of the pipeline (any status), or null."""
    core.jobs.get(job_id, include_result=False)
    job = core.exports.latest(job_id)
    return public_job(job) if job else None


@router.get("/pipeline/{job_id}/export.zip")
def pipeline_zip(job_id: str, core: Core = Depends(get_core)) -> Response:
    """The same archive within the request, in a single process: for small pipelines. For large ones (hours of
    reports) use `POST /export`."""
    from .jobs import send_temp, temp_download

    core.jobs.get(job_id, include_result=False)
    dest = temp_download(core, ".zip")
    try:
        core.pipeline.export_zip(job_id, dest)
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    return send_temp(dest, f"pipeline_{job_id}.zip", "application/zip")


class PreflightContext(BaseModel):
    accession: Optional[str] = Field(None, max_length=20, description="UniProt accession of the target: InterPro "
                                                                      "domains (as in /api/bio/coverage)")
    search_job: Optional[str] = Field(None, max_length=64, description="Search the templates come from: score of the "
                                                                       "chosen templates")


class PreflightIn(BaseModel):
    kind: Literal["model", "loop", "align2d", "pipeline", "quality", "qmean", "search", "analysis",
                  "rerun", "mutate", "alascan", "predict"]  # rerun (F9.4), mutate e alascan (F9.2), predict (F9.3)
    params: dict = Field(default_factory=dict, description="The same body as the route that starts the computation")
    context: PreflightContext = Field(default_factory=PreflightContext)


def _preflight_bodies() -> dict:
    from .analysis import AnalysisIn  # api/analysis importa questo modulo
    from .mutations import AlaScanIn, MutateIn  # mutagenesi (F9.2), stesso motivo
    from .predict import PredictIn  # come api/analysis (F9.3)
    from .reproducibility import RerunIn

    return {"model": ModelIn, "loop": LoopIn, "align2d": Align2dIn, "pipeline": PipelineIn, "quality": QualityIn,
            "qmean": QmeanIn, "search": SearchIn, "analysis": AnalysisIn, "rerun": RerunIn, "mutate": MutateIn,
            "alascan": AlaScanIn, "predict": PredictIn}


@router.post("/compute/preflight")
def preflight(body: PreflightIn, core: Core = Depends(get_core)) -> dict:
    """Preflight checks (F8a), without starting anything: outcomes `error` (the start would fail), `warning` (confirmation
    required), `info`, with a time estimate and, for the modeling, the coverage check. `params` is validated with
    the same model as the start route: an invalid field is an `error` outcome, like the 422 of the start."""
    from pydantic import ValidationError

    from ..domain import preflight as rules
    from ..services.preflight import PreflightService

    try:
        params = _preflight_bodies()[body.kind].model_validate(body.params).model_dump()
    except ValidationError as exc:
        details = [f"{'.'.join(str(p) for p in e.get('loc', []))}: {e.get('msg')}" for e in exc.errors()]
        check = rules.invalid("validation_error", "; ".join(details[:5]) or "Invalid request.")
        return {"kind": body.kind, "ok": False, "counts": rules.counts([check]), "checks": [check], "estimate": None,
                "coverage": None}
    return PreflightService(core).run(body.kind, params, body.context.model_dump())
