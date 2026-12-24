"""Consenso tra i metodi di validazione: punteggio globale 0–100, discordanze, regioni problematiche.

Tre livelli, calcolati con ciò che il rapporto contiene: un metodo assente non penalizza, semplicemente non
entra nel conto.

1. **Punteggio globale.** Ogni metodo disponibile viene portato su 0–100 con una funzione lineare a tratti
   (punti in `METHODS`, ciascuno con la sua fonte) e i valori si combinano in una media pesata sui soli metodi
   disponibili. Le scale sono costruite perché la soglia "affidabile" della letteratura cada a 70 e quella
   "problematica" a 40: così le fasce (buona ≥ 70, intermedia 40–70, scarsa < 40) hanno lo stesso significato
   per ogni metodo e per il consenso.
2. **Concordanza.** Due metodi discordano quando uno è in fascia buona e l'altro in fascia scarsa; la frase
   spiega che cosa misura ciascuno e come leggere la differenza.
3. **Consenso per residuo.** Per ogni residuo, i metodi che lo segnalano (`SIGNALS`); le regioni problematiche
   sono tratti di almeno 3 residui segnalati da almeno 2 metodi, con un residuo non segnalato tollerato tra due
   segnalati.
4. **Disordine predetto** (F5.5, `disorder_signal`): le regioni disordinate lunghe predette dalla sequenza della
   struttura (FoldIndex, `domain/disorder`) sono residui "attesi poco affidabili". È un segnale informativo: non
   entra nel punteggio globale, né tra i metodi che segnalano un residuo, né nel conteggio delle regioni
   problematiche; spiega quelle che vi cadono dentro (`expected`), come la coda disordinata di una proteina
   costruita da MODELLER senza template.
5. **Accordo con una predizione esterna** (F9.3, `predictor_method`, `predictor_signal`): solo se l'utente ha eseguito
   il confronto con ESMFold o AlphaFold DB (job `predict`, `domain/prediction.assess`). Entra nel punteggio come metodo
   informativo con peso dichiarato e basso (`PREDICTOR_WEIGHT`): misura l'accordo con un'altra predizione, non con la
   realtà. Per residuo è informativo come il disordine: non conta fra i metodi delle regioni problematiche, ma segna
   (`predictor_overlap`) quelle in cui il modello diverge da una predizione sicura. Senza confronto il risultato è
   identico a prima (nessun metodo in più, nemmeno fra i mancanti).

Il voto A–D (`domain/grading`) non cambia: il consenso è un campo in più del rapporto.
"""

from __future__ import annotations

import re
import statistics
from dataclasses import dataclass
from typing import Optional

from . import disorder as disorder_mod
from . import perresidue
from . import prediction as prediction_mod

# 2: campo `disorder` e regioni problematiche con `expected`/`disorder_overlap` (F5.5). Il campo `predictor` (F9.3)
# c'è solo con un confronto e non cambia la versione: senza confronto il risultato è lo stesso della versione 2.
VERSION = 2

GOOD = 70.0  # fascia buona: normalizzato ≥ 70
POOR = 40.0  # fascia scarsa: normalizzato < 40
BANDS = (("good", GOOD), ("intermediate", POOR), ("poor", float("-inf")))


@dataclass(frozen=True)
class Method:
    key: str
    label: str
    # (valore grezzo, punteggio 0–100) in ordine crescente di valore grezzo; fuori dall'intervallo si satura
    points: tuple[tuple[float, float], ...]
    weight: float
    scope: str  # "geometry" | "energy" | "fold": serve alle frasi di discordanza
    measures: str
    source: str
    digits: int = 2


