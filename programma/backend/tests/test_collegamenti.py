"""Collegamenti relativi dei documenti del repository (README, SECURITY, Guida, docs, avviatori).

Markdown non fallisce su un collegamento rotto: `[Licenze](6%20-%20Licenze.md#prosa)` resta testo valido anche
quando il file è stato rinominato o il titolo è cambiato. Questo test è l'unica rete sotto il rinomino della
`Guida/` e sotto la traduzione dei titoli: ogni percorso relativo deve esistere e ogni ancora deve corrispondere
a un titolo del file puntato, con lo slug di GitHub.
"""

from __future__ import annotations

import re
import unicodedata
from pathlib import Path
from urllib.parse import unquote

import pytest

RADICE = Path(__file__).resolve().parents[3]

# Nel container di test.sh è montata solo programma/ (come /src): senza la radice del repository non c'è niente da
# controllare. Sull'host lo esegue la suite completa.
REPOSITORY = pytest.mark.skipif(not (RADICE / "programma" / "backend").is_dir(),
                                reason="repository completo non montato: si controlla sull'host")

# Cartelle che non sono documentazione del programma o che non si versionano; `superpowers` contiene i documenti di
# progettazione, che citano percorsi d'esempio dentro blocchi di codice
ESCLUSE = {".git", "node_modules", "data", "dist", "__pycache__", ".superpowers", "superpowers", "bench_out",
           ".venv", "venv"}

# [testo](percorso) senza le immagini (![...]) e senza i collegamenti assoluti (http:, mailto:, #ancora della stessa pagina)
COLLEGAMENTO = re.compile(r"(?<!!)\[[^\]]*\]\(([^)\s]+)\)")
TITOLO = re.compile(r"^#{1,6}\s+(.*?)\s*#*$", re.MULTILINE)


def _slug(titolo: str) -> str:
    """Ancora di GitHub per un titolo: minuscole, punteggiatura tolta, spazi in trattini (gli accenti restano)."""
    testo = re.sub(r"<[^>]+>|[`*_]", "", titolo).strip().lower()
    testo = unicodedata.normalize("NFC", testo)
    testo = re.sub(r"[^\w\s-]", "", testo, flags=re.UNICODE)
    return re.sub(r"\s+", "-", testo)


def _ancore(percorso: Path) -> set[str]:
    """Ancore valide di un file Markdown: gli slug dei suoi titoli, con il suffisso -1, -2… dei doppioni."""
    viste: dict[str, int] = {}
    ancore = set()
    for titolo in TITOLO.findall(percorso.read_text(encoding="utf-8")):
        base = _slug(titolo)
        n = viste.get(base, 0)
        viste[base] = n + 1
        ancore.add(base if n == 0 else f"{base}-{n}")
    return ancore


def documenti() -> list[Path]:
    """Tutti i .md del repository, fuori dalle cartelle escluse."""
    return sorted(p for p in RADICE.rglob("*.md") if not ESCLUSE & set(p.relative_to(RADICE).parts))


@REPOSITORY
def test_i_collegamenti_relativi_esistono():
    """Ogni [testo](percorso.md) e [testo](percorso.md#ancora) punta a un file che esiste, con un'ancora vera."""
    assert documenti(), "nessun .md trovato: controlla RADICE"
    rotti = []
    for doc in documenti():
        for href in COLLEGAMENTO.findall(doc.read_text(encoding="utf-8")):
            if re.match(r"[a-z]+:|#|//", href):
                continue
            percorso, _, ancora = href.partition("#")
            bersaglio = (doc.parent / unquote(percorso)).resolve() if percorso else doc
            dove = f"{doc.relative_to(RADICE).as_posix()} → {href}"
            if not bersaglio.exists():
                rotti.append(f"{dove}: il file non esiste")
            elif ancora and bersaglio.suffix == ".md" and ancora not in _ancore(bersaglio):
                rotti.append(f"{dove}: l'ancora non corrisponde a nessun titolo")
    assert rotti == []
