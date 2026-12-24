"""Riproducibilità (F9.4): regole pure del pacchetto di un job e del confronto della riesecuzione.

Il pacchetto è un archivio ZIP:

    manifest.json   versioni di MakPhi e degli strumenti, parametri completi, semi casuali, impostazioni che
                    influiscono sul risultato, input remoti con la data, elenco dei file con SHA-256 e dimensione,
                    impronta del manifest stesso (`manifest_sha256`)
    README.txt      istruzioni per rieseguire
    inputs/         parametri, sequenze, template della libreria (originali e copie preparate), allineamento PIR,
                    strutture analizzate
    outputs/        i file del job (risultato, modelli, rapporti), con lo stesso percorso relativo
    scripts/        script MODELLER eseguiti: solo documentazione, la riesecuzione li rigenera dai parametri
    log/job.log     log del calcolo, senza segreti né percorsi locali

Qui stanno le regole senza I/O: limiti e controlli dell'archivio caricato (input non fidato: percorsi, link
simbolici, nomi duplicati, bombe di decompressione), validazione e impronta del manifest, oscuramento di segreti e
percorsi, confronto dei file e delle metriche con le tolleranze dichiarate, avvisi sulle versioni e testi (README,
rapporto della riesecuzione). La lettura e la scrittura dei file sono in services/reproducibility.py.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import math
import re
import stat
import unicodedata
import zipfile
from dataclasses import dataclass, field
from pathlib import PurePosixPath
from typing import Any, Callable, Iterable, Optional

import numpy as np

from ..core.errors import AppError
from . import legacy

FORMAT = "makphi-reproducibility"
# Pacchetti di BioLoom (nome del programma fino alla 4.4.0): stesso formato, versioni nella sezione "bioloom"
LEGACY_FORMAT = "bioloom-reproducibility"
FORMAT_VERSION = 1
MANIFEST = "manifest.json"
README = "README.txt"
# Nome del file fino alla 5.x: i pacchetti già scaricati restano leggibili
LEGACY_README = "LEGGIMI.txt"
TOP_FILES = frozenset({MANIFEST, README, LEGACY_README})
TOP_DIRS = frozenset({"inputs", "outputs", "scripts", "log"})
# Prima versione in inglese: nei pacchetti precedenti testi, etichette e alcuni nomi di file sono in italiano
ENGLISH_SINCE = 6
# Cartelle e file rinominati dalla 6.0.0 (nome intero di una parte del percorso, oppure fine del nome)
_RENAMED_PARTS = {
    "siti": "sites", "openmm_selvatico": "openmm_wild_type", "openmm_mutante": "openmm_mutant",
    "openmm_rif_selvatico": "openmm_ref_wild_type", "openmm_rif_mutante": "openmm_ref_mutant",
    "rif_min.pdb": "ref_min.pdb", "frammenti_selvatico.pdb": "fragments_wild_type.pdb",
    "frammenti_mutante.pdb": "fragments_mutant.pdb", "qa_prima": "qa_before", "qa_dopo": "qa_after",
}

# Ruoli dei file nel manifest. Quelli d'ingresso servono alla riesecuzione e si estraggono; gli altri si verificano
# soltanto (checksum) e si confrontano con i file della riesecuzione.
INPUT_ROLES = frozenset({"params", "sequences", "template", "template_meta", "template_prepared", "alignment",
                         "structure", "msa", "job_result"})  # job_result: risultato di un altro job (tasche)
ROLES = INPUT_ROLES | {"output", "script", "log", "documentation"}
# Ruoli confrontati con la riesecuzione (stesso `job_path` nella cartella del nuovo calcolo)
COMPARED_ROLES = frozenset({"output", "template_prepared", "alignment", "script"})

# Tipi di job: tutti quelli con un pacchetto; fra questi, quelli che si possono rieseguire in locale. La ricerca dei
# template e QMEAN dipendono da servizi remoti o dal servizio QMEAN con UniClust30: il pacchetto ne documenta gli
# input (con la data delle richieste remote), ma la riesecuzione li dichiara non riproducibili localmente.
KIND_LABEL = {
    "model": "modeling", "loop": "loop refinement", "align2d": "MODELLER alignment",
    "quality": "quality analysis", "align": "alignment", "analysis": "structural analysis",
    "refine": "energy refinement", "pockets": "pocket detection (fpocket)",
    "electrostatics": "electrostatics (PDB2PQR + APBS)", "mutate": "in silico mutagenesis",
    "alascan": "alanine scan", "search": "template search", "qmean": "QMEAN",
    "predict": "comparison with a prediction",
}
EXPORTABLE = frozenset(KIND_LABEL)
# mutagenesi e scansione: MODELLER con gli stessi semi (domain/mutations.seeds) dà gli stessi modelli; la predizione
# viene da un servizio remoto (ESMFold) o da AlphaFold DB, come la ricerca e QMEAN: pacchetto sì, riesecuzione no
RERUNNABLE = frozenset({"model", "loop", "align2d", "quality", "align", "analysis", "refine", "pockets",
                        "electrostatics", "mutate", "alascan"})
REMOTE_KINDS = frozenset({"search", "qmean", "predict"})

# ------------------------------------------------------------------------------------------ limiti dell'archivio
# Il pacchetto caricato è un input non fidato. Limiti:
# - dimensione compressa (upload) e decompressa: i pacchetti reali sono di qualche MB (analisi di qualità di 1UBQ con
#   PROCHECK, misurata: 19 file, 2,8 MB decompressi, 0,4 MB compressi); 256 MB compressi e 1 GB decompressi lasciano
#   posto a template mmCIF grandi senza permettere di riempire il disco;
# - rapporto di compressione per file: deflate non supera circa 1032:1 (zlib, «Technical details»: «the maximum
#   compression factor is 1032:1»), ed è il rapporto che usano le bombe di decompressione. I file di MakPhi si
#   comprimono molto meno (misurati nei pacchetti di un'analisi di qualità e di una modellazione di 1UBQ: PDB 4:1,
#   PostScript di PROCHECK, rapporti JSON e log 5–10:1, il profilo DOPE di MODELLER, colonne di numeri allineate, 35:1):
#   100:1 è circa 3 volte il file più comprimibile misurato e 10 volte sotto il massimo di deflate. Il controllo vale
#   oltre 1 MB decompresso: un file piccolo molto comprimibile (un PIR con molti '-') non è un pericolo; all'esportazione
#   un file grande molto comprimibile si scrive senza compressione, così il pacchetto resta importabile;
# - numero di file, lunghezza dei nomi e profondità delle cartelle: un job ha qualche decina di file.
MAX_PACKAGE_BYTES = 256 * 1024 ** 2
MAX_TOTAL_BYTES = 1024 ** 3
MAX_ENTRY_BYTES = 512 * 1024 ** 2
MAX_RATIO = 100
RATIO_MIN_BYTES = 1024 ** 2
MAX_FILES = 5000
MAX_NAME_LENGTH = 240
MAX_DEPTH = 12
# il manifest contiene i parametri completi (un allineamento incollato per l'analisi può arrivare a 10 MB)
MAX_MANIFEST_BYTES = 32 * 1024 ** 2

# ------------------------------------------------------------------------------------------ tolleranze
# Coordinate: il formato PDB scrive x, y, z con 3 decimali (record ATOM, colonne 31–54, Real(8.3): wwPDB, «Atomic
# Coordinate Entry Format Description» 3.3). Due calcoli uguali a meno dell'arrotondamento dell'ultima cifra
# differiscono al più di 0,001 Å per coordinata, cioè √3 · 0,001 ≈ 0,0017 Å per atomo: la tolleranza è 0,002 Å sullo
# scarto massimo di un atomo (e quindi anche sull'RMSD). Il confronto è senza sovrapposizione: un modello riprodotto
# deve avere le stesse coordinate assolute (MODELLER costruisce nel sistema di riferimento del template), e una
# sovrapposizione nasconderebbe una traslazione o una rotazione.
COORD_TOLERANCE = 0.002
# Numeri dei risultati (DOPE, GA341, molpdf, energie, percentuali): |Δ| ≤ max(SCORE_ABS, SCORE_REL · |valore|). In
# doppia precisione (IEEE 754: 53 bit di mantissa, circa 16 cifre significative) le stesse somme in un ordine diverso
# differiscono di poche unità dell'ultima cifra; 1e-6 relativo assorbe queste differenze con ampio margine senza
# nascondere un calcolo diverso (il DOPE di un modello di 1UBQ, circa −8000, ha così una tolleranza di 0,008).
# SCORE_ABS = 0,001 vale per i valori vicini allo zero (z-score, frazioni).
SCORE_ABS = 1e-3
SCORE_REL = 1e-6
# Campi dei risultati che non dipendono dal calcolo: provenienza dalla cache dei calcoli, durata dei passi, numero
# di thread (OpenMM) e numero di worker della modalità parallela di MODELLER (dipende dai core liberi; i modelli
# dipendono solo dalla modalità, registrata nelle opzioni): `modeller_workers` nel risultato del job, `workers` in
# models.json, che lo script scrive solo in modalità parallela. Non entrano nel confronto.
IGNORED_KEYS = frozenset({"cached", "cached_at", "timings", "threads", "modeller_workers", "workers"})
# Testo che cambia a ogni esecuzione senza dipendere dal calcolo: data e ora che MODELLER scrive nella riga EXPDTA dei
# modelli («EXPDTA THEORETICAL MODEL, MODELLER 10.8 2026/10/01 08:19:38»), riprese dal rapporto di qualità nel metodo
# della struttura. Misurato rieseguendo lo stesso job (modellazione con la qualità estesa, analisi di qualità con
# PROCHECK): è l'unica differenza fra i file dei due job, log a parte.
_MODELLER_STAMP = re.compile(r"(MODELLER \S+) \d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}")
MAX_EXAMPLES = 5

# Base della stima del tempo nei controlli preventivi della riesecuzione
RERUN_BASIS = ("Duration of the original computation recorded in the package (from start to end, without the time in "
               "the queue): on another computer, with a different load or other versions it can change; range from "
               "half to double like the other estimates.")

# Tolleranze scientifiche per tipo di calcolo: l'esito «compatibile» distingue il rumore numerico atteso di un calcolo
# non deterministico da un risultato davvero diverso. Si applicano alle grandezze principali dichiarate qui; le altre
# differenze (grandezze derivate dalle coordinate: diedri, DOPE, profili) restano elencate nel rapporto.
# - refine: con più thread la piattaforma CPU di OpenMM somma le forze in un ordine che cambia fra le esecuzioni.
#   Misurato rieseguendo la rifinitura di 1UBQ con 3 thread (10 riesecuzioni, immagine makphi:dev, ottobre 2026): RMSD
#   della catena principale fra il modello originale e quello rieseguito 0,0035–0,020 Å (tutti gli atomi fino a
#   0,16 Å: catene laterali esposte che cambiano rotamero, fino a 1,2 Å), energia finale diversa di 2,7–41 kJ/mol su
#   circa −12 400 (≤ 0,33%), energia iniziale entro 2 kJ/mol. Le restrizioni (10 kcal·mol⁻¹·Å⁻² sulla catena
#   principale) la tengono quasi ferma: 0,05 Å è 2,5 volte lo scarto massimo misurato e resta sotto lo spostamento della
#   rifinitura stessa (0,08 Å su 1UBQ); per l'energia max(50 kJ/mol; 0,5%) copre il rumore misurato (41 kJ/mol, 0,33%)
#   senza coprire un minimo diverso (centinaia di kJ/mol). Con un thread (OPENMM_CPU_THREADS=1) l'esecuzione è identica.
# - mutate, alascan con l'energia di OpenMM (`energy`): le quattro minimizzazioni sono la stessa rifinitura, con lo
#   stesso rumore; MODELLER no (stessi semi, modelli identici). Valgono le stesse tolleranze per le strutture e per le
#   energie delle minimizzazioni, e devono restare uguali la classe stimata e il ΔDOPE (`exact`): se cambiano, il
#   risultato scientifico è diverso, qualunque sia la causa. Senza l'energia il calcolo è deterministico: nessuna
#   tolleranza scientifica.
_OPENMM_BASIS = ("noise measured by rerunning the refinement of 1UBQ with 3 threads: backbone up to 0.020 Å, final "
                 "energy up to 41 kJ/mol (0.33%)")
SCIENTIFIC_TOLERANCES = {
    "refine": {
        "what": "refinement with multithreaded OpenMM (non-deterministic order of the sums)",
        "backbone_rmsd": 0.05, "energy_abs": 50.0, "energy_rel": 0.005, "energy_keys": ("before", "after"),
        "exact": (), "requires": None, "basis": _OPENMM_BASIS,
    },
    "mutate": {
        "what": "multithreaded OpenMM minimization of the mutagenesis with the energy",
        "backbone_rmsd": 0.05, "energy_abs": 50.0, "energy_rel": 0.005,
        "energy_keys": ("e_wild_type", "e_mutant", "e_reference_wild_type", "e_reference_mutant"),
        "exact": ("class", "delta_dope"), "requires": "energy", "basis": _OPENMM_BASIS,
    },
    "alascan": {
        "what": "multithreaded OpenMM minimization of the scan with the energy",
        "backbone_rmsd": 0.05, "energy_abs": 50.0, "energy_rel": 0.005, "energy_keys": (),
        "exact": ("class", "delta_dope", "counts"), "requires": "energy", "basis": _OPENMM_BASIS,
    },
}

VERDICT_TEXT = {
    "identical": "all the compared files are the same (apart from the MODELLER date in the EXPDTA line and the fields "
                "that do not depend on the computation: step duration, threads, use of the cache)",
    "equivalent": "no difference beyond the tolerances: values equal within the tolerance, different formatting or "
                   "accessory files",
    "compatible": "differences beyond rounding but within the scientific tolerances of the type of computation "
                   "(expected numerical noise, not a different result)",
    "different": "there are differences beyond the tolerances or missing files",
}


def _error(code: str, message: str, status: int = 400) -> AppError:
    return AppError(message, code=code, status=status)


# ------------------------------------------------------------------------------------------ nomi nell'archivio
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")
_DRIVE = re.compile(r"^[A-Za-z]:")
_RESERVED = re.compile(r"^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$", re.IGNORECASE)
_SHA256 = re.compile(r"^[0-9a-f]{64}$")


def _path_problem(name: str) -> Optional[str]:
    """Perché un percorso relativo non è accettabile (None se va bene): assoluto, con '..', vuoto, nascosto."""
    if not name:
        return "empty name"
    if len(name) > MAX_NAME_LENGTH:
        return f"name longer than {MAX_NAME_LENGTH} characters"
    if _CONTROL.search(name):
        return "control characters in the name"
    if "\\" in name:
        return "backslash (Windows path)"
    if name.startswith("/") or _DRIVE.match(name):
        return "absolute path"
    parts = name.split("/")
    if any(p in ("", ".", "..") for p in parts):
        return "empty component, '.' or '..' (it would leave the extraction folder)"
    if len(parts) > MAX_DEPTH:
        return f"more than {MAX_DEPTH} folder levels"
    if any(p.startswith(".") or p.endswith((".", " ")) or _RESERVED.match(p) for p in parts):
        return "hidden or reserved name"
    return None


def member_problem(name: str) -> Optional[str]:
    """Perché un nome di file dell'archivio non è accettabile, None se va bene. Una cartella termina con '/'."""
    clean = name[:-1] if name.endswith("/") else name
    problem = _path_problem(clean)
    if problem:
        return problem
    parts = clean.split("/")
    if len(parts) == 1 and not name.endswith("/"):
        return None if clean in TOP_FILES else "file outside the folders of the package"
    if parts[0] not in TOP_DIRS:
        return f"unexpected folder {parts[0]!r} (allowed: {', '.join(sorted(TOP_DIRS))})"
    return None