# Scale e pesi dichiarati. Pesi: QMEAN pesa di più perché combina quattro potenziali (torsioni, solvatazione,
# coppie Cβ e di tutti gli atomi) ed è già riferito a strutture sperimentali di pari dimensione; GA341 pesa la
# metà perché valuta solo il ripiegamento e, contenendo l'identità con il template, satura vicino a 1 per quasi
# tutti i modelli per omologia; PROCHECK pesa 0,75 perché misura i soli diedri dello scheletro, già presenti nel
# voto MakPhi. Il voto contiene anche una penalità zDOPE (al massimo 20 punti, solo sopra −1): la sovrapposizione
# con z-DOPE è parziale e si accetta.
METHODS: dict[str, Method] = {m.key: m for m in (
    Method("grade", "MakPhi grade", ((0.0, 0.0), (55.0, 40.0), (70.0, 70.0), (100.0, 100.0)), 1.0, "geometry",
           "stereochemistry (Ramachandran outliers, clashscore) and zDOPE energy",
           "domain/grading: grade D below 55, B from 70, A from 85", digits=1),
    Method("zdope", "z-DOPE", ((-2.0, 100.0), (-1.0, 70.0), (0.0, 40.0), (2.0, 0.0)), 1.0, "energy",
           "the statistical energy of all the atoms compared with native structures",
           "Shen & Sali 2006; MODELLER manual (assess_normalized_dope): below −1 models similar to native structures, "
           "positive values probably poor"),
    Method("ga341", "GA341", ((0.0, 0.0), (0.7, 70.0), (1.0, 100.0)), 0.5, "fold",
           "the correctness of the overall fold",
           "Melo et al. 2002; John & Sali 2003; MODELLER manual: from 0 (worst) to 1 (native), reliable fold above "
           "0.7"),
    Method("qmean", "QMEAN4 Z-score", ((-8.0, 0.0), (-4.0, 40.0), (-2.0, 70.0), (0.0, 100.0)), 1.5, "energy",
           "local geometry, interactions and solvation compared with experimental structures of similar size",
           "Benkert et al. 2011; SWISS-MODEL: close to 0 agreement with experimental structures, −4 or below low "
           "quality; −2 = two standard deviations from the reference structures"),
    Method("prosa", "ProSA z-score", ((-8.0, 100.0), (-6.0, 70.0), (-2.0, 40.0), (2.0, 0.0)), 1.0, "energy",
           "the pair and surface energy of the fold compared with alternative conformations",
           "Sippl 1993; Wiederstein & Sippl 2007: positive or near-zero values indicate errors (−0.60 'too high' for a "
           "native structure), −8.29 in the native range; boundary of the good band at −6 chosen by MakPhi (the native "
           "range depends on the length: it is less negative for short chains)"),
    Method("procheck", "PROCHECK (core regions)", ((50.0, 0.0), (70.0, 40.0), (90.0, 70.0), (100.0, 100.0)), 0.75,
           "geometry", "the backbone geometry (φ/ψ dihedrals in the Ramachandran regions)",
           "Laskowski et al. 1993; PROCHECK manual: over 90% in the core regions expected for structures at 2 Å or "
           "better; below 70% poor band (MakPhi choice)", digits=1),
)}

MISSING_REASON = {
    "grade": "report without a grade",
    "zdope": "it needs the DOPE computation with MODELLER",
    "ga341": "available only for the models built with MODELLER",
    "qmean": "QMEAN not computed on this structure",
    "prosa": "ProSA II not run (option or license)",
    "procheck": "PROCHECK not run",
}

# Accordo con una predizione esterna (F9.3): lDDT-Cα del modello rispetto alla predizione, sui soli residui dove la
# predizione è confidente (pLDDT ≥ 70; dove il predittore è incerto il disaccordo non dice nulla sul modello). Scala con
# le fasce del pLDDT, che è un lDDT-Cα predetto su 0–100 (Jumper et al. 2021; Tunyasuvunakool et al. 2021): 0,7 →
# 70 (confidente = fascia buona), 0,5 → 40 (molto bassa = fascia scarsa). Peso 0,25, il più basso: la predizione non è
# una misura e può sbagliare dove il modello per omologia, con un template sperimentale vicino, ha ragione.
PREDICTOR_POINTS = ((0.0, 0.0), (0.5, 40.0), (0.7, 70.0), (1.0, 100.0))
PREDICTOR_WEIGHT = 0.25
PREDICTOR_REASON = (f"confident prediction (pLDDT ≥ {prediction_mod.PLDDT_CONFIDENT:g}) on fewer than "
                    f"{prediction_mod.MIN_CONFIDENT_RESIDUES} residues: the agreement is not informative")


