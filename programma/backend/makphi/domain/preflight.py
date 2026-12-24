"""Controlli preventivi prima di avviare un calcolo (F8a): logica pura, nessun I/O.

Ogni controllo produce esiti `{"level", "code", "message", "suggestion"}` (più campi facoltativi: `group`, `template`):

- `error`: il calcolo verrebbe rifiutato o fallirebbe di sicuro (licenza MODELLER assente, template che dopo il
  ritaglio pLDDT resta sotto il minimo, disco senza lo spazio per i risultati): l'interfaccia disattiva l'avvio;
- `warning`: il calcolo parte, ma il risultato rischia di essere poco affidabile o il job di non arrivare in fondo
  (zona crepuscolare, regioni disordinate scoperte, spazio scarso, tempo oltre il timeout): l'interfaccia chiede
  conferma («Avvia comunque»);
- `info`: da sapere, senza conseguenze sul risultato (tempo stimato, dati inviati a un servizio remoto, strumenti
  facoltativi assenti mentre gli altri girano).

I fatti (stato delle licenze e degli strumenti, spazio libero, stato di QMEAN, copertura del bersaglio…) li raccoglie
`services/preflight.py`; qui ci sono solo le regole, con le fonti delle soglie. Le stime dei tempi vengono dalle
misure della sezione Prestazioni di docs/ARCHITETTURA.md (`tests/perf_timing.py`, `test_preflight_calibration`).
"""

from __future__ import annotations

import math
from typing import Iterable, Optional

from . import plddt, template_rank

LEVELS = ("error", "warning", "info")
_RANK = {level: n for n, level in enumerate(LEVELS)}

# ---------------------------------------------------------------------------------------------- identità e copertura
# Baker & Šali 2001 (Science 294:93): sotto il 30% di identità i modelli per omologia sono di bassa accuratezza e gli
# errori di allineamento diventano la fonte d'errore principale; dal 50% alta accuratezza. La zona crepuscolare vera e
# propria dipende dalla lunghezza allineata (curva di Rost 1999, `template_rank.rost_threshold`): sotto la curva
# l'identità non basta a dimostrare l'omologia.
LOW_ACCURACY_IDENTITY = 30.0
# Copertura del bersaglio sotto il 40%: la maggior parte del modello sarebbe costruita senza vincoli dal template. È
# la soglia di copertura predefinita della pipeline (filtro della zona crepuscolare) e il confine della fascia scarsa
# della copertura nel punteggio dei template (domain/template_rank.py).
LOW_COVERAGE = 40.0
# Punteggio del template (domain/template_rank.py) sotto 40: fascia scarsa.
POOR_TEMPLATE_SCORE = template_rank.MIN_COMPLEMENT_SCORE

# ---------------------------------------------------------------------------------------------- ritaglio pLDDT
# Template AlphaFold: con meno di MIN_TRIMMED_RESIDUES residui dopo il ritaglio la modellazione si rifiuta
# (`modeller.prepare_template`, codice `plddt_too_few`); se il ritaglio toglie più della metà dei residui del modello
# predetto, AlphaFold è confidente solo su una minoranza della catena (spesso una proteina in buona parte disordinata)
# e il resto del bersaglio resterà senza vincoli.
PLDDT_TRIM_MOST = 0.5

# ---------------------------------------------------------------------------------------------- tempi
# Tempi misurati (ARCHITETTURA.md, Prestazioni; container di test, Intel i3-1115G4 con 4 CPU logiche): ubiquitina di
# lievito (76 residui) su 1UBQ, raffinamento "fast", secondi. Il costo della costruzione cresce più che linearmente con
# i residui (4.3.0): fino a 300 residui sembra lineare, oltre no. Misure ripetute (scripts/benchmark_tempi.py e
# analisi_tempi.py, 3 ripetizioni per punto, coefficiente di variazione sotto il 6 %; dati in bench_out/tempi): sul server
# (christopher, 100–5000 residui, template 3IU0 ripetuto) un modello costa 5 s a 100 residui, 131 s a 1000, 439 s a 2000,
# 1945 s a 4000, 3328 s a 5000, cioè ~L^1,5 per modello e ~L^2 per le restrizioni nella media, con la pendenza che cresce
# ancora con la lunghezza; una legge di potenza adattata su tutto l'intervallo sbaglia del 25 % a 4000 residui. Il modello che le
# segue entro ±16 % è lineare più quadratico, (1 − β)·s + β·s² con s = residui / 76 (coppie di atomi entro le distanze di
# taglio, più termini che crescono con le coppie di residui): a 76 residui vale 1, così le costanti misurate qui sotto
# restano quelle. β viene dal fit sul server (minimi quadrati sugli errori relativi, coefficienti non negativi, 12
# lunghezze × 1 e 2 modelli) riportato alla velocità del portatile, che sulle lunghezze in comune (300, 600, 1000) è più
# veloce del 17 %: restrizioni 0,42 (0,193·s² su 0,46), modello 0,132 (0,303·s² su 2,29). Errore sulle mediane fra −17 %
# e +17 %; oltre 4000 residui le restrizioni crescono ancora più in fretta (a 5000, con un modello, la stima è il 17 %
# sotto la misura), sempre dentro l'intervallo da metà al doppio che si mostra (ESTIMATE_SPREAD).
REFERENCE_RESIDUES = 76
T_PREPARE = 0.02  # preparazione del template
T_ALIGN = 0.34  # script di allineamento (align2d)
T_STARTUP = 0.26  # avvio di MODELLER e lettura dell'allineamento
T_RESTRAINTS = 0.46  # restrizioni: modello 1 (2,75 s) meno un modello successivo (2,29 s)
T_MODEL = 2.29  # ogni modello, raffinamento "fast"
RESTRAINTS_QUADRATIC = 0.42  # quota quadratica delle restrizioni a 76 residui (β)
MODEL_QUADRATIC = 0.132  # quota quadratica di un modello a 76 residui (β)
# avvio dei worker della modalità parallela di MODELLER (processi e connessioni): misurato sul server, m modelli con m
# worker (2, 4, 8 a 300 residui; 4 a 1000) costano 1–2 s più di un modello in serie alla stessa lunghezza
T_WORKERS = 2.0
T_QUALITY = 1.22  # analisi di qualità di un modello (DOPE, mkdssp, PROCHECK, ProSA in parallelo)
T_QUALITY_BASIC = 1.23  # analisi di un elemento di pipeline (senza PROCHECK e ProSA)
QUALITY_MODELS_PARALLEL = 3  # come services/compute.QUALITY_MODELS_PARALLEL
# Tempo di un modello rispetto a "fast" (livelli in engines/modeller.REFINEMENT_SCRIPT), misurato nello stesso processo
# con i livelli alternati (mediana di 3 giri, `test_preflight_calibration`, 2 modelli): processo model.py meno avvio e
# restrizioni, diviso per 2 modelli: very_fast 0,56 s, fast 2,30, normal 3,27, thorough 9,58 per modello. Sul solo
# modello successivo i rapporti sono 0,25, 1,60 e 4,18: con "normal" (dinamica refine.fast) il tempo di un modello varia
# più da un modello all'altro, e la media dei due rappresenta meglio un job di più modelli.
REFINEMENT_FACTOR = {"very_fast": 0.24, "fast": 1.0, "normal": 1.42, "thorough": 4.17}
REFINEMENT_LABEL = {"very_fast": "very fast", "fast": "fast", "normal": "standard", "thorough": "thorough"}
# Le misure vengono da un portatile a 4 CPU logiche: un altro processore, l'emulazione x86 su Apple Silicon o altri
# calcoli in corso cambiano i tempi. L'intervallo mostrato va da metà al doppio della stima.
ESTIMATE_SPREAD = 2.0
# Tempi di ricerca per motore (secondi, per sequenza): MMseqs2 misurato (indice locale 2,3 s, senza indice 12 s);
# NCBI QBlast da 1 a 5 minuti (le linee guida di NCBI chiedono di interrogare lo stato al più una volta al minuto);
# RCSB, BLAST+ e AlphaFold DB con l'accessione: pochi secondi (non misurati, ordine di grandezza).
SEARCH_SECONDS = {
    "rcsb": (2.0, 15.0),
    "ncbi": (60.0, 300.0),
    "local": (2.0, 30.0),
    "mmseqs": (2.3, 12.0),
    "mmseqs_noindex": (12.0, 22.0),
    "alphafold": (2.0, 15.0),
    "alphafold_blast": (60.0, 300.0),
}
# Stima oltre metà del timeout dei processi: con l'incertezza di un fattore 2 il processo potrebbe superarlo.
TIMEOUT_MARGIN = 0.5