def job_path_problem(path: str) -> Optional[str]:
    """Percorso relativo di un file nella cartella del job (`job_path` del manifest)."""
    return _path_problem(path)


def check_archive(infos: Iterable[zipfile.ZipInfo]) -> dict[str, zipfile.ZipInfo]:
    """File dell'archivio (nome → ZipInfo), dopo i controlli di sicurezza; AppError al primo problema.

    Rifiuta: percorsi assoluti, con '..' o fuori dalle cartelle del pacchetto; link simbolici e file speciali (dal
    modo Unix negli attributi esterni); nomi duplicati, anche solo per maiuscole o forma Unicode (all'estrazione su
    Windows o macOS uno coprirebbe l'altro); file cifrati e metodi di compressione diversi da stored e deflate; troppi
    file, file o totale troppo grandi, rapporto di compressione da bomba di decompressione.
    """
    files: dict[str, zipfile.ZipInfo] = {}
    folded: dict[str, str] = {}
    total = 0
    count = 0
    for info in infos:
        count += 1
        if count > MAX_FILES * 2:  # cartelle comprese
            raise _error("package_too_many_files", f"The package contains more than {MAX_FILES} files: it is not a "
                                                   "MakPhi package.")
        name = info.filename
        problem = member_problem(name)
        if problem:
            raise _error("package_unsafe_path", f"Path not allowed in the package: {name[:120]!r} ({problem}).")
        mode = (info.external_attr >> 16) & 0o170000
        if mode == stat.S_IFLNK:
            raise _error("package_symlink", f"The package contains a symbolic link ({name}): this is not allowed.")
        if info.is_dir():
            if mode not in (0, stat.S_IFDIR):
                raise _error("package_special_file", f"Invalid entry in the package: {name}.")
            continue
        if mode not in (0, stat.S_IFREG):
            raise _error("package_special_file", f"The package contains a special file ({name}): this is not allowed.")
        if info.flag_bits & 0x1:
            raise _error("package_encrypted", f"The file {name} of the package is encrypted: MakPhi packages are not.")
        if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
            raise _error("package_compression", f"The file {name} uses a compression method that is not allowed (only "
                                                "stored and deflate).")
        key = unicodedata.normalize("NFC", name).casefold()
        if name in files or key in folded:
            raise _error("package_duplicate", f"The package contains the file {name} twice"
                                              + (f" (also as {folded[key]})" if key in folded and
                                                 folded[key] != name else "") + ".")
        if info.file_size > MAX_ENTRY_BYTES:
            raise _error("package_too_large", f"The file {name} of the package exceeds {MAX_ENTRY_BYTES // 1024 ** 2} "
                                              "MB decompressed.", status=413)
        total += info.file_size
        if total > MAX_TOTAL_BYTES:
            raise _error("package_too_large", f"The package exceeds {MAX_TOTAL_BYTES // 1024 ** 3} GB decompressed.",
                         status=413)
        if info.file_size > RATIO_MIN_BYTES and info.file_size > MAX_RATIO * max(1, info.compress_size):
            raise _error("package_bomb", f"The file {name} has a compression ratio of "
                                         f"{info.file_size // max(1, info.compress_size)}:1 (maximum {MAX_RATIO}:1): "
                                         "the package looks like a decompression bomb and was rejected.")
        files[name] = info
        folded[key] = name
    if len(files) > MAX_FILES:
        raise _error("package_too_many_files", f"The package contains more than {MAX_FILES} files.")
    if MANIFEST not in files:
        raise _error("package_invalid", "The file is not a MakPhi reproducibility package: manifest.json is missing.")
    if files[MANIFEST].file_size > MAX_MANIFEST_BYTES:
        raise _error("package_invalid", "manifest.json is too large.")
    return files