def predictor_method(label: str) -> Method:
    """Metodo "accordo con la predizione" del consenso, con il nome del predittore (ESMFold, AlphaFold DB)."""
    return Method("predictor", f"Agreement with {label}", PREDICTOR_POINTS, PREDICTOR_WEIGHT, "external",
                  f"the agreement with an independent prediction ({label}): lDDT-Cα where the prediction is confident",
                  "Mariani et al. 2013 (lDDT); pLDDT bands of AlphaFold DB (Tunyasuvunakool et al. 2021), which is a "
                  "predicted lDDT-Cα: 0.7 confident, below 0.5 very low; low weight chosen by MakPhi (a prediction is "
                  "not an experimental measurement)")

# Segnali per residuo: (chiave, etichetta, regola).
QMEAN_LOCAL_THRESHOLD = 0.6  # SWISS-MODEL: residui con punteggio locale sotto 0,6 di bassa qualità attesa
PROSA_THRESHOLD = 0.0  # ProSA: "valori positivi corrispondono a parti problematiche" (Wiederstein & Sippl 2007)
# Il profilo DOPE per residuo è già una media mobile su 15 residui calcolata da MODELLER (engines/modeller,
# `assess_dope(..., normalize_profile=True, smoothing_window=15)`, come nel tutorial di MODELLER): non si smussa
# di nuovo. Il profilo non ha una soglia assoluta, se ne leggono i picchi: si segnalano i residui oltre
# media + 1 deviazione standard del profilo della stessa struttura.
DOPE_WINDOW = 15
DOPE_SD_FACTOR = 1.0
DOPE_MIN_VALUES = 10
SIGNALS = (
    ("rama", "Ramachandran", "Ramachandran outlier"),
    ("clash", "clashes", "at least one severe steric contact"),
    ("dope", "DOPE", f"local DOPE (moving average over {DOPE_WINDOW} residues) above mean + 1 standard deviation"),
    ("qmean", "QMEAN", "local QMEAN score below 0.6"),
    ("prosa", "ProSA", "ProSA energy over the 10-residue window above 0"),
)
SIGNAL_LABEL = {k: label for k, label, _rule in SIGNALS}
REGION_MIN_METHODS = 2
REGION_MIN_RESIDUES = 3  # residui segnalati (il residuo tollerato non conta)
REGION_MAX_GAP = 1  # residui non segnalati tollerati tra due segnalati
# Disordine predetto: segnale informativo, fuori dal punteggio e dai metodi (domain/disorder, F5.5)
DISORDER_LABEL = "Predicted disorder"
DISORDER_RULE = (f"region of at least {disorder_mod.MIN_REGION} residues with FoldIndex < 0 (window of "
                 f"{disorder_mod.FOLDINDEX_WINDOW} residues) predicted from the sequence: expected to be unreliable; "
                 "informative, it does not enter the score")
# Una regione problematica "cade" in una regione disordinata se almeno metà dei suoi residui è disordinata predetta
DISORDER_OVERLAP = 0.5


# ---------------------------------------------------------------------------------------------- scale
def piecewise(value: float, points: tuple[tuple[float, float], ...]) -> float:
    """Interpolazione lineare a tratti; fuori dall'intervallo dei punti si satura al valore estremo."""
    pts = sorted(points)
    if value <= pts[0][0]:
        return pts[0][1]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if value <= x1:
            return y0 + (y1 - y0) * (value - x0) / (x1 - x0)
    return pts[-1][1]


