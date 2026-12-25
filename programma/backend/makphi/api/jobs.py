"""Job: elenco, stato, log incrementale, file prodotti, annullamento, ripresa, eliminazione, pulizia di massa,
report HTML.

I riepiloghi dei job (elenco, dettaglio, stato, annullamento, ripresa) hanno `eta_seconds`: tempo residuo
stimato dei job in esecuzione, null se non stimabile; e `queue_position`: posizione (da 1) di un job in coda
nella coda del suo pool, null per gli altri. `GET /api/jobs/events` e `GET /api/jobs/{id}/events`
sono flussi Server-Sent Events (services/live.py) per seguire i job senza polling.

Pulizia di massa (services/jobcleanup.py): `POST /api/jobs/cleanup/preview` (sola lettura) e `POST /api/jobs/cleanup`
(eliminazione a tempo, da ripetere finché `remaining` è 0) con criteri espliciti, senza valori predefiniti per ambito
e stati. L'eliminazione di un job restituisce i byte liberati e `leftover` (cartella rimossa solo in parte: il resto
lo toglie la pulizia dei file temporanei).
"""

from __future__ import annotations

import os
import tempfile
import zipfile
from pathlib import Path
from typing import Any, AsyncIterator, Literal, Optional

import anyio.to_thread
from fastapi import APIRouter, Depends, Query
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse, Response, StreamingResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

from ..core.container import Core
from ..core.errors import AppError
from ..domain import exports, legacy, report
from ..services.jobcleanup import DEFAULT_SECONDS, MAX_AGE_DAYS, MAX_SECONDS, MIN_SECONDS
from ..services.pipeline import public_job
from ..services.reports import ReportService
from .deps import get_core

router = APIRouter(prefix="/api/jobs", tags=["Jobs"])

MEDIA = {".pdb": "chemical/x-pdb", ".json": "application/json", ".ali": "text/plain", ".pap": "text/plain",
         ".fasta": "text/plain", ".aln": "text/plain", ".log": "text/plain", ".py": "text/plain", ".csv": "text/csv"}
# File elencati nel dettaglio di un job: una pipeline grande ne ha centinaia di migliaia (tutti nell'archivio)
JOB_FILES_SHOWN = 2000
# niente cache né buffering dei proxy (nginx: X-Accel-Buffering) sugli eventi in tempo reale
SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
SSE_RESPONSE = {200: {"content": {"text/event-stream": {}}, "description": "Server-Sent Events stream"},
                503: {"description": "Too many open streams: use polling"}}


class ResumeIn(BaseModel):
    scope: Literal["incomplete", "failed"] = Field(
        "incomplete", description="incomplete = all the items not finished; failed = only the failed ones")


class CleanupIn(BaseModel):
    """Criteria of the bulk cleanup. All the fields are loosely typed (Any): the service rejects every invalid value
    (null, another type, "no" instead of false) with 400 `invalid_cleanup` and the reason, never with a 422.
    No default value for scope and statuses."""

    scope: Any = Field("", description="project = one project (with project_id); all = all the projects, including "
                                       "jobs without a project. Required")
    project_id: Any = Field(None, description="Required with scope=project, forbidden with scope=all")
    statuses: Any = Field(default_factory=list,
                          description="Statuses to delete (list), at least one of completed, failed and cancelled; "
                                      "never the active ones. Required")
    kinds: Any = Field(None, description="Job types (list: model, pipeline…); null = all, empty list = error")
    older_than_days: Any = Field(None, description="Only the jobs finished more than N days ago, integer from 0 to "
                                                   f"{MAX_AGE_DAYS} (age = end, otherwise last update); null = any age")
    keep_favorites: Any = Field(True, description="Keep the starred jobs (true or false)")
    keep_tagged: Any = Field(True, description="Keep the jobs with at least one tag (true or false)")
    include_resumable: Any = Field(False, description="Also delete the failed or cancelled pipelines with items "
                                                      "already completed, which can be resumed (true or false)")
    max_seconds: Any = Field(DEFAULT_SECONDS, description="/cleanup only: maximum duration of the call in seconds "
                                                          f"(number), limited from {MIN_SECONDS:g} to {MAX_SECONDS:g}")
    as_of: Any = Field(None, description="ISO 8601 instant returned by the confirmed preview (`as_of`): the age is "
                                         "computed from there and the jobs finished afterwards are not deleted; null = "
                                         "now, without a limit")


def _event_stream(stream: AsyncIterator[str]) -> StreamingResponse:
    return StreamingResponse(stream, media_type="text/event-stream", headers=SSE_HEADERS)