# ------------------------------------------------------------------------------------------ manifest
def canonical(obj: Any) -> bytes:
    """JSON canonico (chiavi ordinate, nessuno spazio, UTF-8): base dell'impronta del manifest."""
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def manifest_digest(manifest: dict) -> str:
    """SHA-256 del manifest senza i campi `manifest_sha256` e `signature` (e, nei pacchetti di BioLoom, senza la
    sezione `makphi` che validate_manifest aggiunge come copia di `bioloom`)."""
    skip = ("manifest_sha256", "signature") + (("makphi",) if manifest.get("format") == LEGACY_FORMAT else ())
    return sha256(canonical({k: v for k, v in manifest.items() if k not in skip}))


def seal(manifest: dict) -> dict:
    """Manifest con la sua impronta: una modifica successiva (parametri, checksum, tipo di job) si riconosce."""
    return {**manifest, "manifest_sha256": manifest_digest(manifest)}


# ------------------------------------------------------------------------------------------ firma (facoltativa)
# `manifest_sha256` garantisce l'integrità (una modifica si riconosce) ma non l'autenticità: chi modifica il manifest
# può ricalcolarlo. Con una chiave segreta nella cartella delle licenze (services/reproducibility.SIGNING_KEY_FILE) il
# manifest riceve anche una firma HMAC-SHA256 (RFC 2104) dell'impronta: solo chi ha la stessa chiave può produrla o
# verificarla. È una firma simmetrica: serve a un gruppo che condivide la chiave (laboratorio, server comune), non a
# dimostrare l'autore a terzi. `key_id` riconosce la chiave senza rivelarla.
SIGNATURE_ALGORITHM = "HMAC-SHA256"
MIN_SIGNING_KEY = 16  # caratteri: una chiave più corta si indovina


def signing_key_id(key: bytes) -> str:
    # testo di BioLoom (il nome fino alla 4.4.0): cambiandolo, i pacchetti firmati prima sembrerebbero di un'altra chiave
    return sha256(b"bioloom-manifest-key\0" + key)[:16]


def sign(manifest: dict, key: bytes) -> dict:
    """Manifest sigillato (`seal`) con la firma della sua impronta."""
    value = hmac.new(key, manifest["manifest_sha256"].encode("ascii"), hashlib.sha256).hexdigest()
    return {**manifest, "signature": {"algorithm": SIGNATURE_ALGORITHM, "key_id": signing_key_id(key), "value": value}}


def signature_check(manifest: dict, key: Optional[bytes]) -> Optional[dict]:
    """Esito della firma per l'anteprima ({level, code, message}), None se non c'è firma né chiave."""
    sig = manifest.get("signature")
    if sig is None:
        if key is None:
            return None
        return {"level": "warning", "code": "rerun_unsigned",
                "message": "Unsigned package, whereas this installation signs its own: the integrity is verified "
                           "(SHA-256 fingerprint), the origin is not."}
    if key is None or sig.get("key_id") != signing_key_id(key):
        return {"level": "warning", "code": "rerun_signature_unverified",
                "message": f"Package signed with a key that is not available here (identifier {sig.get('key_id')}): "
                           "the signature cannot be verified."}
    expected = hmac.new(key, str(manifest.get("manifest_sha256")).encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, str(sig.get("value"))):
        return {"level": "error", "code": "package_signature_invalid",
                "message": "Invalid manifest signature: the package was modified or signed by someone else with a "
                           "copied key identifier. Use the original package."}
    return {"level": "info", "code": "rerun_signature_valid",
            "message": f"Manifest signature verified (key {sig['key_id']})."}