def band(score: float) -> str:
    return next(name for name, threshold in BANDS if score >= threshold)


def _num(value: float, digits: int = 2) -> str:
    return f"{value:.{digits}f}".replace("-", "−")


def _join(items: list[str]) -> str:
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


# ---------------------------------------------------------------------------------------------- globale
def global_score(values: dict[str, Optional[float]], extra: tuple[Method, ...] = (),
                 reasons: Optional[dict[str, str]] = None) -> dict:
    """Media pesata dei punteggi normalizzati dei metodi disponibili (valori None o assenti esclusi).

    `extra`: metodi che valgono solo per questo rapporto (l'accordo con una predizione, F9.3), dopo quelli di
    `METHODS`; `reasons`: motivo dell'assenza dei metodi di `extra` senza valore."""
    methods, missing = [], []
    for key, m in [*METHODS.items(), *((x.key, x) for x in extra)]:
        raw = values.get(key)
        if raw is None or not isinstance(raw, (int, float)):
            missing.append({"key": key, "label": m.label, "reason": (reasons or {}).get(key) or MISSING_REASON[key]})
            continue
        norm = round(piecewise(float(raw), m.points), 1)
        methods.append({"key": key, "label": m.label, "raw": round(float(raw), 4), "normalized": norm,
                        "weight": m.weight, "band": band(norm), "measures": m.measures, "source": m.source,
                        "points": [list(p) for p in m.points]})
    total_weight = sum(m["weight"] for m in methods)
    score = round(sum(m["normalized"] * m["weight"] for m in methods) / total_weight, 1) if total_weight else None
    return {"score": score, "band": band(score) if score is not None else None, "methods_used": len(methods),
            "methods_total": len(METHODS) + len(extra), "methods": methods, "missing": missing}


_HINTS = {
    ("geometry", "energy"): "the stereochemistry is regular but the energy indicates non-native packing: possible "
                            "alignment or template error even with correct dihedrals.",
    ("energy", "geometry"): "the fold seems plausible but the local geometry (dihedrals, contacts) needs refinement: "
                            "check the loops and the flagged residues.",
    ("fold", "geometry"): "the overall fold is probably correct; the defects are local.",
    ("fold", "energy"): "the overall fold is probably correct; the defects are local or related to packing.",
    ("geometry", "fold"): "the structure is locally regular but the fold may not be reliable (GA341 also depends on "
                          "the identity with the template).",
    ("energy", "fold"): "the energy is good but the fold may not be reliable (GA341 also depends on the identity with "
                        "the template).",
    ("energy", "energy"): "the statistical potentials do not agree: confirm with the regions flagged per residue.",
    ("geometry", "geometry"): "the stereochemical criteria do not agree: check the residues outside the favored "
                              "Ramachandran regions.",
    # accordo con una predizione esterna (F9.3)
    ("external", "geometry"): "the independent prediction confirms the fold; the defects are local (stereochemistry, "
                              "contacts): refinement or loops.",
    ("external", "energy"): "the independent prediction confirms the fold, but the energy indicates non-native "
                            "packing: check the side chains and the flagged regions.",
    ("external", "fold"): "the independent prediction confirms the fold (GA341 also depends on the identity with the "
                          "template).",
    ("geometry", "external"): "the stereochemistry is regular but the model diverges from the prediction where the "
                              "latter is confident: possible alignment or template error, which the local geometry "
                              "does not see.",
    ("energy", "external"): "the energy is good but the model diverges from the prediction where the latter is "
                            "confident: check the alignment and the template in the divergent regions.",
    ("fold", "external"): "GA341 judges the fold reliable, but the model diverges from the prediction where the latter "
                          "is confident: GA341 also depends on the identity with the template.",
}