# ---------------------------------------------------------------------------------------------- servizi remoti
# Linee guida di NCBI per l'interfaccia URL di BLAST (Common URL API, "Usage guidelines"): una richiesta ogni 10 s al
# massimo, stato di un RID al più una volta al minuto, e oltre 50 ricerche da lanciare di sera (21–5, ora della
# costa est degli USA) o nel fine settimana; NCBI può limitare chi non le rispetta.
NCBI_MANY_SEARCHES = 50

# ---------------------------------------------------------------------------------------------- spazio su disco
# Byte scritti da un job model (misura di `test_preflight_calibration`, 5 modelli "fast", analisi estesa del migliore):
#   76 residui: risultati 3103 KiB (modelli 329, rapporto di qualità 60, altro 2714), intermedi di MODELLER 855 KiB;
#   304 residui: risultati 4861 KiB (modelli 1308, rapporto 209, altro 3344), intermedi 3168 KiB.
# Quindi: modelli PDB 880 byte per residuo e per modello (circa 8 atomi pesanti da 81 byte); per il modello analizzato
# 3600 byte per residuo (rapporto JSON e uscite di PROCHECK e DOPE che crescono con i residui); una parte fissa di circa
# 2,5 MiB (soprattutto i grafici PostScript di PROCHECK, poi log, script, allineamento). Gli intermedi di MODELLER
# (restrizioni .rsr, traiettorie .D, violazioni .V, .ini, .sch) restano nello scratch fino alla fine del job: 2300 byte
# per residuo e per modello, attribuendo prudentemente anche le restrizioni (una per job) ai singoli modelli.
RESULT_BYTES_PER_RESIDUE_MODEL = 880
ANALYSIS_BYTES_PER_RESIDUE = 3600
SCRATCH_BYTES_PER_RESIDUE_MODEL = 2300
JOB_BASE_BYTES = int(2.5 * 1024 ** 2)
# Sotto lo spazio stimato il salvataggio finale non riesce e il job fallisce dopo aver calcolato tutto (errore).
# Avviso sotto 1 GiB (o sotto 10 volte la stima, se più grande): la cartella dati ospita anche il database SQLite
# con il suo WAL, le cache delle risposte remote e dei calcoli (fino a 20 MB per voce) e i template scaricati da
# altri job nello stesso momento (un mmCIF di un grande complesso pesa decine di MB); lo scratch le cartelle di
# lavoro di tutti i job attivi. Scelta MakPhi.
DISK_WARNING_FLOOR = 1024 ** 3
DISK_WARNING_FACTOR = 10

# ---------------------------------------------------------------------------------------------- pipeline
# Disordine delle sequenze della pipeline: calcolato solo fino a questo totale di residui (FoldIndex è lineare, circa
# 1 s ogni 500 000 residui in Python).
PIPELINE_DISORDER_MAX_RESIDUES = 500_000


# ---------------------------------------------------------------------------------------------- utilità
def check(level: str, code: str, message: str, suggestion: Optional[str] = None, **extra) -> dict:
    """Un esito: livello (`error`, `warning`, `info`), codice stabile, messaggio e suggerimento in italiano."""
    if level not in _RANK:
        raise ValueError(f"unknown level: {level}")
    out = {"level": level, "code": code, "message": message, "suggestion": suggestion}
    out.update({k: v for k, v in extra.items() if v is not None})
    return out


def ordered(checks: Iterable[dict]) -> list[dict]:
    """Errori, poi avvisi, poi informazioni; a parità l'ordine in cui sono stati prodotti."""
    items = list(checks)
    return [c for _n, c in sorted(enumerate(items), key=lambda p: (_RANK[p[1]["level"]], p[0]))]


def counts(checks: Iterable[dict]) -> dict:
    out = {level: 0 for level in LEVELS}
    for c in checks:
        out[c["level"]] += 1
    return out


def _n(value: float, digits: int = 1) -> str:
    return f"{value:.{digits}f}"


def fmt_seconds(seconds: float) -> str:
    """"45 s", "3 min", "1 h 20 min", "2 giorni"."""
    s = max(0.0, float(seconds))
    if s < 60:
        return f"{max(1, round(s))} s"
    if s < 3600:
        return f"{round(s / 60)} min"
    if s < 48 * 3600:
        h, m = divmod(round(s / 60), 60)
        return f"{h} h" + (f" {m} min" if m else "")
    return f"{round(s / 86400)} days"


def fmt_bytes(n: float) -> str:
    units = ("B", "KB", "MB", "GB", "TB")
    value, unit = float(n), 0
    while value >= 1024 and unit < len(units) - 1:
        value /= 1024
        unit += 1
    return f"{_n(value, 0 if unit < 2 else 1)} {units[unit]}"