@router.get("")
def list_jobs(project_id: Optional[str] = None, kind: Optional[str] = None,
              status: Optional[str] = Query(None, description="Comma-separated statuses"),
              limit: int = 100, offset: int = 0,
              tag: Optional[str] = Query(None, max_length=200, description="Only the jobs with this tag"),
              favorite: bool = Query(False, description="true = only the starred jobs"),
              core: Core = Depends(get_core)) -> list[dict]:
    """Jobs (most recent first) with `tags` and `favorite` (F8b); `tag` and `favorite` filter in SQL, before the limit."""
    statuses = [s for s in (status or "").split(",") if s]
    ids: Optional[set[str]] = None
    if tag:
        ids = core.labels.ids_with("job", tag)
    if favorite:
        stars = core.labels.favorite_ids("job")
        ids = stars if ids is None else ids & stars
    rows = core.jobs.list(project_id=project_id, kind=kind, statuses=statuses or None, limit=limit, offset=offset,
                          ids=ids)
    return core.jobs.with_eta(core.labels.annotate("job", rows))


@router.get("/events", response_class=StreamingResponse, responses=SSE_RESPONSE)
async def jobs_events(project_id: Optional[str] = None, core: Core = Depends(get_core)) -> StreamingResponse:
    """SSE stream of the job list (all or of one project): events `ready`, `job`, `items`, `active`,
    `deleted`, `resync`, `reconnect`. Declared before `/{job_id}`, which would otherwise capture it."""
    return _event_stream(core.live.list_events(project_id))


# Pulizia di massa: dichiarata prima di `/{job_id}`, come `/events`
@router.post("/cleanup/preview")
def cleanup_preview(body: CleanupIn, core: Core = Depends(get_core)) -> dict:
    """Preview of the cleanup (read only): jobs and bytes that would be deleted (`bytes_complete` false = "at least"),
    by status and by type; `protected` = spared because of a star or tags; `resumable` = pipelines that can be resumed,
    spared; `sample` = the oldest that would be deleted; `as_of` = instant used as "now", to be passed again to the
    confirmed run."""
    return core.cleanup.preview(core.cleanup.criteria(body.model_dump()))


@router.post("/cleanup")
def cleanup_jobs(body: CleanupIn, core: Core = Depends(get_core)) -> dict:
    """Deletes, oldest first, the jobs that match the criteria for at most `max_seconds` seconds: `deleted`,
    `skipped` (resumed, in use, already deleted or no longer matching: not an error), `errors`, `freed_bytes`,
    `leftover` and `remaining` (matching jobs not examined yet: repeat the call until it is 0). With `as_of`
    (from the preview) it does not delete jobs finished after the preview."""
    return core.cleanup.run(core.cleanup.criteria(body.model_dump()), max_seconds=body.max_seconds)


@router.get("/{job_id}/qmean-auto")
def auto_qmean_status(job_id: str, core: Core = Depends(get_core)) -> dict:
    """Automatic QMEAN of a modeling or pipeline: `requested`, `pending` (to be queued, queued or running: the ZIP
    and the archive downloaded now do not contain them), `counts` by status, `total`, `done`."""
    return core.autoqmean.status(job_id)


@router.post("/{job_id}/qmean-auto/retry")
def auto_qmean_retry(job_id: str, core: Core = Depends(get_core)) -> dict:
    """Queues again the failed or cancelled automatic QMEAN of a modeling or pipeline (the same jobs):
    `requeued` (queued in a thread, a few minutes for hundreds of thousands) and `skipped` (models that already have
    a valid QMEAN)."""
    return core.autoqmean.retry_failed(job_id)


@router.get("/{job_id}")
def get_job(job_id: str, core: Core = Depends(get_core)) -> dict:
    job = core.jobs.with_eta(core.jobs.get(job_id))
    files = core.jobs.list_files(job_id, limit=JOB_FILES_SHOWN + 1)
    job["files"] = files[:JOB_FILES_SHOWN]
    job["files_truncated"] = len(files) > JOB_FILES_SHOWN  # elenco parziale: tutti i file sono nell'archivio
    job.update(core.pipeline.resume_state(job))  # resumable, resumable_items (solo le pipeline si riprendono)
    return public_job(job)


@router.get("/{job_id}/status")
def job_status(job_id: str, core: Core = Depends(get_core)) -> dict:
    return core.jobs.with_eta(core.jobs.get(job_id, include_result=False))