def discordances(methods: list[dict], catalog: Optional[dict[str, Method]] = None) -> list[dict]:
    """Coppie di metodi in fasce opposte (uno buono, l'altro scarso), con una frase esplicativa. `catalog`: i metodi
    (predefinito `METHODS`; con l'accordo con una predizione anche quel metodo)."""
    catalog = catalog or METHODS
    out = []
    good = [m for m in methods if m["band"] == "good"]
    poor = [m for m in methods if m["band"] == "poor"]
    for g in good:
        for p in poor:
            mg, mp = catalog[g["key"]], catalog[p["key"]]
            hint = _HINTS.get((mg.scope, mp.scope), "")
            text = (f"{mg.label} rates the model good ({_num(g['raw'], mg.digits)} → {_num(g['normalized'], 0)}/100), "
                    f"{mp.label} poor ({_num(p['raw'], mp.digits)} → {_num(p['normalized'], 0)}/100). {mg.label} "
                    f"evaluates {mg.measures}; {mp.label} evaluates {mp.measures}: {hint}")
            out.append({"good": g["key"], "poor": p["key"], "text": text.strip()})
    return out


# ---------------------------------------------------------------------------------------------- per residuo
def dope_threshold(values: list[Optional[float]]) -> Optional[float]:
    vals = [v for v in values if isinstance(v, (int, float))]
    if len(vals) < DOPE_MIN_VALUES:
        return None
    sd = statistics.pstdev(vals)
    if sd <= 0:
        return None
    return round(statistics.fmean(vals) + DOPE_SD_FACTOR * sd, 4)


def residue_flags(residues: list[dict], *, qmean_local: Optional[list[Optional[float]]] = None,
                  prosa_w10: Optional[list[Optional[float]]] = None) -> dict:
    """Segnalazioni dei metodi per ogni residuo del rapporto (stesso ordine di `residues`)."""
    n = len(residues)
    dope = [r.get("dope") for r in residues]
    threshold = dope_threshold(dope)
    available: dict[str, list[bool]] = {}
    if any(r.get("rama") is not None for r in residues):
        available["rama"] = [r.get("rama") == "outlier" for r in residues]
    available["clash"] = [(r.get("clashes") or 0) > 0 for r in residues]
    if threshold is not None:
        available["dope"] = [isinstance(v, (int, float)) and v > threshold for v in dope]
    if qmean_local and any(v is not None for v in qmean_local):
        available["qmean"] = [v is not None and v < QMEAN_LOCAL_THRESHOLD for v in qmean_local]
    if prosa_w10 and any(v is not None for v in prosa_w10):
        available["prosa"] = [v is not None and v > PROSA_THRESHOLD for v in prosa_w10]
    flags = [[k for k in available if available[k][i]] for i in range(n)]
    values: dict[str, list[Optional[float]]] = {}
    if "dope" in available:
        values["dope"] = dope
    if "qmean" in available:
        values["qmean"] = list(qmean_local or [])
    if "prosa" in available:
        values["prosa"] = list(prosa_w10 or [])
    return {
        "signals": [{"key": k, "label": label, "rule": rule, "flagged": sum(available[k])}
                    for k, label, rule in SIGNALS if k in available],
        "flags": flags,
        "counts": [len(f) for f in flags],
        "values": values,
        "dope_threshold": threshold,
    }


_NUM = re.compile(r"^-?\d+")


def _resnum_int(resnum: str) -> Optional[int]:
    m = _NUM.match(str(resnum))
    return int(m.group()) if m else None


