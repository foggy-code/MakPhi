#!/usr/bin/env python3
"""Controlla che il testo rivolto all'utente non sia in italiano (MakPhi è a lingua unica inglese).

Uso:
    python3 programma/scripts/controlla_lingua.py              # i percorsi di PERCORSI
    python3 programma/scripts/controlla_lingua.py FILE [FILE…]  # file indicati

Esce 0 se è tutto pulito, 1 se trova italiano (ed elenca percorso, riga e parole trovate).

**Criterio.** Si cercano parole funzionali italiane che l'inglese non usa: sono frequentissime in qualunque frase
italiana e assenti dall'inglese, quindi bastano poche voci per riconoscere una frase e il rischio di falso positivo
resta nullo. Un falso positivo è il difetto peggiore per un controllo che blocca la build, quindi dalla lista sono
escluse tutte le parole che esistono anche in inglese: `come`, `con` (pros and cons), `solo`, `dove` (l'uccello, e il
passato di to dive), `lo` (lo and behold), oltre alle monosillabe `a`, `e`, `i`, `o`, `in`, `me`, `no`.

Il controllo non sa riconoscere l'italiano in generale: riconosce le frasi italiane. Una singola parola tradotta male
non la vede, e non è il suo compito.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parents[2]

# Percorsi coperti dal controllo: ogni area convertita in inglese aggiunge qui i suoi glob, così non può regredire.
PERCORSI: tuple[str, ...] = (
    # Compito 6: testi del frontend raccolti per area, e il Layout che li usa
    "programma/frontend/src/text/*.ts",
    "programma/frontend/src/components/Layout.tsx",
)

# Parole funzionali italiane assenti dall'inglese (vedi il criterio nella docstring).
PAROLE = frozenset({
    "il", "la", "gli", "della", "dello", "delle", "dei", "degli", "che", "non", "più", "perché",
    "senza", "sono", "viene", "vengono", "questo", "questa", "quello", "nessun", "nessuna",
    "ogni", "già", "anche", "oppure", "quindi", "fra", "tra", "quando",
})

# Sequenze di lettere (accentate comprese), senza cifre né trattini bassi
_PAROLA = re.compile(r"[^\W\d_]+", re.UNICODE)

# Commenti da togliere prima di cercare: restano in italiano per decisione di progetto (sono per chi sviluppa, non
# per chi usa). I .md non hanno commenti e si controllano interi: sono tutti testo rivolto all'utente.
_BLOCCHI = {
    ".ts": (r"/\*.*?\*/",), ".tsx": (r"/\*.*?\*/",), ".js": (r"/\*.*?\*/",),
    ".py": (r'"""(?s:.*?)"""', r"'''(?s:.*?)'''"),
    ".ps1": (r"<#.*?#>",),
}
_RIGA = {
    ".ts": r"//[^\n]*", ".tsx": r"//[^\n]*", ".js": r"//[^\n]*",
    ".py": r"#[^\n]*", ".sh": r"#[^\n]*", ".ps1": r"#[^\n]*", ".yml": r"#[^\n]*",
}


def _solo_a_capo(corrispondenza: re.Match[str]) -> str:
    """Sostituisce un commento con i soli a capo che conteneva, così i numeri di riga restano quelli veri."""
    return "\n" * corrispondenza.group(0).count("\n")


def senza_commenti(testo: str, suffisso: str) -> str:
    """Il testo senza i commenti del linguaggio indicato dal suffisso (`.tsx`, `.py`…); invariato se non ne ha."""
    for schema in _BLOCCHI.get(suffisso, ()):
        testo = re.sub(schema, _solo_a_capo, testo, flags=re.DOTALL)
    schema_riga = _RIGA.get(suffisso)
    if schema_riga:
        testo = re.sub(schema_riga, "", testo)
    return testo


def trova_italiano(testo: str) -> list[str]:
    """Parole italiane trovate nel testo, minuscole, in ordine di comparsa e senza ripetizioni."""
    trovate: list[str] = []
    for parola in _PAROLA.findall(testo.lower()):
        if parola in PAROLE and parola not in trovate:
            trovate.append(parola)
    return trovate


def _e_un_test(percorso: Path) -> bool:
    """I test sono per chi sviluppa: nel progetto le loro descrizioni sono in italiano, e restano tali."""
    return ".test." in percorso.name or percorso.name.startswith("test_") or "tests" in percorso.parts


def _file_da_controllare(argv: list[str]) -> list[Path]:
    file = [Path(a) for a in argv] if argv else [
        p for schema in PERCORSI for p in sorted(RADICE.glob(schema))
    ]
    return [p for p in file if not _e_un_test(p)]


def main(argv: list[str]) -> int:
    """0 se nessun file contiene italiano, 1 altrimenti; stampa percorso, riga e parole."""
    sporchi = 0
    for percorso in _file_da_controllare(argv):
        try:
            testo = percorso.read_text(encoding="utf-8", errors="replace")
        except OSError as errore:  # file illeggibile: è un difetto del controllo, non del testo
            print(f"{percorso}: non leggibile ({errore})", file=sys.stderr)
            sporchi += 1
            continue
        righe = senza_commenti(testo, percorso.suffix.lower()).splitlines()
        for numero, riga in enumerate(righe, 1):
            parole = trova_italiano(riga)
            if parole:
                print(f"{percorso}:{numero}: italiano ({', '.join(parole)}): {riga.strip()[:100]}")
                sporchi += 1
    return 1 if sporchi else 0


if __name__ == "__main__":
    # Come programma/backend/makphi/__main__.py: la documentazione usa `→` e altri caratteri che la codifica
    # predefinita del terminale di Windows (cp1252) non rappresenta, e senza questo la stampa muore invece di dire
    # che cosa ha trovato.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    raise SystemExit(main(sys.argv[1:]))