def _need(cond: bool, message: str) -> None:
    if not cond:
        raise _error("package_manifest_invalid", f"Invalid package manifest: {message}.")


def _optional(value: Any, kind: type) -> bool:
    """Valore assente (None) o del tipo indicato (mai un booleano al posto di un numero)."""
    if value is None:
        return True
    if kind in (int, float):
        return _is_number(value)
    return isinstance(value, kind)


def _check_shapes(data: dict) -> None:
    """Tipi dei campi che anteprima, controlli preventivi e riesecuzione leggono dopo la validazione: il manifest è un
    input non fidato e l'impronta si ricalcola, quindi una forma inattesa è un rifiuto motivato, non un errore interno.
    Ogni campo può mancare (pacchetti di versioni precedenti)."""
    env = data["environment"]
    for key in ("tools", "libraries"):
        _need(_optional(env.get(key), dict), f"environment.{key} is not an object")
    for key in ("python", "machine"):
        _need(_optional(env.get(key), str), f"environment.{key} is not a text")
    _need(all(_optional(v, str) for v in (env.get("libraries") or {}).values()),
          "the versions in environment.libraries are not texts")
    for key in ("seeds", "settings", "cache", "rerun"):
        _need(_optional(data.get(key), dict), f"{key} is not an object")
    for key in ("remote", "databases"):
        _need(_optional(data.get(key), list) and all(isinstance(x, dict) for x in data.get(key) or []),
              f"{key} is not a list of objects")
    _need(_optional(data.get("notes"), list) and all(isinstance(x, str) for x in data.get("notes") or []),
          "notes is not a list of texts")
    job = data["job"]
    _need(_optional(job.get("duration_seconds"), float), "job.duration_seconds is not a number")
    for key in ("title", "status", "created_at", "started_at", "finished_at"):
        _need(_optional(job.get(key), str), f"job.{key} is not a text")
    _need(_optional(data.get("created_at"), str), "created_at is not a text")


def validate_manifest(data: Any) -> dict:
    """Controlla forma, versione del formato e impronta del manifest; restituisce il manifest.

    Errori: `package_manifest_invalid` (campi mancanti o di tipo sbagliato), `package_format` (formato di un'altra
    versione), `package_manifest_altered` (impronta che non corrisponde: manifest modificato dopo l'esportazione).
    """
    _need(isinstance(data, dict), "it is not a JSON object")
    if data.get("format") not in (FORMAT, LEGACY_FORMAT):
        raise _error("package_invalid", "The file is not a MakPhi reproducibility package (format "
                                        f"{str(data.get('format'))[:60]!r}).")
    version = data.get("format_version")
    _need(isinstance(version, int) and not isinstance(version, bool), "format_version missing")
    if version > FORMAT_VERSION:
        raise _error("package_format", f"The package uses format {version}, more recent than the one this version of "
                                       f"MakPhi can read ({FORMAT_VERSION}): update MakPhi.")
    if version < 1:
        raise _error("package_format", f"Invalid package format version: {version}.")
    digest = data.get("manifest_sha256")
    _need(isinstance(digest, str) and bool(_SHA256.match(digest)), "manifest_sha256 missing")
    try:
        actual = manifest_digest(data)
    except (TypeError, ValueError):
        raise _error("package_manifest_invalid", "Invalid package manifest: it contains values that cannot be "
                                                 "represented in JSON.")
    if actual != digest:
        raise _error("package_manifest_altered", "The package manifest was modified after the export (SHA-256 "
                                                 "fingerprint does not match): parameters, checksums or versions are "
                                                 "no longer those recorded by MakPhi. Use the original package.")
    sig = data.get("signature")
    _need(sig is None or (isinstance(sig, dict) and sig.get("algorithm") == SIGNATURE_ALGORITHM
                          and isinstance(sig.get("key_id"), str) and isinstance(sig.get("value"), str)
                          and bool(_SHA256.match(sig["value"]))), "malformed signature")
    job = data.get("job")
    _need(isinstance(job, dict), "the job section is missing")
    _need(isinstance(job.get("kind"), str) and bool(job.get("kind")), "the job type is missing")
    _need(isinstance(job.get("id"), str), "the job identifier is missing")
    _need(isinstance(data.get("params"), dict), "the job parameters are missing")
    if data["format"] == LEGACY_FORMAT:  # da qui in poi i pacchetti di BioLoom si leggono come quelli di MakPhi
        data["makphi"] = data.get("bioloom")
    _need(isinstance(data.get("makphi"), dict) and isinstance(data["makphi"].get("version"), str),
          "the MakPhi version is missing")
    _need(_optional(data["makphi"].get("image"), str), "makphi.image is not a text")
    _need(_optional(data["makphi"].get("fingerprint"), str), "makphi.fingerprint is not a text")
    _need(isinstance(data.get("environment"), dict), "the environment section is missing")
    _check_shapes(data)
    files = data.get("files")
    _need(isinstance(files, list) and bool(files), "the file list is missing")
    seen: set[str] = set()
    for entry in files:
        _need(isinstance(entry, dict), "invalid file entry")
        path = entry.get("path")
        _need(isinstance(path, str), "file without a path")
        problem = member_problem(path)
        _need(problem is None and path != MANIFEST, f"path {str(path)[:120]!r} not allowed ({problem})")
        _need(path not in seen, f"file {path} listed twice")
        seen.add(path)
        _need(entry.get("role") in ROLES, f"invalid role for {path}")
        _need(isinstance(entry.get("sha256"), str) and bool(_SHA256.match(entry["sha256"])),
              f"invalid checksum for {path}")
        size = entry.get("size")
        _need(isinstance(size, int) and not isinstance(size, bool) and size >= 0, f"invalid size for {path}")
        job_path = entry.get("job_path")
        if job_path is not None:
            _need(isinstance(job_path, str) and job_path_problem(job_path) is None,
                  f"invalid path in the job for {path}")
    return data


def declared_files(manifest: dict) -> dict[str, dict]:
    return {entry["path"]: entry for entry in manifest["files"]}


# ------------------------------------------------------------------------------------------ segreti e percorsi
REDACTED = "[removed]"
MIN_SECRET = 6  # più corto non si cerca: si rischierebbe di cambiare testo qualunque (nessuna chiave è così corta)