def problem_regions(residues: list[dict], flags: list[list[str]], *, min_methods: int = REGION_MIN_METHODS,
                    min_residues: int = REGION_MIN_RESIDUES, max_gap: int = REGION_MAX_GAP) -> list[dict]:
    """Tratti di almeno `min_residues` residui segnalati da almeno `min_methods` metodi.

    Tra due residui segnalati si tollerano fino a `max_gap` residui non segnalati. Un tratto non attraversa il
    confine tra catene né un'interruzione della numerazione (residui mancanti).
    """
    hot = [i for i, f in enumerate(flags) if len(f) >= min_methods]
    groups: list[list[int]] = []
    for i in hot:
        if groups:
            prev = groups[-1][-1]
            if i - prev - 1 <= max_gap and all(_consecutive(residues[k], residues[k + 1]) for k in range(prev, i)):
                groups[-1].append(i)
                continue
        groups.append([i])
    out = []
    for g in groups:
        if len(g) < min_residues:
            continue
        start, end = g[0], g[-1]
        counts: dict[str, int] = {}
        for i in g:
            for k in flags[i]:
                counts[k] = counts.get(k, 0) + 1
        order = [k for k, _label, _rule in SIGNALS]
        methods = sorted(counts, key=lambda k: (-counts[k], order.index(k)))
        chain = residues[start]["chain"]
        first, last = residues[start]["resnum"], residues[end]["resnum"]
        span = first if first == last else f"{first}-{last}"
        labels = [SIGNAL_LABEL[k] for k in methods]
        out.append({"chain": chain, "start": first, "end": last, "start_index": start, "end_index": end,
                    "length": end - start + 1, "flagged": len(g), "methods": methods,
                    "text": f"{_join(labels)} {'flags' if len(labels) == 1 else 'flag'} {span} (chain {chain})"})
    return out


def _consecutive(a: dict, b: dict) -> bool:
    if a["chain"] != b["chain"]:
        return False
    na, nb = _resnum_int(a["resnum"]), _resnum_int(b["resnum"])
    return na is None or nb is None or 0 <= nb - na <= 1


# ---------------------------------------------------------------------------------------------- disordine predetto
def disorder_signal(residues: list[dict]) -> Optional[dict]:
    """Regioni disordinate lunghe predette dalla sequenza della struttura, allineate a `residues` (F5.5).

    FoldIndex (`domain/disorder`) si calcola per catena sulle lettere dei residui presenti nel file, nell'ordine del
    rapporto: per un modello di MODELLER è la sequenza intera del bersaglio; in una struttura sperimentale con residui
    mancanti la finestra scorre sui soli residui presenti (approssimazione). None senza residui.
    """
    n = len(residues)
    if not n:
        return None
    scores: list[Optional[float]] = [None] * n
    flags = [False] * n
    blocks: list[list[int]] = []  # tratti contigui della stessa catena
    for i, r in enumerate(residues):
        if blocks and residues[blocks[-1][-1]].get("chain") == r.get("chain"):
            blocks[-1].append(i)
        else:
            blocks.append([i])
    regions = []
    for block in blocks:
        seq = "".join((str(residues[i].get("aa") or "X")[:1]).upper() for i in block)
        values, mask = disorder_mod.residue_mask(seq)
        for k, i in enumerate(block):
            scores[i] = None if values[k] is None else round(values[k], 4)
            flags[i] = mask[k]
        for a, b in disorder_mod.ranges(mask):
            i0, i1 = block[a], block[b]
            chain = residues[i0].get("chain")
            first, last = residues[i0].get("resnum"), residues[i1].get("resnum")
            span = first if first == last else f"{first}-{last}"
            regions.append({"chain": chain, "start": first, "end": last, "start_index": i0, "end_index": i1,
                            "length": b - a + 1, "text": f"{span} (chain {chain})"})
    flagged = sum(flags)
    if regions:
        text = (f"{DISORDER_LABEL} from the sequence ({disorder_mod.METHOD}) in {_join([r['text'] for r in regions])}: "
                f"{flagged} residues ({_num(100 * flagged / n, 0)}%), expected to be unreliable. This is an "
                "informative signal: it does not lower the score and does not count among the methods.")
    else:
        text = (f"No long disordered region predicted from the sequence ({disorder_mod.METHOD}, at least "
                f"{disorder_mod.MIN_REGION} residues with FoldIndex < 0).")
    return {"key": "disorder", "label": DISORDER_LABEL, "rule": DISORDER_RULE, "method": disorder_mod.METHOD,
            "informative": True, "scores": scores, "flags": flags, "flagged": flagged,
            "fraction": round(flagged / n, 4), "regions": regions, "text": text,
            "limits": list(disorder_mod.LIMITS)}


