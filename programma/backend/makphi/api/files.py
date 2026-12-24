"""Caricamento da file: sequenze/allineamenti in qualunque formato comune e strutture PDB/mmCIF."""

from __future__ import annotations

import uuid
from pathlib import Path

import anyio.to_thread
from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse

from ..core.container import Core
from ..core.errors import AppError, NotFound
from ..core.storage import atomic_write_bytes, safe_join, validate_identifier
from ..domain import fileformats, structure
from ..services.templates import EXTENSIONS
from .deps import get_core, read_upload

router = APIRouter(prefix="/api/files", tags=["File upload"])


@router.post("/sequences")
async def parse_sequence_file(file: UploadFile = File(...)) -> dict:
    """Reads sequences or alignments (FASTA, PIR, Clustal, Stockholm, MSF, GenBank, EMBL, UniProt, PDB, mmCIF,
    plain text; also gzip-compressed). It saves nothing: it returns the recognized records."""
    data = await read_upload(file, limit=fileformats.MAX_BYTES)
    # decompressione e riconoscimento del formato in un thread: il loop resta libero per le altre richieste
    return await anyio.to_thread.run_sync(fileformats.parse_records, data, file.filename or "")


def store_structure(core: Core, filename: str, data: bytes) -> dict:
    """Salva una struttura tra i file caricati (dopo averla validata) e la restituisce come sorgente."""
    suffix = Path(filename or "").suffix.lower()
    if suffix not in EXTENSIONS:
        raise AppError("Unsupported format: upload a .pdb, .ent, .cif or .mmcif file.", code="invalid_file")
    stem = "".join(c if c.isalnum() or c in "_-" else "_" for c in Path(filename).stem)[:40] or "structure"
    name = f"{uuid.uuid4().hex[:8]}_{stem}{'.cif' if EXTENSIONS[suffix] == 'cif' else '.pdb'}"
    dest = core.paths.uploads / name
    atomic_write_bytes(dest, data)
    try:
        model = structure.first_model(structure.load_structure(dest, stem))
    except AppError:
        dest.unlink(missing_ok=True)
        raise
    chains = structure.chain_summaries(model)
    if not chains:
        dest.unlink(missing_ok=True)
        raise AppError("The structure contains no protein chains.", code="invalid_file")
    return {"source": {"type": "upload", "file": name}, "label": stem, "filename": Path(filename).name,
            "chains": [{"chain": c["chain"], "residues": c["residues"], "first": c["first"], "last": c["last"]}
                       for c in chains]}


@router.post("/structure")
async def upload_structure(file: UploadFile = File(...), core: Core = Depends(get_core)) -> dict:
    """Structure uploaded from a file, usable wherever a structure is needed (structural alignment,
    loop refinement, quality, QMEAN). Kept according to the automatic cleanup of the uploads."""
    data = await read_upload(file)
    return await anyio.to_thread.run_sync(store_structure, core, file.filename or "", data)


@router.get("/uploads/{name}")
def uploaded_file(name: str, core: Core = Depends(get_core)) -> FileResponse:
    """Uploaded structure (for the 3D viewer)."""
    path = safe_join(core.paths.uploads, validate_identifier(name, "file"))
    if not path.is_file():
        raise NotFound("Uploaded file not found (it may have been deleted by the automatic cleanup).")
    return FileResponse(path, media_type="chemical/x-pdb")