class Redactor:
    """Toglie da testi e valori i segreti (chiave MODELLER, codici di licenza, email, chiave d'accesso) e i percorsi
    locali (cartella dati, scratch, home, installazione), sostituiti con segnaposti.

    I segreti si cercano senza distinguere le maiuscole. Un percorso si sostituisce solo se inizia dopo uno spazio,
    una virgoletta o un inizio di riga e continua con un separatore o la fine: «https://data.rcsb.org» non contiene il
    percorso «/data».
    """

    def __init__(self, secrets: Iterable[str] = (), paths: Iterable[tuple[str, str]] = ()) -> None:
        clean = sorted({str(s).strip() for s in secrets if s and len(str(s).strip()) >= MIN_SECRET}, key=len,
                       reverse=True)
        self._secrets = clean
        self._secret_re = re.compile("|".join(re.escape(s) for s in clean), re.IGNORECASE) if clean else None
        patterns = []
        seen: set[str] = set()
        for path, placeholder in sorted(paths, key=lambda p: len(p[0]), reverse=True):
            path = str(path).rstrip("/\\")
            if len(path) < 3:
                continue
            for variant in {path, path.replace("\\", "/"), path.replace("/", "\\")}:
                if variant in seen:
                    continue
                seen.add(variant)
                patterns.append((re.compile(r"(?<![\w.\-/\\:])" + re.escape(variant) + r"(?=$|[/\\\s\"'`),;:\]>])",
                                            re.MULTILINE), placeholder))
        self._paths = patterns

    def text(self, value: str) -> str:
        if self._secret_re is not None:
            value = self._secret_re.sub(REDACTED, value)
        for pattern, placeholder in self._paths:
            value = pattern.sub(placeholder, value)
        return value

    def value(self, obj: Any) -> Any:
        """Copia di un valore JSON con i testi (anche le chiavi) oscurati."""
        if isinstance(obj, str):
            return self.text(obj)
        if isinstance(obj, dict):
            return {self.text(str(k)): self.value(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [self.value(v) for v in obj]
        return obj

    def data(self, raw: bytes) -> tuple[bytes, bool]:
        """Byte di un file oscurati e se sono cambiati; un file non testuale resta com'è (vedi `leaks`)."""
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            return raw, False
        clean = self.text(text)
        return (clean.encode("utf-8"), True) if clean != text else (raw, False)

    def leaks(self, raw: bytes) -> int:
        """Quanti segreti compaiono nei byte (senza dire quali): controllo finale di ogni file del pacchetto."""
        lowered = raw.lower()
        return sum(1 for s in self._secrets if s.lower().encode("utf-8") in lowered)


# ------------------------------------------------------------------------------------------ confronto
def normalize_volatile(text: str) -> str:
    """Testo senza le parti che cambiano a ogni esecuzione (data di MODELLER nella riga EXPDTA)."""
    return _MODELLER_STAMP.sub(r"\1 <date>", text)


def is_italian(manifest: dict) -> bool:
    """Pacchetto creato da una versione di MakPhi con i testi in italiano (precedente alla 6.0.0)."""
    found = re.match(r"\d+", str((manifest.get("makphi") or {}).get("version") or ""))
    return bool(found) and int(found[0]) < ENGLISH_SINCE


def legacy_path(path: str) -> str:
    """Nome di oggi di un file del job, dal nome che aveva fino alla 5.x (uguale se non è cambiato)."""
    parts = [_RENAMED_PARTS.get(p, p) for p in path.split("/")]
    parts[-1] = re.sub(r"_selvatico\.pdb$", "_wild_type.pdb", parts[-1])
    return "/".join(parts)


def _is_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def within(a: float, b: float) -> bool:
    """Due numeri uguali entro la tolleranza dei punteggi (NaN uguale a NaN, infiniti uguali solo se identici)."""
    if a == b:
        return True
    if isinstance(a, float) and isinstance(b, float) and math.isnan(a) and math.isnan(b):
        return True
    if not (math.isfinite(a) and math.isfinite(b)):
        return False
    return abs(a - b) <= max(SCORE_ABS, SCORE_REL * max(abs(a), abs(b)))


def _short(value: Any) -> Any:
    if _is_number(value) or value is None or isinstance(value, bool):
        return value
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)[:200]
    return text if len(text) <= 80 else text[:77] + "…"


@dataclass
class Diff:
    """Differenze fra due contenuti: numeri confrontati e oltre la tolleranza (con la differenza massima), testi
    diversi, differenze di struttura (campi, elementi o righe mancanti o in più), primi esempi."""

    numbers: int = 0
    beyond: int = 0
    max_delta: float = 0.0
    max_path: str = ""
    text: int = 0
    shape: int = 0
    italian: bool = False  # il primo contenuto viene da una versione in italiano: le frasi non contano
    translated: int = 0
    examples: list = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return self.beyond == 0 and self.text == 0 and self.shape == 0

    def note(self, path: str, original: Any, rerun: Any) -> None:
        if len(self.examples) < MAX_EXAMPLES:
            self.examples.append({"where": path or "(root)", "original": _short(original), "rerun": _short(rerun)})

    def number(self, path: str, a: float, b: float) -> None:
        self.numbers += 1
        if a == b:
            return
        if math.isfinite(a) and math.isfinite(b):
            delta = abs(a - b)
            if delta > self.max_delta:
                self.max_delta, self.max_path = delta, path
        if not within(a, b):
            self.beyond += 1
            self.note(path, a, b)

    def to_dict(self) -> dict:
        return {"numbers": self.numbers, "beyond_tolerance": self.beyond,
                "max_delta": float(f"{self.max_delta:.6g}") if self.max_delta else 0.0,
                "max_delta_at": self.max_path or None, "text": self.text, "structure": self.shape,
                "examples": list(self.examples)}


def compare_values(a: Any, b: Any, diff: Optional[Diff] = None, path: str = "") -> Diff:
    """Confronto di due valori JSON: numeri con la tolleranza, testi e struttura uguali. Ignora `IGNORED_KEYS`."""
    diff = diff if diff is not None else Diff()
    if isinstance(a, dict) and isinstance(b, dict):
        for key, value in a.items():
            if key in IGNORED_KEYS:
                continue
            where = f"{path}.{key}" if path else str(key)
            if key not in b:
                diff.shape += 1
                diff.note(where, value, "(absent)")
            else:
                compare_values(value, b[key], diff, where)
        for key, value in b.items():
            if key not in a and key not in IGNORED_KEYS:
                diff.shape += 1
                diff.note(f"{path}.{key}" if path else str(key), "(absent)", value)
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b):
            diff.shape += 1
            diff.note(path, f"{len(a)} items", f"{len(b)} items")
        for i, (x, y) in enumerate(zip(a, b)):
            compare_values(x, y, diff, f"{path}[{i}]")
    elif _is_number(a) and _is_number(b):
        diff.number(path, float(a), float(b))
    elif a != b:
        # frase con gli stessi numeri o percorso rinominato: cambia solo la lingua. Nomi di file, sequenze e codici contano
        if diff.italian and isinstance(a, str) and isinstance(b, str) \
                and (legacy_path(a) == b or (" " in a.strip() and _same_numbers(a, b))):
            diff.translated += 1
        else:
            diff.text += 1
            diff.note(path, a, b)
    return diff


_NUMBERS_IN_TEXT = re.compile(r"[-+]?\d+(?:[.,]\d+)?")


def _same_numbers(a: str, b: str) -> bool:
    """Due testi con gli stessi numeri, in qualunque ordine (la virgola decimale vale il punto)."""
    na, nb = (sorted(float(n.replace(",", ".")) for n in _NUMBERS_IN_TEXT.findall(t)) for t in (a, b))
    return len(na) == len(nb) and all(within(x, y) for x, y in zip(na, nb))


_NUMBER = re.compile(r"^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$")


def compare_text(a: str, b: str, diff: Optional[Diff] = None) -> Diff:
    """Confronto riga per riga di due testi: parole uguali, numeri uguali entro la tolleranza."""
    diff = diff if diff is not None else Diff()
    la, lb = a.splitlines(), b.splitlines()
    if len(la) != len(lb):
        diff.shape += 1
        diff.note("number of lines", len(la), len(lb))
    for i, (x, y) in enumerate(zip(la, lb), 1):
        if x == y:
            continue
        if diff.italian and _same_numbers(x, y):
            diff.translated += 1
            continue
        tx, ty = x.split(), y.split()
        if len(tx) != len(ty):
            diff.text += 1
            diff.note(f"line {i}", x, y)
            continue
        for ta, tb in zip(tx, ty):
            if ta == tb:
                continue
            if _NUMBER.match(ta) and _NUMBER.match(tb):
                diff.number(f"line {i}", float(ta), float(tb))
            else:
                diff.text += 1
                diff.note(f"line {i}", x, y)
                break
    return diff


