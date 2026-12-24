"""Risultati salvati da MakPhi fino alla 5.x, quando i valori enumerati erano parole italiane.

Dalla 6.0.0 il programma è in inglese, e anche i valori che pilotano colori, conteggi e ordinamenti (fascia del
consenso, esito di un ligando, plausibilità di un'interfaccia…) sono parole inglesi. I risultati già salvati non si
riscrivono: si convertono alla lettura, qui e in un solo posto, così il resto del programma e l'interfaccia conoscono
solo i valori di oggi. Le frasi salvate restano com'erano.

La conversione lavora sul testo JSON, prima di interpretarlo: riguarda solo le chiavi elencate (un progetto chiamato
"media" resta "media") e per i risultati nuovi costa una sola passata di ricerca.
"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

# "hotspot" (scansione alla alanina) e "rank_band" (fascia di un template nel risultato di una ricerca) portano
# gli stessi valori di "level" e "band", ma con la loro chiave: senza di loro un risultato vecchio si
# leggerebbe metà in inglese e metà in italiano nella stessa schermata
KEYS = ("band", "rank_band", "status", "dockq_class", "confidence", "level", "hotspot", "verdict", "role")
VALUES = {
    # consenso fra i metodi e punteggio dei template
    "buona": "good", "intermedia": "intermediate", "scarsa": "poor",
    # interfacce dei complessi (DockQ)
    "alta": "high", "media": "medium", "accettabile": "acceptable", "non riprodotta": "not reproduced",
    "nuova": "new", "non valutabile": "not assessable",
    # plausibilità di un'interfaccia; "compatibile" anche nel confronto di una riesecuzione
    "bassa": "low", "incerta": "uncertain", "compatibile": "compatible",
    # confronto con una predizione
    "concordano": "agree", "divergenze locali": "local divergences", "ripiegamento diverso": "different fold",
    "non conclusivo": "inconclusive", "sicura": "confident", "molto incerta": "very uncertain",
    # ligandi, distanze dei donatori e siti del template
    "buono": "good", "da controllare": "to be checked", "problematico": "problematic",
    "troppo corta": "too short", "corta": "short", "lunga": "long", "nella norma": "normal", "insolito": "unusual",
    "senza riferimento": "no reference", "conservato": "conserved", "sostituito": "replaced", "perso": "lost",
    "non modellato": "not modeled", "non allineato": "not aligned",
    # rifinitura, riesecuzioni, hot spot, atomi delle interazioni, template complementari
    "meglio": "better", "peggio": "worse", "invariato": "unchanged",
    "identico": "identical", "equivalente": "equivalent", "diverso": "different",
    "probabile": "probable", "possibile": "possible",
    "catena principale": "backbone", "catena laterale": "side chain",
    "principale": "primary", "complementare": "complementary",
}

# conteggi per esito e per gruppo di residui: qui la parola italiana era la chiave
COUNT_KEYS = {
    "buono": "good", "da controllare": "to be checked", "problematico": "problematic",
    "apolari": "apolar", "polari": "polar", "carichi": "charged", "altri": "other",
}
# metadati dei template in libreria (`<id>.meta.json`)
TEMPLATE_VALUES = {
    "caricamento utente": "user upload",
    "modello predetto, non struttura sperimentale": "predicted model, not an experimental structure",
    "Modello predetto (AlphaFold)": "Predicted model (AlphaFold)",
    "Modello predetto (ESMFold)": "Predicted model (ESMFold)",
}
_ASSEMBLY_SOURCE = re.compile(r"^assemblaggio (\S+) di (\S+)$")

# `"chiave": "valore"` con le virgolette del JSON: dentro una stringa sarebbero precedute da una barra rovesciata
_PAIR = re.compile(rf'"({"|".join(KEYS)})"(\s*:\s*)"({"|".join(sorted(VALUES, key=len, reverse=True))})"')
_COUNT = re.compile(rf'"({"|".join(COUNT_KEYS)})"(\s*:)')


def modern_text(text: str) -> str:
    """Testo JSON di un risultato con i valori enumerati di oggi."""
    text = _PAIR.sub(lambda m: f'"{m[1]}"{m[2]}"{VALUES[m[3]]}"', text)
    return _COUNT.sub(lambda m: f'"{COUNT_KEYS[m[1]]}"{m[2]}', text)


def template_meta(meta: dict) -> dict:
    """Metadati di un template con provenienza, metodo e nota di oggi (gli altri campi vengono dal file)."""
    out = dict(meta)
    for key in ("source", "method", "note"):
        value = out.get(key)
        if isinstance(value, str):
            out[key] = _ASSEMBLY_SOURCE.sub(r"assembly \1 of \2", TEMPLATE_VALUES.get(value, value))
    return out


def read_json(path: Path) -> Any:
    """Come `storage.read_json` (None se il file manca o non si legge), con i valori enumerati di oggi."""
    try:
        return json.loads(modern_text(path.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        return None