# ---------------------------------------------------------------------------------------------- MODELLER
def modeller_checks(status: dict, *, required: bool = True, purpose: str = "the modeling") -> list[dict]:
    """MODELLER non utilizzabile. `status` = `LicenseService.status()["modeller"]` (configured, available, message).

    `required` falso (analisi di qualità con il DOPE): l'analisi prosegue senza DOPE, quindi è un avviso."""
    if status.get("available"):
        return []
    message = str(status.get("message") or "")
    if "no module named" in message.lower() or "interpreter not found" in message.lower():
        code, text = "modeller_not_installed", ("MODELLER is not installed or the specified interpreter does not find "
                                                "it.")
        hint = "Specify in Settings a Python interpreter with MODELLER (it is already installed in the container)."
    elif not status.get("configured"):
        code, text = "modeller_license_missing", "The MODELLER license key is missing."
        hint = ("Enter the key in Settings → Licenses (free for academic use: "
                "https://salilab.org/modeller/registration.html).")
    else:
        code = "modeller_license_invalid"
        text = "MODELLER does not accept the configured license key" + (f": {message}" if message else ".")
        hint = "Check the key in Settings → Licenses."
    if required:
        return [check("error", code, f"{text} Without MODELLER {purpose} cannot start.", hint)]
    return [check("warning", "dope_unavailable", f"{text} The analysis will continue without DOPE: grade and consensus "
                                                 "without zDOPE.", hint)]


# ---------------------------------------------------------------------------------------------- validazione
def invalid(code: str, message: str, suggestion: Optional[str] = None) -> dict:
    """Richiesta che la rotta di avvio rifiuterebbe (stessa validazione, stesso messaggio)."""
    return check("error", code or "invalid_request", message, suggestion)


# ---------------------------------------------------------------------------------------------- template
def template_availability(template_id: str, *, in_library: bool, downloadable: Optional[str]) -> list[dict]:
    """Template assente dalla libreria: si scarica all'avvio (codice PDB, id AlphaFold) o è un errore."""
    if in_library:
        return []
    if downloadable:
        return [check("info", "template_download",
                      f"Template {template_id} is not in the library: the job will download it from {downloadable} (an "
                      "internet connection is required).", template=template_id)]
    return [check("error", "template_missing", f"Template {template_id} is not in the library.",
                  "Download it or upload it from the Template library.", template=template_id)]


def similarity_checks(templates: list[dict], coverage: Optional[float]) -> list[dict]:
    """Identità e copertura dei template sul bersaglio.

    `templates`: {label, identity (%), aligned (coppie allineate), source} per template; `coverage`: copertura
    complessiva del bersaglio (%) dei template usati insieme. Identità sotto la curva di Rost per la lunghezza
    allineata → avviso (zona crepuscolare); sopra ma sotto il 30% → informazione (bassa accuratezza attesa, Baker &
    Šali 2001); copertura sotto il 40% → avviso.
    """
    out: list[dict] = []
    for t in templates:
        identity, aligned = t.get("identity"), t.get("aligned")
        if identity is None:
            continue
        threshold = template_rank.rost_threshold(aligned if aligned else None)
        where = f"over {int(aligned)} aligned residues" if aligned else "(aligned length unknown)"
        if identity < threshold:
            out.append(check(
                "warning", "twilight_zone",
                f"{t['label']}: identity {_n(identity)}% {where}, below the Rost twilight zone curve ({_n(threshold)}% "
                "for this length): the homology is not demonstrated and alignment errors are likely.",
                "Check the alignment (Confidence mode, PIR editor), look for a better template with NCBI BLAST or "
                "consider an AlphaFold DB model.", template=t["label"]))
        elif identity < LOW_ACCURACY_IDENTITY:
            out.append(check(
                "info", "low_identity",
                f"{t['label']}: identity {_n(identity)}% {where}: below 30% homology models have low accuracy and "
                "alignment errors matter more than everything else (Baker & Šali 2001).",
                "Check the alignment in the critical regions (loops, active site) before trusting the model.",
                template=t["label"]))
    if coverage is not None and coverage < LOW_COVERAGE:
        out.append(check(
            "warning", "low_coverage",
            f"The templates cover {_n(coverage)}% of the target: most of the model would be built without restraints "
            "from the template (unreliable).",
            "Add templates that cover the rest of the target or model only the covered part."))
    return out


def rank_checks(hits: list[dict]) -> list[dict]:
    """Punteggio dei template scelti nella ricerca da cui vengono (domain/template_rank.py): fascia scarsa = avviso."""
    out = []
    for h in hits:
        score = h.get("rank_score")
        if not isinstance(score, (int, float)) or score >= POOR_TEMPLATE_SCORE:
            continue
        weak = sorted((r for r in h.get("rank_reasons") or [] if r.get("score") is not None and r.get("weight")),
                      key=lambda r: r["score"])[:2]
        why = "; ".join(f"{r['label']} {_n(r['score'], 0)}/100" for r in weak)
        out.append(check("warning", "template_score_poor",
                         f"{h.get('template_id')}: score {_n(score)}/100 in the search (poor band"
                         + (f": {why}" if why else "") + ").",
                         "Compare it with the other candidates of the search: the recommended ones are at the top.",
                         template=h.get("template_id")))
    return out


def plddt_checks(trims: list[dict]) -> list[dict]:
    """Ritaglio dei template predetti: {template, chains, threshold (None = ritaglio spento), total, kept, below,
    empty (catene senza residui sopra soglia), low (residui sotto 70, per il ritaglio spento), predictor (di
    `plddt.predictor`: i testi dicono AlphaFold o ESMFold, o «modello predetto»)}."""
    out = []
    for t in trims:
        tid = t["template"]
        named = plddt.predicted_source(t.get("predictor"), tid)  # "AlphaFold DB", "ESMFold" o None
        what = f"{named} model" if named else "predicted model"
        source = named or "the predictor"
        if t.get("threshold") is None:
            low = int(t.get("low") or 0)
            if low:
                out.append(check(
                    "warning", "plddt_untrimmed",
                    f"{tid}: {what} used without trimming, with {low} of {t['total']} residues at pLDDT < "
                    f"{plddt.DEFAULT_THRESHOLD:g}: MODELLER will also receive restraints from conformations predicted "
                    "with low confidence (often disordered regions).",
                    f"Turn the trimming of the residues with pLDDT < {plddt.DEFAULT_THRESHOLD:g} back "
                    "on.", template=tid))
            continue
        threshold, total, kept = float(t["threshold"]), int(t["total"]), int(t["kept"])
        removed = total - kept
        if t.get("empty"):
            out.append(check("error", "plddt_too_few",
                             f"{tid}: no residue of chain {', '.join(t['empty'])} has pLDDT ≥ {threshold:g}.",
                             "Remove the chain or lower the pLDDT threshold.", template=tid))
        elif removed and kept < plddt.MIN_TRIMMED_RESIDUES:
            out.append(check("error", "plddt_too_few",
                             f"{tid}: removing the residues with pLDDT < {threshold:g} leaves {kept} out of {total} "
                             f"(minimum {plddt.MIN_TRIMMED_RESIDUES}): the {what} is unreliable in this region.",
                             "Lower the pLDDT threshold or turn off the trimming, or look for another template.",
                             template=tid))
        elif removed > PLDDT_TRIM_MOST * total:
            out.append(check("warning", "plddt_trim_most",
                             f"{tid}: trimming at pLDDT {threshold:g} removes {removed} residues out of {total} "
                             f"({_n(100.0 * removed / total, 0)}%): {source} is confident only for a minority of the "
                             "chain and the rest of the target will have no restraints from the template.",
                             "Check the disordered regions of the target or look for an experimental template.",
                             template=tid))
        elif removed:
            where = f" ({t['ranges']})" if t.get("ranges") else ""
            out.append(check("info", "plddt_trim",
                             f"{tid}: the trimming removes {removed} residues with pLDDT < {threshold:g} or "
                             f"isolated{where}, leaving {kept} of {total}.", template=tid))
    return out


