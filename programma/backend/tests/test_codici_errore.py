"""Ogni errore applicativo porta un codice che ne dice la causa: è ciò che legge chi usa l'API, mentre il messaggio può
cambiare.

`AppError` senza `code=` esce come `bad_request`, che non dice nulla: qui si pretende un codice esplicito. Le
sottoclassi (`NotFound`, `Conflict`, `ToolUnavailable`, `RemoteServiceError`) hanno invece un codice di classe che dice
già la causa ed è parte pubblica dell'API: possono restare senza."""

from __future__ import annotations

import ast
from collections import defaultdict
from pathlib import Path

import pytest

MAKPHI = Path(__file__).resolve().parents[1] / "makphi"
CLASSI = {"AppError", "NotFound", "Conflict", "ToolUnavailable", "RemoteServiceError"}

# Codici usati da più moduli per la STESSA causa. Un codice nuovo che compare in due moduli fa fallire il test: o la
# causa è davvero la stessa e si aggiunge qui, o serve un codice diverso.
CODICI_CONDIVISI: set[str] = {
    "alphafold_not_found", "bad_request", "conservation_invalid", "duplicate_template", "email_required",
    "empty_sequence", "invalid_assembly", "invalid_chain", "invalid_complex", "invalid_file", "invalid_forcefield",
    "invalid_ligand", "invalid_loop_region", "invalid_pir", "invalid_refine", "invalid_scan", "invalid_sequence",
    "invalid_source", "invalid_structure", "mmseqs_error", "modeller_error", "no_ca_atoms",
    "plddt_too_few", "sequence_too_long", "shutting_down", "target_required", "template_chain_missing", "timeout",
    "too_few_sequences", "too_many_sequences", "too_many_templates", "unsafe_path",
}


def _errori_costruiti():
    """(modulo, riga, classe, codice) di ogni errore costruito; codice None se manca, '' se calcolato."""
    for percorso in sorted(MAKPHI.rglob("*.py")):
        modulo = percorso.relative_to(MAKPHI).as_posix()
        for nodo in ast.walk(ast.parse(percorso.read_text(encoding="utf-8"))):
            if not isinstance(nodo, ast.Call):
                continue
            classe = getattr(nodo.func, "id", getattr(nodo.func, "attr", ""))
            if classe not in CLASSI:
                continue
            valore = next((k.value for k in nodo.keywords if k.arg == "code"), None)
            codice = None if valore is None else valore.value if isinstance(valore, ast.Constant) else ""
            yield modulo, nodo.lineno, classe, codice


def test_ogni_apperror_ha_un_codice():
    senza = [f"{modulo}:{riga}" for modulo, riga, classe, codice in _errori_costruiti()
             if classe == "AppError" and codice is None]
    assert senza == [], f"{len(senza)} AppError senza code="


def test_nessun_codice_condiviso_per_sbaglio():
    moduli = defaultdict(set)
    for modulo, _riga, _classe, codice in _errori_costruiti():
        if codice:
            moduli[codice].add(modulo)
    condivisi = {codice for codice, dove in moduli.items() if len(dove) > 1}
    assert {c: sorted(moduli[c]) for c in condivisi - CODICI_CONDIVISI} == {}
    assert CODICI_CONDIVISI - condivisi == set(), "voci di CODICI_CONDIVISI non più condivise"


def test_i_messaggi_conservano_i_segnaposto():
    """Un messaggio con un valore interpolato lo conserva anche dopo la traduzione."""
    from makphi.core.errors import AppError
    from makphi.domain.labels import TAG_MAX_LENGTH, normalize_tag

    with pytest.raises(AppError) as errore:
        normalize_tag("x" * (TAG_MAX_LENGTH + 1))
    assert str(TAG_MAX_LENGTH) in str(errore.value)