def annotate_regions(regions: list[dict], disorder: Optional[dict]) -> None:
    """Segna le regioni problematiche che cadono in una regione disordinata predetta (almeno metà dei residui):
    `disorder_overlap` (residui in comune), `expected` e la spiegazione nel testo."""
    flags = (disorder or {}).get("flags") or []
    for region in regions:
        span = range(region["start_index"], region["end_index"] + 1)
        overlap = sum(1 for i in span if i < len(flags) and flags[i])
        region["disorder_overlap"] = overlap
        region["expected"] = bool(overlap) and overlap >= DISORDER_OVERLAP * region["length"]
        if region["expected"]:
            region["text"] += ", in a predicted disordered region (expected to be unreliable)"


# ---------------------------------------------------------------------------------------------- predizione esterna
def predictor_signal(residues: list[dict], assessment: dict) -> dict:
    """Confronto con una predizione (F9.3, `domain/prediction.assess`) allineato a `residues`: lDDT del residuo
    rispetto alla predizione, pLDDT della predizione, residui che divergono dove la predizione è sicura (`flags`),
    regioni divergenti con gli indici del rapporto. Informativo: non entra fra i metodi delle regioni problematiche.

    I residui si abbinano per (catena, numero): il confronto riguarda una catena, gli altri restano senza valore."""
    n = len(residues)
    index = {(str(r.get("chain")), str(r.get("resnum"))): i for i, r in enumerate(residues)}
    lddt: list[Optional[float]] = [None] * n
    plddt_values: list[Optional[float]] = [None] * n
    flags = [False] * n
    for row in assessment.get("residues") or []:
        i = index.get((str(row.get("chain")), str(row.get("resnum"))))
        if i is None:
            continue
        lddt[i], plddt_values[i] = row.get("lddt"), row.get("plddt")
        flags[i] = bool(row.get("divergent") and row.get("confident"))
    regions = []
    for r in assessment.get("regions") or []:
        chain = str(r.get("chain"))
        start, end = index.get((chain, str(r.get("start")))), index.get((chain, str(r.get("end"))))
        if start is None or end is None:
            continue
        regions.append({**{k: r.get(k) for k in ("chain", "start", "end", "length", "lddt_mean", "plddt_mean",
                                                 "confidence", "text", "tone")},
                        "start_index": start, "end_index": end})
    label = assessment.get("label") or "prediction"
    return {"key": "predictor", "label": f"Agreement with {label}", "predictor": assessment.get("predictor"),
            "job_id": assessment.get("job_id"), "informative": True, "status": assessment.get("status"),
            "tone": assessment.get("tone"), "text": assessment.get("summary"),
            "rule": (f"lDDT-Cα of the residue with respect to the prediction below {prediction_mod.LDDT_DIVERGENT:g} "
                     f"where the prediction is confident (pLDDT ≥ {prediction_mod.PLDDT_CONFIDENT:g}); informative, it "
                     "does not count among the methods of the problem regions"),
            "lddt": lddt, "plddt": plddt_values, "flags": flags, "flagged": sum(flags), "regions": regions,
            "tm_score": assessment.get("tm_score"), "lddt_confident": assessment.get("lddt_confident")}


def annotate_predictor(regions: list[dict], signal: dict) -> None:
    """Segna le regioni problematiche in cui il modello diverge da una predizione sicura (`predictor_overlap`)."""
    flags = signal.get("flags") or []
    label = str(signal.get("label") or "").replace("Agreement with ", "") or "the prediction"
    for region in regions:
        overlap = sum(1 for i in range(region["start_index"], region["end_index"] + 1) if i < len(flags) and flags[i])
        region["predictor_overlap"] = overlap
        if overlap:
            region["text"] += f"; here the model also diverges from {label}, which is confident there"