def pdb_atoms(text: str) -> dict[tuple, tuple[float, float, float]]:
    """Coordinate degli atomi del primo modello di un PDB: (catena, residuo con inserzione, nome del residuo, atomo,
    posizione alternativa) → (x, y, z), dalle colonne fisse del formato."""
    atoms: dict[tuple, tuple[float, float, float]] = {}
    for line in text.splitlines():
        record = line[:6]
        if record == "ENDMDL":
            break
        if record not in ("ATOM  ", "HETATM"):
            continue
        key = (line[21:22], line[22:27].strip(), line[17:20].strip(), line[12:16].strip(), line[16:17].strip())
        try:
            xyz = (float(line[30:38]), float(line[38:46]), float(line[46:54]))
        except ValueError:
            continue
        atoms.setdefault(key, xyz)
    return atoms


BACKBONE_ATOMS = frozenset({"N", "CA", "C", "O"})


def compare_coordinates(a: str, b: str) -> dict:
    """Atomi in comune, RMSD senza sovrapposizione (di tutti gli atomi e della catena principale N, CA, C, O) e scarto
    massimo (con l'atomo) fra due PDB; `within` se gli atomi sono gli stessi e lo scarto massimo è entro
    `COORD_TOLERANCE`."""
    xa_map, xb_map = pdb_atoms(a), pdb_atoms(b)
    common = [k for k in xa_map if k in xb_map]
    out = {"atoms": len(xa_map), "rerun_atoms": len(xb_map), "common": len(common),
           "only_original": len(xa_map) - len(common), "only_rerun": len(xb_map) - len(common),
           "rmsd": None, "backbone_rmsd": None, "max_deviation": None, "max_atom": None, "within": False}
    if not common:
        return out
    xa = np.array([xa_map[k] for k in common])
    xb = np.array([xb_map[k] for k in common])
    dist = np.sqrt(((xa - xb) ** 2).sum(axis=1))
    worst = int(dist.argmax())
    chain, resid, resname, atom, _alt = common[worst]
    backbone = [i for i, k in enumerate(common) if k[3] in BACKBONE_ATOMS]
    out["backbone_rmsd"] = round(float(np.sqrt((dist[backbone] ** 2).mean())), 4) if backbone else None
    out.update(rmsd=round(float(np.sqrt((dist ** 2).mean())), 4), max_deviation=round(float(dist[worst]), 4),
               max_atom=f"{atom} {resname} {chain.strip() or '-'}{resid}",
               within=out["only_original"] == 0 and out["only_rerun"] == 0 and float(dist[worst]) <= COORD_TOLERANCE)
    return out


def _without_ignored(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _without_ignored(v) for k, v in value.items() if k not in IGNORED_KEYS}
    if isinstance(value, list):
        return [_without_ignored(v) for v in value]
    return value


def _non_coordinate(text: str) -> str:
    return "\n".join(ln for ln in text.splitlines() if not ln.startswith(("ATOM  ", "HETATM", "ANISOU")))


def compare_file(path: str, original: bytes, rerun: Optional[bytes], *, italian: bool = False) -> dict:
    """Esito del confronto di un file del pacchetto con quello della riesecuzione.

    - `identical`: byte uguali, oppure uguali a parte la data di MODELLER (`normalize_volatile`);
    - `equivalent`: valori uguali entro le tolleranze (PDB: stessi atomi, scarto entro `COORD_TOLERANCE`; JSON: stessa
      struttura e stessi testi, numeri entro la tolleranza; altri testi: parola per parola);
    - `different`: con le differenze quantificate (`coordinates`, `diff`); `missing`: la riesecuzione non l'ha prodotto.

    `italian`: l'originale viene da una versione in italiano. Nei JSON le frasi e nelle tabelle CSV e negli script le
    righe con gli stessi numeri non contano come differenze; numeri, nomi, sequenze e struttura contano come sempre.
    """
    out: dict = {"path": path}
    if rerun is None:
        return {**out, "status": "missing"}
    if original == rerun:
        return {**out, "status": "identical"}
    try:
        ta, tb = original.decode("utf-8"), rerun.decode("utf-8")
    except UnicodeDecodeError:
        return {**out, "status": "different", "detail": "different binary file"}
    na, nb = normalize_volatile(ta), normalize_volatile(tb)
    if na == nb:
        return {**out, "status": "identical", "detail": "the same apart from the MODELLER date"}
    suffix = PurePosixPath(path).suffix.lower()
    if suffix == ".json" and italian:
        na = legacy.modern_text(na)
    if suffix in (".pdb", ".ent"):
        coords = compare_coordinates(na, nb)
        other = compare_text(_non_coordinate(na), _non_coordinate(nb))
        status = "equivalent" if coords["within"] and other.ok else "different"
        return {**out, "status": status, "coordinates": coords, "diff": other.to_dict()}
    diff: Diff
    if suffix == ".json":
        try:
            ja, jb = json.loads(na), json.loads(nb)
        except ValueError:
            diff = compare_text(na, nb)
        else:
            if _without_ignored(ja) == _without_ignored(jb):
                return {**out, "status": "identical", "detail": "the same apart from step duration, threads, workers "
                                                                "and cache"}
            diff = compare_values(ja, jb, Diff(italian=italian))
    else:
        diff = compare_text(na, nb, Diff(italian=italian and suffix in (".csv", ".py")))
    if diff.translated:
        out["detail"] = f"{diff.translated} {'text' if diff.translated == 1 else 'texts'} not compared (different language)"
    return {**out, "status": "equivalent" if diff.ok else "different", "diff": diff.to_dict()}


def verdict(files: list[dict], scientific: Optional[dict] = None) -> str:
    """Esito complessivo: `diverso` se un file principale è diverso o mancante, `identico` se ogni file confrontato è
    identico (e la riesecuzione non ne ha prodotti altri), altrimenti `equivalente`. Un esito `diverso` diventa
    `compatibile` se il tipo di calcolo ha tolleranze scientifiche e la riesecuzione le rispetta (`scientific_check`)."""
    if any(f["status"] in ("different", "missing") and f.get("principal", True) for f in files):
        return "compatible" if scientific and scientific.get("within") else "different"
    if all(f["status"] == "identical" for f in files):
        return "identical"
    return "equivalent"