@router.get("/{job_id}/events", response_class=StreamingResponse, responses=SSE_RESPONSE)
async def job_events(job_id: str, offset: int = Query(0, ge=0, description="Byte of the log to resume from"),
                     log: bool = Query(True, description="false = status only, without log lines"),
                     core: Core = Depends(get_core)) -> StreamingResponse:
    """SSE stream of a job: `status` (summary with eta_seconds) when it changes, `log` (new lines from the `offset`
    byte, with the next offset), `end` when the job is finished; then the stream closes."""
    await anyio.to_thread.run_sync(core.jobs.get, job_id, False)  # 404 (o 400) prima di aprire il flusso
    return _event_stream(core.live.job_events(job_id, offset, log))


@router.get("/{job_id}/log")
def job_log(job_id: str, offset: int = 0, core: Core = Depends(get_core)) -> dict:
    return core.jobs.read_log(job_id, offset)


@router.post("/{job_id}/cancel")
def cancel_job(job_id: str, core: Core = Depends(get_core)) -> dict:
    return core.jobs.with_eta(core.jobs.cancel(job_id))


@router.post("/{job_id}/resume")
def resume_job(job_id: str, body: Optional[ResumeIn] = None, core: Core = Depends(get_core)) -> dict:
    """Resumes a failed or cancelled pipeline, or a completed one with failed items: it processes again only the
    unfinished items (or the failed ones)."""
    return public_job(core.jobs.with_eta(core.pipeline.resume(job_id, (body or ResumeIn()).scope)))


@router.delete("/{job_id}")
def delete_job(job_id: str, core: Core = Depends(get_core)) -> dict:
    """Deletes a finished job with its files: bytes freed and `leftover` (1 = folder removed only in part, files
    in use: the cleanup of the temporary files removes the rest)."""
    out = core.jobs.delete(job_id)
    return {"deleted": job_id, "freed_bytes": out.freed_bytes, "leftover": int(out.leftover)}


@router.get("/{job_id}/files/{path:path}")
def job_file(job_id: str, path: str, download: bool = False, core: Core = Depends(get_core)):
    file = core.jobs.file_path(job_id, path)
    media = MEDIA.get(file.suffix.lower(), "application/octet-stream")
    if download:
        return FileResponse(file, media_type=media, filename=file.name)
    return FileResponse(file, media_type=media)


@router.get("/{job_id}/quality/{model:path}")
def model_quality(job_id: str, model: str, core: Core = Depends(get_core)) -> dict:
    report = legacy.read_json(core.jobs.file_path(job_id, f"{model}.quality.json"))
    if report is None:
        raise AppError("Quality report not available for this model.", status=404,
                       code="quality_report_unavailable")
    return report


QMEAN_JOB_HELP = "Completed qmean job on the same structure"
PREDICT_JOB_HELP = "Completed predict job (comparison with ESMFold or AlphaFold DB) on the same structure (F9.3)"


@router.get("/{job_id}/consensus")
def quality_consensus(job_id: str, qmean_job: Optional[str] = Query(None, max_length=64, description=QMEAN_JOB_HELP),
                      predict_job: Optional[str] = Query(None, max_length=64, description=PREDICT_JOB_HELP),
                      core: Core = Depends(get_core)) -> dict:
    """Consensus of a quality analysis (quality job), with QMEAN and, for the models, GA341/zDOPE of MODELLER."""
    return core.compute.consensus(job_id, None, qmean_job or None, predict_job or None)


@router.get("/{job_id}/consensus/{model:path}")
def model_consensus(job_id: str, model: str,
                    qmean_job: Optional[str] = Query(None, max_length=64, description=QMEAN_JOB_HELP),
                    predict_job: Optional[str] = Query(None, max_length=64, description=PREDICT_JOB_HELP),
                    core: Core = Depends(get_core)) -> dict:
    """Consensus of a model of a model, loop or pipeline job (`<model>.quality.json` report)."""
    return core.compute.consensus(job_id, model, qmean_job or None, predict_job or None)


class ReportIn(BaseModel):
    image_png_base64: Optional[str] = Field(
        None, description="3D view as a PNG (base64 or data URI data:image/png;base64,…, like pngURI of 3Dmol), at "
                          f"most {report.MAX_IMAGE_BYTES // (1024 * 1024)} MB")


# il report è un documento autonomo: nessuno script, nessuna risorsa esterna anche aperto dal server
REPORT_HEADERS = {"Content-Security-Policy": report.CSP, "X-Content-Type-Options": "nosniff",
                  "Cache-Control": "no-store"}
DOWNLOAD_HELP = "true = to download (attachment); false = to open in the browser (inline)"


REPORT_PREDICT_HELP = (PREDICT_JOB_HELP + "; without it, the most recent comparison on the same structure, if any")