# ---------------------------------------------------------------------------------------------- copertura (F5.5)
COVERAGE_LEVEL = {"warn": "warning", "info": "info"}


def coverage_checks(assessment: Optional[dict]) -> list[dict]:
    """Avvisi di `disorder.coverage_assessment` (regioni disordinate e domini fuori dalla copertura) come esiti del
    gruppo `coverage`: l'interfaccia li mostra con CoverageAlerts. Il suggerimento accompagna il primo avviso."""
    if not assessment:
        return []
    out, suggestion = [], assessment.get("suggestion")
    for w in assessment.get("warnings") or []:
        level = COVERAGE_LEVEL.get(w.get("tone"), "info")
        hint = suggestion if level == "warning" and suggestion else None
        if hint:
            suggestion = None
        out.append(check(level, w.get("kind") or "coverage", w.get("text") or "", hint, group="coverage"))
    return out


# ---------------------------------------------------------------------------------------------- strumenti facoltativi
def optional_tool_checks(requested: dict[str, bool], usable: dict[str, Optional[str]]) -> list[dict]:
    """PROCHECK e ProSA chiesti per l'analisi estesa. `usable[tool]` = None se utilizzabile, altrimenti il motivo.

    Se nessuno degli strumenti chiesti può girare l'opzione non ha effetto: avviso; se uno gira e l'altro no,
    informazione (l'analisi prosegue e il rapporto lo dice)."""
    wanted = [k for k, v in requested.items() if v]
    missing = [k for k in wanted if usable.get(k)]
    if not missing:
        return []
    level = "warning" if len(missing) == len(wanted) else "info"
    labels = {"procheck": "PROCHECK", "prosa": "ProSA II"}
    out = []
    for tool in missing:
        out.append(check(level, f"{tool}_unavailable", f"{labels.get(tool, tool)} will not be run: {usable[tool]}",
                         "Settings → Licenses (ProSA) or → Tools; or turn off the option."
                         if tool == "prosa" else "Check the installation in Settings → Tools, or turn off the option."))
    return out


# ---------------------------------------------------------------------------------------------- tempi
def modeling_seconds(residues: int, models: int, refinement: str = "fast", quality: str = "best",
                     extended: bool = True, workers: int = 1, lanes: int = 1) -> float:
    """Tempo stimato di un job model (secondi): template, allineamento, costruzione dei modelli, analisi di qualità.
    `lanes`: worker della costruzione in parallelo (`building_seconds`)."""
    scale = max(1, int(residues)) / REFERENCE_RESIDUES
    build = building_seconds(residues, models, refinement, lanes)
    per_quality = scale * (T_QUALITY if extended else T_QUALITY_BASIC)
    if quality == "all":
        lanes = max(1, min(QUALITY_MODELS_PARALLEL, int(workers), int(models)))
        analysis = math.ceil(max(1, int(models)) / lanes) * per_quality
    elif quality == "none":
        analysis = 0.0
    else:
        analysis = per_quality
    return T_PREPARE + T_ALIGN * max(1.0, scale) + build + analysis


def building_seconds(residues: int, models: int, refinement: str = "fast", lanes: int = 1) -> float:
    """Tempo del solo processo di costruzione dei modelli (model.py): è quello che il timeout dei processi limita.
    `lanes` > 1: modelli costruiti da altrettanti worker (modalità parallela), più l'avvio dei worker."""
    scale = max(1, int(residues)) / REFERENCE_RESIDUES
    models = max(1, int(models))
    lanes = max(1, min(int(lanes), models))
    rounds = math.ceil(models / lanes)
    return (T_STARTUP + (T_WORKERS if lanes > 1 else 0.0)
            + T_RESTRAINTS * growth(scale, RESTRAINTS_QUADRATIC)
            + rounds * T_MODEL * REFINEMENT_FACTOR.get(refinement, 1.0) * growth(scale, MODEL_QUADRATIC))


def growth(scale: float, quadratic: float) -> float:
    """Costo relativo a `scale` volte i residui di riferimento: (1 − β)·s + β·s², 1 a 76 residui."""
    return (1.0 - quadratic) * scale + quadratic * scale * scale


def modeling_lanes(models: int, workers: int, parallel: bool = True) -> int:
    """Worker della costruzione in parallelo di un job model: uno per modello, non oltre i job di calcolo in
    parallelo delle Impostazioni (gli slot del budget di CPU); 1 con un solo modello o in modalità seriale."""
    if not parallel or int(models) < 2:
        return 1
    return max(1, min(int(models), int(workers)))


MODELING_BASIS = ("Estimate from the times measured on a laptop with 4 logical CPUs (Intel i3-1115G4, 76-residue "
                  "ubiquitin) and from repeated measurements up to 4000 residues: the time grows more than linearly "
                  "with the residues. On another computer, under x86 emulation or with other computations running it "
                  "can vary by a factor of 2.")
SEARCH_BASIS = ("Typical engine times: MMseqs2 measured (2.3 s with the local index, 12 s without), NCBI BLAST 1 to 5 "
                "minutes, RCSB, BLAST+ and AlphaFold DB with the accession a few seconds.")


def estimate(seconds: float, low: Optional[float] = None, high: Optional[float] = None, *, detail: str = "",
             basis: str = MODELING_BASIS) -> dict:
    """Stima del tempo con l'intervallo (predefinito: da metà al doppio) e la sua base."""
    lo = seconds / ESTIMATE_SPREAD if low is None else low
    hi = seconds * ESTIMATE_SPREAD if high is None else high
    return {"seconds": round(seconds, 1), "low": round(lo, 1), "high": round(hi, 1), "detail": detail,
            "basis": basis}


def runtime_checks(est: dict, *, process_seconds: Optional[float] = None, timeout_seconds: Optional[float] = None,
                   what: str = "The computation") -> list[dict]:
    """Tempo stimato (informazione) e rischio di superare il timeout dei processi (avviso)."""
    text = (f"{what} takes about {fmt_seconds(est['seconds'])} ({fmt_seconds(est['low'])} to "
            f"{fmt_seconds(est['high'])})" + (f": {est['detail']}" if est.get("detail") else "") + ".")
    out = [check("info", "estimated_time", text)]
    if process_seconds is not None and timeout_seconds and process_seconds > TIMEOUT_MARGIN * timeout_seconds:
        out.append(check(
            "warning", "timeout_risk",
            f"Building the models takes about {fmt_seconds(process_seconds)} in a single process and the process "
            f"timeout is {fmt_seconds(timeout_seconds)}: given the uncertainty of the estimate it could exceed it and "
            "the job would fail.",
            "Reduce the number of models or the refinement, or increase the timeout in Settings → General."))
    return out


