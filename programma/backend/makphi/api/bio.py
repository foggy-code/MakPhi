"""Strumenti su sequenze e banche dati esterne (UniProt, InterPro, RCSB)."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from ..core.container import Core
from ..core.errors import AppError
from ..domain import disorder, pir_secondary, secondary, sequences
from ..engines import remote
from ..services.coverage import MAX_RANGES, MAX_TEMPLATES, CoverageService
from .deps import get_core

router = APIRouter(prefix="/api", tags=["Sequences and databases"])

# Testo massimo accettato per una sequenza o un PIR (spazi e intestazioni compresi): la lunghezza vera si controlla
# sui residui (disorder.MAX_LENGTH); questo limite ferma solo i corpi enormi prima di ogni elaborazione.
MAX_TEXT = 200_000


class SequenceText(BaseModel):
    sequence: str
    kind: str = "protein"


class ConvertIn(BaseModel):
    ids: list[str]
    aligned: list[str]
    format: str = "fasta"


@router.post("/sequences/analyze")
def analyze_sequence(body: SequenceText) -> dict:
    """Validation, physicochemical properties and heuristic prediction of the secondary structure."""
    seq, kind = sequences.validate_sequence(body.sequence, body.kind if body.kind in ("protein", "nucleic", "auto")
                                            else "protein")
    out = {"sequence": seq, "kind": kind, "length": len(seq)}
    if kind == "protein":
        out["properties"] = sequences.sequence_properties(seq)
        out["secondary_prediction"] = secondary.predict_gor(seq)
    return out


class DisorderIn(BaseModel):
    sequence: str = Field(..., max_length=MAX_TEXT)


@router.post("/bio/disorder")
def predict_disorder(body: DisorderIn, core: Core = Depends(get_core)) -> dict:
    """Disorder per residue (FoldIndex), long disordered regions and low-complexity regions (SEG) from the protein
    sequence alone (at most the residues of the `max_sequence_length` setting). No remote service."""
    return disorder.predict(body.sequence, max_length=core.settings.get().max_sequence_length)


class TemplateIn(BaseModel):
    id: str = Field(..., max_length=80)
    chains: list[str] = Field(default_factory=list, max_length=26)
    # ligandi e selenometionine nella copia per MODELLER (None: non indicato)
    hetatm: Optional[bool] = None


class RangeIn(BaseModel):
    label: str = Field("", max_length=80)
    start: int
    end: int


class CoverageIn(BaseModel):
    sequence: str = Field("", max_length=MAX_TEXT)
    accession: Optional[str] = Field(None, max_length=20)
    templates: list[TemplateIn] = Field(default_factory=list, max_length=MAX_TEMPLATES)
    alignment: Optional[str] = Field(None, max_length=2_000_000)
    ranges: list[RangeIn] = Field(default_factory=list, max_length=MAX_RANGES)
    plddt_min: Optional[float] = Field(None, ge=0, le=100)


@router.post("/bio/coverage")
def coverage_check(body: CoverageIn, core: Core = Depends(get_core)) -> dict:
    """Warnings before modeling: long disordered regions outside the coverage of the templates, domains (InterPro, only
    with the UniProt accession) not covered or partly covered, with a suggestion. The coverage comes from the library
    templates (`templates`, together), from a PIR (`alignment`) or from ranges of the target (`ranges`, one by one)."""
    return CoverageService(core.library).check(
        sequence=body.sequence, accession=body.accession, templates=[t.model_dump() for t in body.templates],
        alignment=body.alignment, ranges=[r.model_dump() for r in body.ranges], plddt_min=body.plddt_min,
        max_length=core.settings.get().max_sequence_length)


@router.post("/sequences/parse-fasta")
def parse_fasta(body: SequenceText) -> list[dict]:
    return [r.to_dict() for r in sequences.parse_fasta(body.sequence)]


@router.post("/alignments/convert", response_class=PlainTextResponse)
def convert_alignment(body: ConvertIn) -> str:
    if len(body.ids) != len(body.aligned) or not body.ids:
        raise AppError("Identifiers and aligned sequences do not match.", code="alignment_count_mismatch")
    if body.format == "fasta":
        return sequences.format_fasta(body.ids, body.aligned)
    if body.format == "clustal":
        return sequences.format_clustal(body.ids, body.aligned)
    if body.format == "pir":
        entries = [sequences.target_entry(sequences.sanitize_code(i, f"seq{n}"), s.replace(".", "-"))
                   for n, (i, s) in enumerate(zip(body.ids, body.aligned))]
        return sequences.format_pir(entries)
    raise AppError(f"Unsupported format: {body.format}", code="unsupported_format")


class PirIn(BaseModel):
    content: str


@router.post("/pir/validate")
def validate_pir(body: PirIn) -> dict:
    return sequences.validate_pir(body.content)


class PirSecondaryIn(BaseModel):
    content: str = Field(..., max_length=MAX_TEXT)
    templates: list[TemplateIn] = Field(default_factory=list, max_length=MAX_TEMPLATES)


@router.post("/pir/secondary")
def pir_secondary_structure(body: PirSecondaryIn, core: Core = Depends(get_core)) -> dict:
    """Secondary structure per residue of each PIR entry: DSSP on the file of the library templates (matched to the
    templates of the document by code or position, or from the code itself), GOR prediction for the target. One
    character per letter of the entry: the editor places it on the columns, whatever the position of the gaps."""

    def resolve(template_id: str):
        try:
            return core.library.path(template_id)
        except AppError:
            return None

    return pir_secondary.annotate(body.content, [t.model_dump() for t in body.templates], resolve)


@router.get("/uniprot/search")
def uniprot_search(q: str) -> list[dict]:
    return remote.uniprot_search(q)


@router.get("/uniprot/{accession}")
def uniprot_entry(accession: str) -> dict:
    return remote.uniprot_entry(accession)


@router.get("/uniprot/{accession}/domains")
def uniprot_domains(accession: str) -> list[dict]:
    return remote.interpro_domains(accession)


class IdsIn(BaseModel):
    ids: list[str]


@router.post("/rcsb/metadata")
def rcsb_metadata(body: IdsIn) -> dict:
    if len(body.ids) > 200:
        raise AppError("Maximum 200 PDB codes per request.", code="too_many_pdb_ids")
    return remote.rcsb_metadata(body.ids)
