#!/usr/bin/env python3
"""Controlla che il testo rivolto all'utente non sia in italiano (MakPhi è a lingua unica inglese).

Uso:
    python3 programma/scripts/controlla_lingua.py              # i percorsi di PERCORSI
    python3 programma/scripts/controlla_lingua.py FILE [FILE…]  # file indicati

Esce 0 se è tutto pulito, 1 se trova italiano (ed elenca percorso, riga e parole trovate).

**Criterio.** Si cercano parole funzionali italiane che l'inglese non usa: sono frequentissime in qualunque frase
italiana e assenti dall'inglese, quindi bastano poche voci per riconoscere una frase e il rischio di falso positivo
resta nullo. Un falso positivo è il difetto peggiore per un controllo che blocca la build, quindi dalla lista sono
escluse tutte le parole che esistono anche in inglese: `come`, `solo`, `dove` (l'uccello, e il
passato di to dive), `lo` (lo and behold), oltre alle monosillabe `a`, `e`, `i`, `o`, `in`, `me`, `no`. `con` invece si
cerca: in inglese da solo quasi non esiste (*cons* è un'altra parola) e trova le etichette come "X (con Y)".

Il controllo non sa riconoscere l'italiano in generale: riconosce le frasi italiane. Una singola parola tradotta male
non la vede, e non è il suo compito.
"""

from __future__ import annotations

import ast
import re
import sys
from pathlib import Path

RADICE = Path(__file__).resolve().parents[2]

# Percorsi coperti dal controllo: ogni area convertita in inglese aggiunge qui i suoi glob, così non può regredire.
PERCORSI: tuple[str, ...] = (
    # Compiti 6 e 7: testi del frontend raccolti per area, e il resto dell'interfaccia che li usa
    "programma/frontend/src/**/*.ts",
    "programma/frontend/src/**/*.tsx",
    # Compito 3: nucleo, servizi, motori e comandi del backend
    "programma/backend/makphi/*.py",
    "programma/backend/makphi/core/*.py",
    "programma/backend/makphi/services/*.py",
    "programma/backend/makphi/engines/*.py",
    # Compiti 4 e 5: logica scientifica, report e rotte
    "programma/backend/makphi/domain/*.py",
    "programma/backend/makphi/api/*.py",
    # Compito 8: servizio QMEAN e avvio del container
    "programma/docker/qmean/*.py",
    "programma/docker/*.sh",
    # Compito 8: avviatori (quelli che l'utente apre con un doppio clic e quelli che stampano i messaggi)
    "programma/launcher/*.sh",
    "programma/launcher/*.ps1",
    # i modelli di server.env e posta.env: i loro commenti sono le istruzioni che l'utente legge e copia
    "programma/launcher/*.env.example",
    "programma/launcher/compose.yml",
    "*.bat",
    "*.command",
    "start-makphi.sh",
    # Compito 8: manuale e documenti che l'utente legge
    "Guida/*.md",
    "README.md",
    "SECURITY.md",
    "READ ME.txt",
    "THIRD_PARTY_NOTICES.md",
    "programma/docker/vendor/README.md",
)
# File che contengono parole italiane per mestiere: la conversione dei valori salvati prima della 6.0.0.
ECCEZIONI = frozenset({
    "programma/backend/makphi/domain/legacy.py",
})

# Parole funzionali italiane assenti dall'inglese (vedi il criterio nella docstring).
PAROLE = frozenset({
    "il", "la", "gli", "della", "dello", "delle", "dei", "degli", "che", "non", "più", "perché",
    "senza", "sono", "viene", "vengono", "questo", "questa", "quello", "nessun", "nessuna",
    "ogni", "già", "anche", "oppure", "quindi", "fra", "tra", "quando",
    "di", "del", "un", "una", "nel", "nella", "nei", "nelle", "dal", "dalla", "dalle", "alla", "allo", "alle",
    "con", "sul", "sulla", "sulle", "è", "cui", "dopo", "almeno", "troppo", "troppi",
    # Forme elise: il separatore di parole divide dell'immagine in dell + immagine
    "dell", "nell", "sull", "dall", "quell", "qual",
    # Verbi e forme brevi dei messaggi degli avviatori, che spesso non hanno parole funzionali
    "poi", "qui", "servono", "prima", "ancora", "adesso", "rilancia", "controlla", "continuare",
    "arrestarlo", "spostarla", "aggiornarla", "uso", "avvio",
    # Termini di MakPhi: riconoscono anche le etichette brevi, che spesso non hanno parole funzionali
    "modello", "modelli", "sequenza", "sequenze", "catena", "catene", "struttura", "strutture", "allineamento",
    "allineamenti", "errore", "errori", "valido", "valida", "validi", "trovato", "trovata", "trovati", "trovate",
    "massimo", "mancante", "mancanti", "riuscito", "riuscita", "qualità", "copertura", "identità", "residuo",
    "residui", "lunghezza", "punteggio", "progetto", "progetti", "ligando", "ligandi",
    # non "immagine", "immagini", "cartella", "cartelle": sono nomi di cartelle dell'installazione
    # (immagini/, makphi.cartella) e di variabili, cioè identificatori, non testo da leggere
    "chiave", "chiavi", "costruzione", "minuti", "porta", "licenza", "licenze", "pacchetto", "pacchetti",
    "annullato", "annullata", "riavvio", "dati",
})