def pipeline_estimate(items: int, *, residues: int, models: int, refinement: str, quality: bool, extended: bool,
                      search: Optional[tuple[float, float]], parallel: int, templates: int = 0) -> dict:
    """Pipeline: (ricerca + modellazione) per sequenza × sequenze / elementi in parallelo.

    `templates` > 0: pipeline M × N, `items` sequenze modellate ciascuna su `templates` template (un elemento per
    coppia, senza ricerca, ognuno con la sua analisi di qualità se richiesta)."""
    if templates:
        pairs = items * templates
        model = modeling_seconds(residues, models, refinement, "best" if quality else "none", extended)
        lanes = max(1, min(int(parallel), max(1, pairs)))
        seconds = math.ceil(max(1, pairs) / lanes) * model
        detail = (f"{items} {'sequence' if items == 1 else 'sequences'} × {templates} "
                  f"{'template' if templates == 1 else 'templates'} = {pairs} {'model' if pairs == 1 else 'models'} of "
                  f"{residues} residues on average, {lanes} in parallel, {models} "
                  f"{'model' if models == 1 else 'models'} each")
        return estimate(seconds, seconds / ESTIMATE_SPREAD, seconds * ESTIMATE_SPREAD, detail=detail,
                        basis=MODELING_BASIS)
    model = modeling_seconds(residues, models, refinement, "best" if quality else "none", extended)
    lanes = max(1, min(int(parallel), max(1, int(items))))
    s_lo, s_hi = search or (0.0, 0.0)
    rounds = math.ceil(max(1, items) / lanes)
    seconds = rounds * (model + (s_lo + s_hi) / 2)
    low = rounds * (model / ESTIMATE_SPREAD + s_lo)
    high = rounds * (model * ESTIMATE_SPREAD + s_hi)
    detail = (f"{items} {'sequence' if items == 1 else 'sequences'} of {residues} residues on average, {lanes} in "
              f"parallel, {models} {'model' if models == 1 else 'models'} each")
    return estimate(seconds, low, high, detail=detail,
                    basis=MODELING_BASIS + (f" {SEARCH_BASIS}" if search else ""))


def mixed_search_time(ranges: list[tuple[float, float]]) -> Optional[tuple[float, float]]:
    """Intervallo medio per sequenza di ricerche con tempi diversi (AlphaFold DB con e senza accessione)."""
    if not ranges:
        return None
    return (sum(r[0] for r in ranges) / len(ranges), sum(r[1] for r in ranges) / len(ranges))


def pipeline_alphafold_checks(items: int, without_accession: int) -> list[dict]:
    """Pipeline con AlphaFold DB: le sequenze con l'accessione nell'intestazione (sp|ACC|NOME) mandano a EBI solo
    l'accessione; le altre passano da NCBI BLAST su Swiss-Prot."""
    with_accession = items - without_accession
    parts = []
    if with_accession:
        parts.append(f"{with_accession} with the UniProt accession in the header (only the accession is sent to EBI)")
    if without_accession:
        parts.append(f"{without_accession} without: for these the sequence is sent to NCBI BLAST on Swiss-Prot (1 to 5 "
                     "minutes each)")
    return [check("info", "pipeline_alphafold", "AlphaFold DB (predicted models, not experimental structures): "
                  + "; ".join(parts) + ".",
                  "\"Use the project sequences\" adds the header sp|ACC|NAME to the sequences imported from "
                  "UniProt." if without_accession else None)]


# ---------------------------------------------------------------------------------------------- spazio su disco
def modeling_bytes(residues: int, models: int, analysed: int) -> tuple[int, int]:
    """(risultati nella cartella dati, file nello scratch durante il job) di un job model, in byte."""
    n, m = max(1, int(residues)), max(1, int(models))
    results = JOB_BASE_BYTES + n * (m * RESULT_BYTES_PER_RESIDUE_MODEL + max(0, int(analysed)) *
                                    ANALYSIS_BYTES_PER_RESIDUE)
    scratch = results + n * m * SCRATCH_BYTES_PER_RESIDUE_MODEL
    return results, scratch


def disk_checks(*, data_free: Optional[int], data_need: int, scratch_free: Optional[int], scratch_need: int,
                same_disk: bool = False) -> list[dict]:
    """Spazio libero nella cartella dati e nello scratch rispetto a quello stimato per il job."""
    out = []
    places = [("data", "in the data folder", data_free, data_need)]
    if same_disk:
        places = [("data", "in the data folder (on the same disk as the scratch)", data_free,
                   data_need + scratch_need)]
    else:
        places.append(("scratch", "in the scratch (job working volume)", scratch_free, scratch_need))
    for key, where, free, need in places:
        if free is None:
            continue
        if free < need:
            out.append(check("error", f"disk_full_{key}",
                             f"Free space {where}: {fmt_bytes(free)}; the job requires about {fmt_bytes(need)}. Saving "
                             "the results would not succeed and the job would fail once the computation is finished.",
                             "Free up space (Settings → Space and temporary files: cleanup, old jobs) or use a larger "
                             "disk."))
        elif free < max(DISK_WARNING_FLOOR, DISK_WARNING_FACTOR * need):
            out.append(check("warning", f"disk_low_{key}",
                             f"Free space {where}: {fmt_bytes(free)} (the job requires about {fmt_bytes(need)}). The "
                             "database, the caches and the other running jobs write to the same disk.",
                             "Free up space in Settings → Space and temporary files."))
    return out