# ---------------------------------------------------------------------------------------------- rapporto
def compute(report: dict, *, qmean: Optional[dict] = None, modeller: Optional[dict] = None,
            predictor: Optional[dict] = None) -> dict:
    """Consenso di un rapporto di `engines/quality.analyze`, più QMEAN e i risultati di MODELLER se disponibili.

    `qmean`: risultato di un job qmean (`qmean4_z`, `local`); `modeller`: voce di models.json (`ga341`,
    `zdope`). Lo zDOPE del rapporto (calcolato sulla struttura) prevale su quello di MODELLER. `predictor`: esito
    del confronto con una predizione esterna (`domain/prediction.assess`, F9.3), solo se l'utente lo ha eseguito;
    senza, il risultato non cambia.
    """
    residues = report.get("residues") or []
    dope = report.get("dope") or {}
    procheck = ((report.get("procheck") or {}).get("ramachandran") or {})
    modeller = modeller or {}
    values = {
        "grade": (report.get("grade") or {}).get("score"),
        "zdope": dope.get("zscore") if dope.get("zscore") is not None else modeller.get("zdope"),
        "ga341": modeller.get("ga341"),
        "qmean": (qmean or {}).get("qmean4_z"),
        "prosa": (report.get("prosa") or {}).get("zscore"),
        "procheck": procheck.get("core"),
    }
    extra: tuple[Method, ...] = ()
    if predictor is not None:  # F9.3: solo con un confronto eseguito dall'utente
        extra = (predictor_method(str(predictor.get("label") or "prediction")),)
        # confronto non conclusivo (predizione sicura su troppo pochi residui): metodo fra i mancanti, con il motivo
        conclusive = predictor.get("status") != "inconclusive"
        values["predictor"] = predictor.get("lddt_confident") if conclusive else None
    result = global_score(values, extra, {"predictor": PREDICTOR_REASON})
    warnings = []
    q_local, q_warn = perresidue.qmean_local(residues, (qmean or {}).get("local"))
    p_w10, p_warn = perresidue.prosa_window(residues, (report.get("prosa") or {}).get("profile"))
    warnings += [w for w in (q_warn, p_warn) if w]
    per_residue = residue_flags(residues, qmean_local=q_local, prosa_w10=p_w10)
    regions = problem_regions(residues, per_residue["flags"])
    # disordine predetto: spiega le regioni problematiche, non cambia punteggio, segnali né regioni
    disorder = disorder_signal(residues)
    annotate_regions(regions, disorder)
    signal = predictor_signal(residues, predictor) if predictor is not None else None
    if signal is not None:
        annotate_predictor(regions, signal)
    if result["methods_used"] == 1:
        warnings.append("Only one method available: the consensus coincides with that method.")
    out = {
        "version": VERSION,
        **result,
        "discordances": discordances(result["methods"], {**METHODS, **{m.key: m for m in extra}}),
        "per_residue": per_residue,
        "regions": regions,
        "disorder": disorder,
        "thresholds": {"good": GOOD, "poor": POOR, "qmean_local": QMEAN_LOCAL_THRESHOLD,
                       "prosa_window": PROSA_THRESHOLD, "dope_window": DOPE_WINDOW,
                       "dope_sd_factor": DOPE_SD_FACTOR, "region_min_methods": REGION_MIN_METHODS,
                       "region_min_residues": REGION_MIN_RESIDUES, "region_max_gap": REGION_MAX_GAP,
                       "disorder_threshold": disorder_mod.THRESHOLD, "disorder_window": disorder_mod.FOLDINDEX_WINDOW,
                       "disorder_min_region": disorder_mod.MIN_REGION, "disorder_overlap": DISORDER_OVERLAP},
        "warnings": warnings,
    }
    if signal is not None:
        out["predictor"] = signal
    return out