def scientific_check(kind: str, files: list[dict], metrics: list[dict],
                     params: Optional[dict] = None) -> Optional[dict]:
    """Confronto con le tolleranze scientifiche del tipo di calcolo (`SCIENTIFIC_TOLERANCES`), None se il tipo non ne
    ha (o non con questi parametri, `requires`). `within` se nessun file principale manca, ogni struttura principale ha
    gli stessi atomi e la catena principale entro la tolleranza (RMSD senza sovrapposizione), le energie dichiarate sono
    entro max(assoluta; relativa) e le metriche `exact` (chiave, o «<sito>:<chiave>» per riga) sono uguali entro la
    tolleranza numerica. Restituisce {within, checks [{what, original, rerun, delta, limit, within}], tolerance, text}."""
    spec = SCIENTIFIC_TOLERANCES.get(kind)
    if spec is None or (spec.get("requires") and not (params or {}).get(spec["requires"])):
        return None
    checks: list[dict] = []
    missing = [f["path"] for f in files if f["status"] == "missing" and f.get("principal", True)]
    if missing:
        checks.append({"what": "missing files", "original": len(missing), "rerun": 0, "delta": None, "limit": 0,
                       "within": False, "detail": ", ".join(missing[:5])})
    structures = [f for f in files if f.get("principal", True) and f["status"] != "missing"
                  and PurePosixPath(f["path"]).suffix.lower() in (".pdb", ".ent")]
    for f in structures:
        # identico: nessuno scarto; diverso senza coordinate (file grande, solo il checksum): non valutabile
        c = f.get("coordinates") or ({"backbone_rmsd": 0.0} if f["status"] == "identical" else {"only_original": 1})
        same_atoms = not c.get("only_original") and not c.get("only_rerun")
        value = c.get("backbone_rmsd")
        checks.append({"what": f"backbone of {f['path']} (RMSD without superposition, Å)", "original": None,
                       "rerun": None, "delta": value, "limit": spec["backbone_rmsd"],
                       "within": same_atoms and value is not None and value <= spec["backbone_rmsd"],
                       **({} if same_atoms else {"detail": "different atoms or file compared only by checksum"})})
    rows = {row.get("key"): row for section in metrics for row in section.get("rows") or []}
    for key in spec["energy_keys"]:
        row = rows.get(key)
        if row is None:
            continue
        a, b = row.get("original"), row.get("rerun")
        ok = _is_number(a) and _is_number(b)
        limit = max(spec["energy_abs"], spec["energy_rel"] * abs(float(a))) if ok else None
        delta = float(f"{float(b) - float(a):.6g}") if ok else None
        checks.append({"what": row.get("label") or key, "original": a, "rerun": b, "delta": delta,
                       "limit": None if limit is None else round(limit, 1),
                       "within": ok and abs(delta) <= limit})
    for key, row in rows.items():  # risultato scientifico che deve restare lo stesso (classe, ΔDOPE)
        if any(str(key) == e or str(key).endswith(f":{e}") for e in spec.get("exact") or ()):
            checks.append({"what": row.get("label") or key, "original": row.get("original"), "rerun": row.get("rerun"),
                           "delta": row.get("delta"), "limit": None, "within": bool(row.get("within"))})
    within = bool(structures) and all(c["within"] for c in checks)
    text = (f"Scientific tolerances of the {spec['what']}: backbone within {spec['backbone_rmsd']:g} Å, energy within "
            f"max({spec['energy_abs']:g} kJ/mol; {100 * spec['energy_rel']:g}%) ({spec['basis']}).")
    return {"within": within, "checks": checks,
            "tolerance": {k: v for k, v in spec.items() if k not in ("what", "basis")} | {"basis": spec["basis"]},
            "text": text}


def metric_rows(original: dict, rerun: dict, spec: Iterable[tuple[str, str]]) -> list[dict]:
    """Righe di confronto delle metriche principali: valore originale, della riesecuzione, differenza, entro la
    tolleranza. Le metriche assenti in entrambi si saltano."""
    rows = []
    for key, label in spec:
        a, b = (original or {}).get(key), (rerun or {}).get(key)
        if a is None and b is None:
            continue
        row = {"key": key, "label": label, "original": a, "rerun": b, "delta": None}
        if _is_number(a) and _is_number(b):
            row["delta"] = float(f"{float(b) - float(a):.6g}")
            row["within"] = within(float(a), float(b))
        else:
            row["within"] = a == b
        rows.append(row)
    return rows


# ------------------------------------------------------------------------------------------ versioni
def environment_warnings(packaged: dict, current: dict) -> list[dict]:
    """Avvisi (mai errori) quando la riesecuzione usa versioni diverse da quelle del pacchetto: MakPhi, immagine
    Docker, strumenti, Python e librerie di calcolo, architettura. Ogni avviso ha `code` e `message`."""
    out: list[dict] = []
    pb = (packaged.get("makphi") or {})
    cb = (current.get("makphi") or {})
    if pb.get("version") and pb.get("version") != cb.get("version"):
        out.append({"code": "rerun_version_makphi",
                    "message": f"The package was created with MakPhi {pb.get('version')}, the rerun uses MakPhi "
                               f"{cb.get('version')}: scripts, analyses and warnings may change and the results may "
                               "differ."})
    elif isinstance(pb.get("fingerprint"), str) and isinstance(cb.get("fingerprint"), str) \
            and pb["fingerprint"] != cb["fingerprint"]:
        out.append({"code": "rerun_version_code",
                    "message": f"Same MakPhi version ({pb.get('version')}) but different code: fingerprint "
                               f"{pb['fingerprint'][:12]}… in the package, {cb['fingerprint'][:12]}… here. Scripts, "
                               "analyses and warnings may change and the results may differ."})
    if is_italian(packaged) and not is_italian(current):
        out.append({"code": "rerun_language",
                    "message": f"MakPhi was in Italian before version {ENGLISH_SINCE}.0.0: the texts of the package are "
                               "not compared with those of the rerun; numbers, sequences and structures are."})
    if pb.get("image") and cb.get("image") and pb.get("image") != cb.get("image"):
        out.append({"code": "rerun_version_image",
                    "message": f"Different Docker image: {pb.get('image')} in the package, {cb.get('image')} here."})
    pe, ce = packaged.get("environment") or {}, current.get("environment") or {}
    now_tools = ce.get("tools") or {}
    for key, tool in sorted((pe.get("tools") or {}).items()):
        if not isinstance(tool, dict) or not tool.get("available"):
            continue
        label = tool.get("label") or key
        here = now_tools.get(key) or {}
        if not here.get("available"):
            out.append({"code": "rerun_tool_missing",
                        "message": f"{label} was used by the computation ({tool.get('version') or 'unknown version'}) "
                                   "but is not installed here: the rerun will fail or skip that step."})
        elif tool.get("version") and here.get("version") and tool["version"] != here["version"]:
            out.append({"code": "rerun_version_tool",
                        "message": f"{label}: version {tool['version']} in the package, {here['version']} here."})
    libraries = {**({"python": pe.get("python")} if pe.get("python") else {}), **(pe.get("libraries") or {})}
    now_libs = {**({"python": ce.get("python")} if ce.get("python") else {}), **(ce.get("libraries") or {})}
    for name, version in sorted(libraries.items()):
        if version and now_libs.get(name) and now_libs[name] != version:
            label = "Python" if name == "python" else name
            out.append({"code": "rerun_version_library",
                        "message": f"{label}: version {version} in the package, {now_libs[name]} here."})
    if pe.get("machine") and ce.get("machine") and pe["machine"] != ce["machine"]:
        out.append({"code": "rerun_platform",
                    "message": f"Different architecture ({pe['machine']} in the package, {ce['machine']} here): "
                               "floating-point computations may differ in the last digits."})
    return out


# ------------------------------------------------------------------------------------------ testi
def _fmt(value: Any, digits: int = 4) -> str:
    if value is None:
        return "—"
    if _is_number(value):
        number = float(value)
        if number.is_integer() and abs(number) < 1e12:
            return str(int(number))
        return f"{number:.{digits}g}" if abs(number) >= 1e4 or abs(number) < 1e-3 else f"{number:.{digits}f}".rstrip(
            "0").rstrip(".")
    return str(value)