# ---------------------------------------------------------------------------------------------- QMEAN
def qmean_checks(*, mode: str, status: Optional[dict], memory_problem: Optional[str], fallback: bool,
                 remote_consent: bool, email: bool) -> list[dict]:
    """QMEAN locale (memoria, database, servizio) o SWISS-MODEL (consenso ed email), con il fallback facoltativo."""
    remote_ok = remote_consent and email

    def remote_problem() -> Optional[dict]:
        if not remote_consent:
            return check("error", "qmean_remote_disabled",
                         "Sending to SWISS-MODEL is not allowed.",
                         "Enable it in Settings → General (the coordinates of the model leave the computer).")
        if not email:
            return check("error", "email_required", "QMEAN on SWISS-MODEL requires your email address.",
                         "Set it in Settings → General.")
        return None

    if mode == "remote":
        problem = remote_problem()
        if problem:
            return [problem]
        return [check("info", "qmean_remote", "The model will be sent to SWISS-MODEL (public service, usually a few "
                                              "minutes): the coordinates leave the computer.")]
    status = status or {}
    reason = memory_problem or (None if status.get("available") else
                                (status.get("message") or "local QMEAN service not available."))
    if reason:
        code = "qmean_memory" if memory_problem else "qmean_unavailable"
        text = f"Local QMEAN cannot be used: {reason}"
        if fallback and remote_ok:
            return [check("warning", code, text + " The job will fall back to SWISS-MODEL: the coordinates will leave "
                                                  "the computer.")]
        if fallback:
            problem = remote_problem()
            return [check("error", code, text + " The SWISS-MODEL fallback is on but " +
                          ("the consent to send is "
                           "missing." if not remote_consent else "the email address is missing."),
                          problem["suggestion"] if problem else None)]
        hint = ("Increase the memory of Docker or choose a smaller version of the database; or turn on the SWISS-MODEL "
                "fallback." if memory_problem else
                "Connect the disk with UniClust30/UniRef30 and restart MakPhi, or turn on the SWISS-MODEL fallback.")
        return [check("error", code, text, hint)]
    out = []
    db = (status.get("uniclust") or {}).get("prefix")
    out.append(check("info", "qmean_local",
                     f"Local QMEAN{f' with {db}' if db else ''}: from a few minutes to over half an hour per model "
                     "(HHblits on the database)."))
    slots = status.get("slots") or 1
    if status.get("busy") or status.get("queued"):
        out.append(check("info", "qmean_busy",
                         "The local QMEAN service is running another computation: this one will stay queued (one "
                         "computation at a time)." if slots <= 1 else
                         f"The local QMEAN service has all {slots} slots busy: this computation will stay queued."))
    return out


# ---------------------------------------------------------------------------------------------- ricerca
def search_checks(engine: str, facts: dict) -> list[dict]:
    """Motore di ricerca dei template: strumenti e database locali, servizi remoti e dati che lasciano il computer.

    `facts`: blastp, pdbaa (database BLAST+), mmseqs, mmseqs_db, mmseqs_index (bool), email (bool), accession (str,
    solo AlphaFold DB)."""
    if engine == "local":
        if not facts.get("blastp"):
            return [check("error", "blast_missing", "BLAST+ (blastp) is not installed: the local search cannot "
                                                    "start.", "Use RCSB or MMseqs2.")]
        if not facts.get("pdbaa"):
            return [check("error", "pdbaa_missing", "The local pdbaa database is missing.",
                          "Download it in Settings → Databases, or use RCSB.")]
        return []
    if engine == "mmseqs":
        if not facts.get("mmseqs"):
            return [check("error", "mmseqs_missing", "MMseqs2 is not installed.", "Use RCSB or local BLAST+.")]
        if not facts.get("mmseqs_db"):
            return [check("error", "mmseqs_database_missing", "The MMseqs2 database is not prepared.",
                          "Settings → Databases → Prepare MMseqs2 (requires pdbaa), or use RCSB.")]
        if not facts.get("mmseqs_index"):
            return [check("info", "mmseqs_no_index",
                          "The fast MMseqs2 index is not on this computer: each search takes about 12 s instead of 2.3 "
                          "s (measurements in ARCHITETTURA.md).",
                          "Settings → Databases → Index on this computer.")]
        return []
    if engine == "ncbi":
        out = [check("info", "remote_ncbi", "NCBI BLAST: the sequence is sent to the NCBI servers; the search takes 1 "
                                            "to 5 minutes (the status is checked once a minute, as NCBI asks).")]
        if not facts.get("email"):
            out.append(check("info", "ncbi_email", "NCBI asks for a contact address for automated searches.",
                             "Set your email address in Settings → General."))
        return out
    if engine == "alphafold":
        if facts.get("accession"):
            return [check("info", "remote_alphafold", f"AlphaFold DB: only the accession {facts['accession']} is sent "
                                                      "to EBI; the models are predicted, not experimental structures.")]
        return [check("info", "alphafold_blast",
                      "AlphaFold DB without a UniProt accession: the sequence is sent to NCBI BLAST on Swiss-Prot to "
                      "find the most similar proteins (1 to 5 minutes).",
                      "Specify the UniProt accession, if you know it: its models are used directly.")]
    return []


def search_time(engine: str, facts: dict) -> tuple[float, float]:
    """Intervallo del tempo di una ricerca (secondi) per il motore scelto."""
    if engine == "mmseqs" and not facts.get("mmseqs_index"):
        return SEARCH_SECONDS["mmseqs_noindex"]
    if engine == "alphafold" and not facts.get("accession"):
        return SEARCH_SECONDS["alphafold_blast"]
    return SEARCH_SECONDS.get(engine, SEARCH_SECONDS["rcsb"])


def pipeline_remote_checks(*, engine: str, items: int, ncbi_searches: int, parallel: int) -> list[dict]:
    """Pipeline con molte ricerche su NCBI (motore NCBI, o AlphaFold DB per le sequenze senza accessione)."""
    if engine not in ("ncbi", "alphafold") or ncbi_searches <= 0:
        return []
    out = []
    if ncbi_searches > NCBI_MANY_SEARCHES:
        out.append(check(
            "warning", "ncbi_many_searches",
            f"The pipeline will send {ncbi_searches} searches to NCBI BLAST ({items} sequences): the NCBI guidelines "
            f"ask to run more than {NCBI_MANY_SEARCHES} searches in the evening (9 pm–5 am, US Eastern time) or on "
            "weekends, and NCBI can throttle those who do not follow them. Each search takes 1 to 5 minutes.",
            "Use a local engine (MMseqs2, BLAST+) or RCSB; with AlphaFold DB specify the accessions in the headers "
            "(sp|ACC|NAME, \"Use the project sequences\")."))
    if parallel > 1:
        out.append(check("info", "ncbi_parallel",
                         f"{min(parallel, items)} NCBI searches start together: NCBI asks for at most one request "
                         "every 10 seconds, so with many sequences 1 parallel item is preferable."))
    return out


def pipeline_disorder_checks(disordered: list[str], analysed: int, total: int) -> list[dict]:
    """Sequenze della pipeline con regioni disordinate lunghe (FoldIndex): nei modelli saranno poco affidabili se il
    template non le copre (i template si scelgono solo durante la pipeline)."""
    out = []
    if disordered:
        names = ", ".join(disordered[:5]) + (f" and {len(disordered) - 5} more" if len(disordered) > 5 else "")
        out.append(check("info", "pipeline_disorder",
                         f"{len(disordered)} {'sequence has' if len(disordered) == 1 else 'sequences have'} long "
                         f"predicted disordered regions (FoldIndex): {names}. If the template does not cover them, in "
                         "the model they will be extended segments without structural meaning."))
    if analysed < total:
        out.append(check("info", "pipeline_disorder_partial",
                         f"Disorder assessed on the first {analysed} sequences of {total} (time limit of the checks)."))
    return out