def _report(core: Core, job_id: str, model: Optional[str], body: Optional[ReportIn], qmean_job: Optional[str],
            download: bool, predict_job: Optional[str] = None) -> HTMLResponse:
    image = report.decode_png(body.image_png_base64) if body and body.image_png_base64 else None
    text, filename = ReportService(core.jobs, core.compute, core.db).build(job_id, model, qmean_job=qmean_job or None,
                                                                           image_png=image,
                                                                           predict_job=predict_job or None)
    disposition = "attachment" if download else "inline"
    return HTMLResponse(text, headers={**REPORT_HEADERS, "Content-Disposition": f'{disposition}; filename="{filename}"'})


@router.get("/{job_id}/report", response_class=HTMLResponse)
def quality_report(job_id: str, qmean_job: Optional[str] = Query(None, max_length=64, description=QMEAN_JOB_HELP),
                   download: bool = Query(True, description=DOWNLOAD_HELP),
                   predict_job: Optional[str] = Query(None, max_length=64, description=REPORT_PREDICT_HELP),
                   core: Core = Depends(get_core)):
    """Self-contained HTML report (printable to PDF) of a quality analysis: structure, grade, consensus, charts."""
    return _report(core, job_id, None, None, qmean_job, download, predict_job)


@router.post("/{job_id}/report", response_class=HTMLResponse)
def quality_report_with_image(job_id: str, body: Optional[ReportIn] = None,
                              qmean_job: Optional[str] = Query(None, max_length=64, description=QMEAN_JOB_HELP),
                              download: bool = Query(True, description=DOWNLOAD_HELP),
                              predict_job: Optional[str] = Query(None, max_length=64, description=REPORT_PREDICT_HELP),
                              core: Core = Depends(get_core)):
    """Like the GET, with the current image of the 3D viewer (PNG) embedded in the report."""
    return _report(core, job_id, None, body, qmean_job, download, predict_job)


@router.get("/{job_id}/report/{model:path}", response_class=HTMLResponse)
def model_report(job_id: str, model: str,
                 qmean_job: Optional[str] = Query(None, max_length=64, description=QMEAN_JOB_HELP),
                 download: bool = Query(True, description=DOWNLOAD_HELP),
                 predict_job: Optional[str] = Query(None, max_length=64, description=REPORT_PREDICT_HELP),
                 core: Core = Depends(get_core)):
    """Self-contained HTML report (printable to PDF) of a model of a model, loop or pipeline job: target,
    templates, alignment, MODELLER parameters, models, quality of the model, legend and references."""
    return _report(core, job_id, model, None, qmean_job, download, predict_job)


@router.post("/{job_id}/report/{model:path}", response_class=HTMLResponse)
def model_report_with_image(job_id: str, model: str, body: Optional[ReportIn] = None,
                            qmean_job: Optional[str] = Query(None, max_length=64, description=QMEAN_JOB_HELP),
                            download: bool = Query(True, description=DOWNLOAD_HELP),
                            predict_job: Optional[str] = Query(None, max_length=64, description=REPORT_PREDICT_HELP),
                            core: Core = Depends(get_core)):
    """Like the GET, with the current image of the 3D viewer (PNG) embedded in the report."""
    return _report(core, job_id, model, body, qmean_job, download, predict_job)


@router.get("/{job_id}/pymol/{model:path}", response_class=PlainTextResponse)
def model_pymol(job_id: str, model: str, scheme: str = "ss", core: Core = Depends(get_core)) -> Response:
    """Self-contained PyMOL session of a model; the name of the downloaded file is sanitized like that of the reports."""
    file = core.jobs.file_path(job_id, model)
    name = file.stem.replace(".", "_")
    script = exports.pymol_script(file.read_text(encoding="utf-8", errors="replace"), name, scheme)
    filename = report.safe_filename(name, ".pml", "makphi_model")
    return PlainTextResponse(script, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


def temp_download(core: Core, suffix: str) -> Path:
    """File temporaneo nello scratch per un download generato al volo (eliminato dopo l'invio)."""
    core.paths.scratch_tmp.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(dir=core.paths.scratch_tmp, prefix="download_", suffix=suffix)
    os.close(fd)
    return Path(name)


def send_temp(path: Path, filename: str, media_type: str) -> FileResponse:
    return FileResponse(path, media_type=media_type, filename=filename,
                        background=BackgroundTask(lambda: path.unlink(missing_ok=True)))


@router.get("/{job_id}/archive")
def job_archive(job_id: str, core: Core = Depends(get_core)) -> Response:
    job = core.jobs.get(job_id, include_result=False)
    dest = temp_download(core, ".zip")
    try:
        with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as zf:
            for info in core.jobs.list_files(job_id):
                zf.write(core.jobs.file_path(job_id, info["path"]), info["path"])
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    return send_temp(dest, f"makphi_{job['kind']}_{job_id}.zip", "application/zip")