def readme_text(manifest: dict) -> str:
    """README del pacchetto: che cosa contiene e come rieseguirlo (interfaccia, riga di comando, API)."""
    job = manifest["job"]
    kind = job["kind"]
    rerun = manifest.get("rerun") or {}
    env = manifest.get("makphi") or {}
    lines = [
        "MakPhi reproducibility package",
        "=======================================",
        "",
        f"Computation: {KIND_LABEL.get(kind, kind)} \"{job.get('title') or job['id']}\" (job {job['id']}),",
        f"finished on {job.get('finished_at') or '?'} with MakPhi {env.get('version')}"
        + (f" (image {env['image']})" if env.get("image") else "") + ".",
        *([f"Code fingerprint: {env['fingerprint']}."] if env.get("fingerprint") else []),
        f"Package created on {manifest.get('created_at')}.",
        "",
        "Contents",
        "  manifest.json  versions of MakPhi and of the tools, complete parameters, random seeds, settings that",
        "                 affect the result, remote inputs with their date, SHA-256 checksum of every file",
        "  inputs/        parameters, sequences, library templates and prepared copies, PIR alignment, structures",
        "  outputs/       the files produced by the job, with the same path as in the job folder",
        "  scripts/       MODELLER scripts that were run: documentation only, the rerun regenerates them from the "
        "parameters",
        "  log/job.log    computation log (license keys, email addresses and local paths removed)",
        "",
    ]
    if rerun.get("supported"):
        lines += [
            "Rerun",
            "  Interface:        Jobs → \"Rerun from package\", upload this file and start.",
            "  Command line:     python programma/makphi.py rerun <package.zip> [--data <data folder>]",
            "                    (from the MakPhi folder)",
            "                    (in the container: python3 -m makphi rerun <package.zip> --data <folder>)",
            "  API:              POST /api/jobs/rerun with the file in the \"file\" field (multipart/form-data).",
            "",
            "  MakPhi verifies the manifest and the checksums, recreates the job with the same parameters (ignoring "
            "the",
            "  computation cache, templates and structures from the package, no download) and compares the results "
            "with those",
            "  of the package: identical, equivalent within the tolerances or different, with RMSD and metric "
            "differences.",
            "  Different versions of MakPhi or of the tools produce a warning, not an error.",
            "",
            f"  Tolerances: coordinates {COORD_TOLERANCE} Å per atom (without superposition); numbers |Δ| ≤ "
            f"max({SCORE_ABS:g}; {SCORE_REL:g}·|value|).",
        ]
    else:
        lines += ["Rerun",
                  f"  Not available: {rerun.get('reason') or 'type of computation not supported.'}",
                  "  The package still documents parameters, inputs (including remote ones, with their date) and "
                  "results."]
    remote = manifest.get("remote") or []
    if remote:
        lines += ["", "Inputs from remote services"]
        lines += [f"  - {r.get('service')}: {r.get('what')} ({r.get('date') or 'unknown date'})" for r in remote]
    notes = manifest.get("notes") or []
    if notes:
        lines += ["", "Notes"] + [f"  - {n}" for n in notes]
    lines += ["", "Manual check of the checksums: for each entry of \"files\" in the manifest, sha256sum <path> must "
                  "give",
              "the \"sha256\" value. The \"manifest_sha256\" fingerprint is the SHA-256 of the manifest (canonical "
              "JSON: sorted",
              "keys, separators without spaces) without that field.", ""]
    return "\n".join(lines)


def report_text(report: dict) -> str:
    """Rapporto leggibile della riesecuzione (salvato nel job come RERUN_REPORT.txt)."""
    original = report.get("original") or {}
    lines = [
        "Rerun report — MakPhi",
        "==================================",
        "",
        f"Package: {KIND_LABEL.get(original.get('kind'), original.get('kind'))} \"{original.get('title') or ''}\" (job "
        f"{original.get('job_id')}), finished on {original.get('finished_at') or '?'} with MakPhi "
        f"{original.get('makphi') or '?'}; package of {original.get('package_created_at') or '?'}.",
        f"Rerun: MakPhi {report.get('makphi')}"
        + (f" (image {report['image']})" if report.get("image") else "") + f", {report.get('created_at')}.",
        "",
        f"Outcome: {str(report.get('verdict', '')).upper()} — {VERDICT_TEXT.get(report.get('verdict'), '')}.",
    ]
    scientific = report.get("scientific")
    if scientific:
        lines += ["", "Scientific tolerances of the computation", f"  {scientific.get('text')}"]
        for c in scientific.get("checks") or []:
            values = f"{_fmt(c.get('original'))} → {_fmt(c.get('rerun'))}, " if c.get("original") is not None else ""
            lines.append(f"  {c.get('what')}: {values}Δ {_fmt(c.get('delta'))} (limit {_fmt(c.get('limit'))})"
                         + (" — within" if c.get("within") else " — BEYOND") + (f"; {c['detail']}" if c.get("detail") else ""))
    warnings = report.get("warnings") or []
    if warnings:
        lines += ["", "Warnings"] + [f"  - {w}" for w in warnings]
    structures = report.get("structures") or []
    if structures:
        lines += ["", "Structures (coordinates without superposition)"]
        for s in structures:
            c = s.get("coordinates") or {}
            lines.append(f"  {s['path']}: {c.get('common')} common atoms out of "
                         f"{c.get('atoms')}/{c.get('rerun_atoms')}, RMSD {_fmt(c.get('rmsd'))} Å, maximum deviation "
                         f"{_fmt(c.get('max_deviation'))} Å"
                         + (f" ({c.get('max_atom')})" if c.get("max_atom") and c.get("max_deviation") else "")
                         + (" — within the tolerance" if c.get("within") else " — BEYOND the tolerance"))
    for section in report.get("metrics") or []:
        lines += ["", section.get("title") or "Metrics"]
        for row in section.get("rows") or []:
            delta = "" if row.get("delta") is None else f"  Δ {_fmt(row['delta'])}"
            mark = "" if row.get("within") else "  ← different"
            lines.append(f"  {row['label']:<34} {_fmt(row.get('original')):>14} → {_fmt(row.get('rerun')):<14}{delta}"
                         f"{mark}")
    files = report.get("files") or []
    counts: dict[str, int] = {}
    for f in files:
        counts[f["status"]] = counts.get(f["status"], 0) + 1
    names = {"identical": "identical", "equivalent": "equivalent", "different": "different", "missing": "missing",
             "extra": "extra"}
    lines += ["", "Files: " + ", ".join(f"{counts.get(k, 0)} {v}" for k, v in names.items())]
    for f in files:
        if f["status"] == "identical":
            continue
        detail = ""
        diff = f.get("diff") or {}
        if f["status"] in ("different", "equivalent") and diff:
            detail = (f": {diff.get('numbers', 0)} numbers, {diff.get('beyond_tolerance', 0)} beyond the tolerance "
                      f"(maximum Δ {_fmt(diff.get('max_delta'))}), {diff.get('text', 0)} texts and "
                      f"{diff.get('structure', 0)} structure differences")
            examples = diff.get("examples") or []
            if examples:
                ex = examples[0]
                detail += f"; e.g. {ex['where']}: {ex['original']} → {ex['rerun']}"
        elif f.get("detail"):
            detail = f": {f['detail']}"
        tag = "" if f.get("principal", True) else " (accessory)"
        lines.append(f"  [{names.get(f['status'], f['status'])}] {f['path']}{tag}{detail}")
    lines += ["", f"Tolerances: coordinates {COORD_TOLERANCE} Å per atom, without superposition (three decimals of the "
                  f"PDB format); numbers |Δ| ≤ max({SCORE_ABS:g}; {SCORE_REL:g}·|value|) (double precision). Ignored: "
                  "use of the cache, step duration, number of threads, MODELLER date in the EXPDTA line.", ""]
    return "\n".join(lines)


def principal_file(path: str, role: str, intermediate: Callable[[str], bool]) -> bool:
    """Un file conta per l'esito (`diverso` se manca o differisce) se è un risultato: non gli script (rigenerati dalla
    versione corrente di MakPhi) né i file intermedi di MODELLER (conservati solo con l'impostazione apposita)."""
    return role != "script" and not intermediate(PurePosixPath(path).name)