# ---------------------------------------------------------------------------------------------- predizione (F9.3)
# Tempi del servizio pubblico di ESMFold misurati a mano il 1° ottobre 2026: 1,0 s per l'ubiquitina (76 residui), 19 s
# per un'altra sequenza di 50 residui (il servizio ha una coda: conta il carico più della lunghezza). Si aggiungono fino
# a 3 tentativi con pause di 5 e 10 s sugli errori temporanei, quindi l'intervallo arriva a 2 minuti. AlphaFold DB con
# l'accessione: pochi secondi (come la ricerca, `SEARCH_SECONDS`). Il confronto con il modello (ricerca del TM-score,
# GDT e lDDT integrati) richiede meno di 0,1 s su 1UBQ e qualche secondo a 400 residui (Confronto strutturale in
# ARCHITETTURA.md: 5000 coppie in circa 18 s, lineare nella ricerca).
PREDICT_SECONDS = {"esmfold": (1.0, 120.0), "alphafold": SEARCH_SECONDS["alphafold"], "cached": (0.1, 1.0)}
COMPARE_SECONDS = (0.1, 5.0)
# Byte scritti da un job predict: predizione PDB circa 660 byte per residuo (ESM Atlas, ubiquitina: 50 181 byte per 76
# residui e 601 atomi), PDB sovrapposto con le due catene circa il doppio, risultato JSON con la tabella delle coppie e
# i residui del confronto circa 600 byte per residuo; più log e parametri (64 KiB).
PREDICT_BYTES_PER_RESIDUE = 3 * 660 + 600
PREDICT_BASE_BYTES = 64 * 1024
PREDICT_BASIS = ("ESMFold: times of the public service measured by hand (1 to 19 s, including the service queue) plus "
                 "the retries; AlphaFold DB with the accession: a few seconds; built-in comparison: less than one "
                 "second for 1UBQ.")


def predict_checks(*, predictor: str, consent: bool, service: Optional[str], length: int, cached: Optional[str],
                   compare: bool, accession: Optional[str], in_library: bool = False) -> list[dict]:
    """Predizione esterna: consenso all'invio (ESMFold: la sequenza lascia il computer), rete e cache, confronto.

    `cached`: data della predizione già in cache per la sequenza e il servizio (nessuna richiesta), altrimenti None."""
    out = []
    if predictor == "esmfold":
        if not consent:
            out.append(check("error", "esmfold_remote_disabled",
                             "Sending the sequences to ESMFold is not allowed.",
                             "Give your consent with \"Compare with a prediction\" or in Settings → General: the "
                             "sequence (not the coordinates) leaves the computer and is sent to the ESMFold service."))
        elif cached:
            out.append(check("info", "esmfold_cached",
                             f"ESMFold prediction already cached for this sequence (received on {cached[:10]}): no "
                             "request to the service."))
        else:
            out.append(check("info", "remote_esmfold",
                             f"The sequence ({length} residues) is sent to the ESMFold service ({service}): an "
                             "internet connection is required; the public service has a queue and may be slow or "
                             "unavailable.",
                             "If the service does not respond, try again later or specify another address in Settings "
                             "→ General."))
    elif in_library:
        out.append(check("info", "alphafold_in_library",
                         f"The AlphaFold DB model {accession} is already in the library: no request to EBI."))
    else:
        out.append(check("info", "remote_alphafold",
                         f"AlphaFold DB: only the accession {accession} is sent to EBI (an internet connection is "
                         "required); the model is also saved in the template library."))
    if not compare:
        out.append(check("info", "predict_no_compare",
                         "No structure to compare: the job saves only the prediction."))
    return out


def predict_sequence_checks(*, origin: Optional[str], warning: Optional[str], gaps: int, length: int) -> list[dict]:
    """Sequenza ricavata da una catena interrotta (`domain/prediction.chain_sequence`): avviso se i tratti sarebbero
    uniti (predizione di una proteina che non esiste vicino alle giunzioni), informazione se si invia la sequenza
    completa del file (SEQRES)."""
    if warning:
        return [check("warning", "predict_sequence_gaps", warning,
                      "Paste the complete sequence of the chain (SEQRES of the file or UniProt entry) in the Sequence "
                      "field of the start dialog.")]
    if origin == "seqres":
        return [check("info", "predict_sequence_seqres",
                      f"The chain has {gaps} {'break' if gaps == 1 else 'breaks'}: the complete sequence in the file "
                      f"is sent (SEQRES, {length} residues), not only the residues with coordinates; the comparison "
                      "pairs the residues by sequence.")]
    return []


def predict_estimate(predictor: str, *, cached: bool, compare: bool, length: int) -> dict:
    """Tempo del job predict: predizione (o cache) più il confronto con il modello."""
    lo, hi = PREDICT_SECONDS["cached" if cached else predictor]
    if compare:
        lo, hi = lo + COMPARE_SECONDS[0], hi + COMPARE_SECONDS[1]
    what = "from the cache" if cached else ("ESMFold service" if predictor == "esmfold" else "AlphaFold DB")
    return estimate(math.sqrt(lo * hi), lo, hi, basis=PREDICT_BASIS,
                    detail=f"{length} residues, {what}" + (", comparison with the model" if compare else ""))


def predict_bytes(length: int) -> int:
    """Byte scritti da un job predict (risultati; lo scratch contiene gli stessi file)."""
    return PREDICT_BASE_BYTES + max(1, int(length)) * PREDICT_BYTES_PER_RESIDUE


# ---------------------------------------------------------------------------------------------- coda
def queue_checks(active: int, workers: int) -> list[dict]:
    if active < max(1, workers):
        return []
    return [check("info", "queue_busy",
                  f"{active} active jobs with {workers} parallel compute {'job' if workers == 1 else 'jobs'}: this one "
                  "will wait in the queue (searches, alignments and short analyses take precedence).")]


# ---------------------------------------------------------------------------------------------- mutagenesi (F9.2)
# Tempi misurati sullo stesso portatile (container di sviluppo, 4 CPU logiche), 1UBQ (76 residui) e dimero sintetico
# (152): un modello di mutante (costruzione, ottimizzazione e DOPE) 1,2 s con 76 residui e 1,55 s con 152, quindi
# 0,85 + 0,0046 s per residuo; avvio dello script 1 s; indicatori strutturali (SASA, interazioni, DSSP di due modelli)
# 0,01 s per residuo. Job `mutate` su 1UBQ: 10–15 s senza energia (misurati 9,7–14,9), 80 s con l'energia di OpenMM
# (quattro minimizzazioni, due alla volta: 8 + 0,8 s per residuo, misurata solo su 1UBQ).
T_MUTANT_MODEL = 0.85
T_MUTANT_MODEL_RESIDUE = 0.0046
T_MUTATE_STARTUP = 1.0
T_MUTATION_INDICATORS_RESIDUE = 0.01
T_MUTATION_ENERGY = 8.0
T_MUTATION_ENERGY_RESIDUE = 0.8
SCAN_LANE_SLOWDOWN = 0.25
# Spazio: due modelli PDB (880 byte per residuo, come i modelli di MODELLER), due rapporti di qualità senza PROCHECK
# (circa 2000 byte per residuo), con l'energia quattro PDB in più fra minimizzati e copie (3500 byte per residuo);
# nello scratch i 6 modelli dei semi finché non si sceglie il migliore.
MUTATION_BASE_BYTES = 100 * 1024
MUTATION_BYTES_PER_RESIDUE = 2 * RESULT_BYTES_PER_RESIDUE_MODEL + 2 * 2000
MUTATION_ENERGY_BYTES_PER_RESIDUE = 3500
MUTATION_SCRATCH_BYTES_PER_RESIDUE = 6 * RESULT_BYTES_PER_RESIDUE_MODEL
MUTATION_BASIS = ("Estimate from the times measured on a laptop with 4 logical CPUs (1UBQ and a synthetic dimer of "
                  "it), linear in the residues: on another computer, under x86 emulation or with other computations "
                  "running it can vary by a factor of 2; the OpenMM energy was measured only on 1UBQ.")