# Sequenze di lettere (accentate comprese), senza cifre né trattini bassi
_PAROLA = re.compile(r"[^\W\d_]+", re.UNICODE)
# "non-standard", "non-covalent": inglese; "con|prn": nomi riservati di Windows; le chiavi in snake_case ("cis_non_proline") sono identificatori
_PREFISSO_NON = re.compile(r"\bnon-(?=\w)|\bcon(?=\|prn)|\b\w+_\w+\b", re.IGNORECASE)
# Opzioni dei comandi ("id -un", "--no-menu", "ss -ltnp", "show-user -p"): identificatori, non testo
_OPZIONE = re.compile(r"(?<![\w-])--?[A-Za-z][\w-]*")
# Destinazione di un collegamento e indirizzi: nome del file e ancora sono identificatori, il testo del
# collegamento no ("[Il modello non parte](a.md)" resta italiano)
_COLLEGAMENTO = re.compile(r"\]\([^)\s]+\)|<?(?:https?|ftp)://[^\s>)\]]+>?")

_COMMENTO_SQL = re.compile(r"^\s*--.*$", re.MULTILINE)

# Commenti da togliere prima di cercare: restano in italiano per decisione di progetto (sono per chi sviluppa, non
# per chi usa). I .md non hanno commenti e si controllano interi: sono tutti testo rivolto all'utente.
_BLOCCHI = {
    ".ts": (r"/\*.*?\*/",), ".tsx": (r"/\*.*?\*/",), ".js": (r"/\*.*?\*/",),
    ".ps1": (r"<#.*?#>",),
}
_RIGA = {
    ".ts": r"//[^\n]*", ".tsx": r"//[^\n]*", ".js": r"//[^\n]*",
    # un # attaccato alle virgolette apre una stringa scritta in un file (.env.locale): è testo, non un commento
    ".sh": r"(?m)(?:^|(?<=\s))#[^\n]*", ".ps1": r"(?m)(?:^|(?<=\s))#[^\n]*", ".yml": r"#[^\n]*",
    # avviatori del desktop: `rem` e `::` nei .bat di Windows, `#` nei .command di macOS (sono script di shell)
    ".bat": r"(?im)^[ \t]*(?:rem\b|::)[^\n]*", ".command": r"#[^\n]*",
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


def _docstring_interna(nodo: ast.AST) -> ast.AST | None:
    """La docstring del nodo se resta in italiano; None se non c'è o se FastAPI la pubblica in /docs (rotte e modelli
    Pydantic), e quindi la legge chi usa il programma."""
    if not isinstance(nodo, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) or not nodo.body:
        return None
    primo = nodo.body[0]
    if not (isinstance(primo, ast.Expr) and isinstance(primo.value, ast.Constant)):
        return None
    if isinstance(nodo, ast.ClassDef) and any(getattr(b, "id", "") == "BaseModel" for b in nodo.bases):
        return None
    for decoratore in getattr(nodo, "decorator_list", []):
        chiamata = decoratore.func if isinstance(decoratore, ast.Call) else decoratore
        if isinstance(chiamata, ast.Attribute) and getattr(chiamata.value, "id", "") in ("router", "app"):
            return None
    return primo.value


def righe_python(testo: str) -> list[str]:
    """Una riga per ogni riga del sorgente, con il solo testo delle stringhe che vi cominciano: niente commenti,
    niente docstring interne. Dall'albero sintattico, perché un `#` in una stringa non è un commento."""
    albero = ast.parse(testo)
    interne = {id(d) for nodo in ast.walk(albero) if (d := _docstring_interna(nodo)) is not None}
    righe = [""] * (testo.count("\n") + 1)
    for nodo in ast.walk(albero):
        if isinstance(nodo, ast.Constant) and isinstance(nodo.value, str) and id(nodo) not in interne:
            righe[nodo.lineno - 1] += " " + " ".join(_COMMENTO_SQL.sub("", nodo.value).split())
    return righe


def trova_italiano(testo: str) -> list[str]:
    """Parole italiane trovate nel testo, minuscole, in ordine di comparsa e senza ripetizioni."""
    trovate: list[str] = []
    pulito = _OPZIONE.sub("", _PREFISSO_NON.sub("", _COLLEGAMENTO.sub("", testo)))
    for originale in _PAROLA.findall(pulito):
        if len(originale) < 4 and originale.isupper() or originale == "Del":  # sigle: *.IL, UN, DEL; il tasto Del
            continue
        parola = originale.lower()
        if parola in PAROLE and parola not in trovate:
            trovate.append(parola)
    return trovate


def _e_un_test(percorso: Path) -> bool:
    """I test sono per chi sviluppa: nel progetto le loro descrizioni sono in italiano, e restano tali."""
    return (".test." in percorso.name or percorso.name.startswith("test_") or "tests" in percorso.parts
            or percorso.parent.name == "test")


def _file_da_controllare(argv: list[str]) -> list[Path]:
    file = [Path(a) for a in argv] if argv else [
        p for schema in PERCORSI for p in sorted(RADICE.glob(schema))
        if p.relative_to(RADICE).as_posix() not in ECCEZIONI
    ]
    return [p for p in file if not _e_un_test(p)]


def main(argv: list[str]) -> int:
    """0 se nessun file contiene italiano, 1 altrimenti; stampa percorso, riga e parole."""
    sporchi = 0
    for percorso in _file_da_controllare(argv):
        try:
            testo = percorso.read_text(encoding="utf-8-sig", errors="replace")  # i .ps1 hanno il BOM
        except OSError as errore:  # file illeggibile: è un difetto del controllo, non del testo
            print(f"{percorso}: non leggibile ({errore})", file=sys.stderr)
            sporchi += 1
            continue
        suffisso = percorso.suffix.lower()
        righe = righe_python(testo) if suffisso == ".py" else senza_commenti(testo, suffisso).splitlines()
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