def mutation_site_seconds(residues: int, *, energy: bool = False, models: int = 3) -> float:
    """Tempo di una variante (selvatico + mutante, `models` modelli ciascuno) con gli indicatori ed eventualmente
    l'energia: un sito della scansione, o il cuore di un job `mutate`."""
    n = max(1, int(residues))
    build = T_MUTATE_STARTUP + 2 * models * (T_MUTANT_MODEL + T_MUTANT_MODEL_RESIDUE * n)
    out = build + T_MUTATION_INDICATORS_RESIDUE * n
    if energy:
        out += T_MUTATION_ENERGY + T_MUTATION_ENERGY_RESIDUE * n
    return out


def mutation_estimate(residues: int, *, energy: bool, mutations: int) -> dict:
    """Job `mutate`: una variante, più l'analisi di qualità di selvatico e mutante (in parallelo)."""
    scale = max(1, int(residues)) / REFERENCE_RESIDUES
    seconds = mutation_site_seconds(residues, energy=energy) + 1.5 * T_QUALITY_BASIC * scale
    detail = (f"{residues} residues, {mutations} {'substitution' if mutations == 1 else 'substitutions'}, 3 models "
              "each for wild type and mutant" + (", energy with OpenMM" if energy else ""))
    return estimate(seconds, detail=detail, basis=MUTATION_BASIS)


def scan_estimate(residues: int, sites: int, *, energy: bool, lanes: int) -> dict:
    """Job `alascan`: un sito per processo, `lanes` siti insieme (job paralleli delle Impostazioni). Con più siti
    insieme ogni sito rallenta (processori condivisi, indicatori in Python): + `SCAN_LANE_SLOWDOWN` per ogni sito in
    più dello stesso turno, misurato con 3 alla volta su 4 CPU logiche (1UBQ: 14,7 s per un turno contro 9 s di un sito
    da solo; dimero: 15,8 contro 11,8)."""
    lanes = max(1, min(int(lanes), max(1, int(sites))))
    slowdown = 1.0 + SCAN_LANE_SLOWDOWN * (lanes - 1)
    seconds = math.ceil(max(1, int(sites)) / lanes) * mutation_site_seconds(residues, energy=energy) * slowdown
    detail = (f"{sites} {'residue' if sites == 1 else 'residues'} to alanine out of {residues}, {lanes} at a time"
              + (", energy with OpenMM" if energy else ""))
    return estimate(seconds, detail=detail, basis=MUTATION_BASIS)


def mutation_bytes(residues: int, *, sites: int = 1, energy: bool = False, quality: bool = True) -> tuple[int, int]:
    """(risultati, scratch) di un job `mutate` (sites = 1) o `alascan` (senza analisi di qualità), in byte."""
    n = max(1, int(residues))
    per_site = n * (2 * RESULT_BYTES_PER_RESIDUE_MODEL + (MUTATION_ENERGY_BYTES_PER_RESIDUE if energy else 0))
    results = MUTATION_BASE_BYTES + max(1, int(sites)) * per_site + (n * 2 * 2000 if quality else 0)
    return results, results + n * MUTATION_SCRATCH_BYTES_PER_RESIDUE * max(1, int(sites))


def mutation_energy_checks(requested: bool, missing: Optional[str]) -> list[dict]:
    """Energia di OpenMM chiesta: senza OpenMM o PDBFixer il job prosegue senza (avviso); altrimenti un'informazione su
    che cosa misura."""
    if not requested:
        return []
    if missing:
        return [check("warning", "mutation_energy_unavailable",
                      f"{missing} The energy will not be computed: the estimate will use DOPE and the structural "
                      "indicators.",
                      "Turn off the option, or use the updated MakPhi Docker image.")]
    return [check("info", "mutation_energy",
                  "Energy with OpenMM: wild type, mutant and reference tripeptides minimized with the refinement "
                  "restraints (four processes). It is an energy, not a ΔΔG: it serves as an additional indicator.")]


def mutation_context_checks(ligands_near: list[str], breaks_near: list[str]) -> list[dict]:
    """Gruppi eteroatomici o interruzioni della catena vicino ai residui da mutare: il protocollo non li considera."""
    out = []
    if ligands_near:
        out.append(check("warning", "mutation_ligand_near",
                         f"Near the residues to mutate there is {', '.join(ligands_near[:6])}: MODELLER works on the "
                         "protein alone, so the estimate does not take the ligand, metal or cofactor into account.",
                         "Interpret the effect on a binding or coordination site with caution."))
    if breaks_near:
        out.append(check("info", "mutation_break_near",
                         f"Chain break near the residues to mutate ({', '.join(breaks_near[:6])}): the two segments "
                         "stay separate and no missing residue is rebuilt."))
    return out


def scan_skipped_checks(skipped: list[dict]) -> list[dict]:
    """Residui esclusi dalla scansione (glicina, prolina, alanina, non standard)."""
    if not skipped:
        return []
    names = ", ".join(f"{s.get('resname')} {s.get('chain', '').strip() or '_'}{s.get('resnum')}" for s in skipped[:8])
    return [check("info", "scan_skipped",
                  f"{len(skipped)} {'residue' if len(skipped) == 1 else 'residues'} excluded from the scan (glycine, "
                  f"proline, already alanine or non-standard): {names}" + ("…" if len(skipped) > 8 else "") + ".")]


IDENTICAL_MODELS = ("With the very fast refinement (a.very_fast() of MODELLER) the initial coordinates are not "
                    "perturbed: the {n} models are identical and the choice by DOPE is useless.")


def identical_models_checks(models: int, refinement: str) -> list[dict]:
    """Più modelli con "very_fast": MODELLER li costruisce tutti uguali (engines/modeller.REFINEMENT_SCRIPT)."""
    if refinement != "very_fast" or models <= 1:
        return []
    return [check("info", "identical_models", IDENTICAL_MODELS.format(n=models),
                  "Build 1 model, or choose at least the fast refinement for different models.")]


def single_model_checks(models: int) -> list[dict]:
    if models != 1:
        return []
    return [check("info", "single_model", "With a single model there is no choice: the best one is chosen by DOPE "
                                          "among several models built from the same alignment.",
                  "5 models, as in the basic example of the MODELLER tutorial.")]
