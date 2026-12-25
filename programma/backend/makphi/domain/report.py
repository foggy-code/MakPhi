"""Report HTML autonomo di un modello (anche rifinito con OpenMM) o di un'analisi di qualità, stampabile in PDF dal
browser.

Un solo file: CSS in linea, grafici SVG generati qui, nessuno script né risorsa esterna (una Content-Security-Policy
nel documento lo ribadisce), immagine 3D facoltativa incorporata come data URI dopo la verifica che sia un PNG vero.
Le regole `@media print` tolgono l'indice, ripetono le intestazioni delle tabelle e non spezzano grafici, blocchi di
allineamento e righe a metà pagina.

Il report è unico e contiene tutti i dati e i grafici del modello che l'interfaccia mostra (punteggi dei modelli,
tracce del consenso, profili per residuo, PROCHECK, interazioni, conservazione, tasche, elettrostatica, confronto con
una predizione, scansione di alanina). Le tabelle lunghe (tutti i residui, tutte le interazioni, i clash oltre i primi
20) stanno in blocchi `<details>`: chiusi sullo schermo, aperti in stampa con `::details-content` dove il browser lo
supporta (Chrome/Edge; negli altri si apre il blocco prima di stampare).

Logica pura: `render(data)` riceve i dati già raccolti dal servizio (`services/reports.py`) e restituisce il testo.

Sicurezza: nomi di sequenze e di file, titoli e metadati (RCSB, UniProt, AlphaFold DB, file caricati) non sono
fidati. Ogni testo passa da `_e` (`html.escape`, anche le virgolette); gli attributi contengono solo costanti e
numeri calcolati qui (`_f`, `_num`); nessun URL viene costruito da dati in ingresso: l'unico è il data URI
dell'immagine, ricodificato in base64 dai byte del PNG verificato (`decode_png`).

Il testo del report è in inglese. Termini fissi, gli stessi dell'interfaccia: bersaglio = target, voto = grade,
consenso = consensus, fascia = band, discordanze = disagreements, regioni problematiche = problem regions,
copertura = coverage, zona crepuscolare = twilight zone, vincoli = restraints, rifinitura energetica = energy
refinement, raffinamento del loop = loop refinement, selvatico = wild type, tasca = pocket, catena principale =
backbone, sepolto = buried, residui equivalenti = equivalent residues.
"""

from __future__ import annotations

import base64
import binascii
import html
import math
import re
import struct
import zlib
from datetime import datetime, timezone
from typing import Any, Iterable, Optional

from ..core.errors import AppError
from . import consensus as consensus_mod
from . import disorder as disorder_mod
from . import plddt, ramachandran, sequences

# ---------------------------------------------------------------------------------------------- immagine 3D
# PNG del viewer (3Dmol `pngURI`): 3 MB bastano per una vista a piena pagina anche su schermi ad alta densità.
MAX_IMAGE_BYTES = 3 * 1024 * 1024
MAX_IMAGE_SIDE = 16384
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
# Profondità di bit ammesse per tipo di colore (specifica PNG, W3C/ISO 15948, tabella 11.1)
PNG_DEPTHS = {0: (1, 2, 4, 8, 16), 2: (8, 16), 3: (1, 2, 4, 8), 4: (8, 16), 6: (8, 16)}
_B64_MAX = 4 * ((MAX_IMAGE_BYTES + 2) // 3)

# Nel documento e nelle risposte della rotta: niente script, niente risorse esterne, solo stili in linea e il PNG.
CSP = ("default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; "
       "frame-ancestors 'none'")

KIND_LABEL = {"model": "Modeling", "loop": "Loop refinement", "pipeline": "Batch pipeline",
              "quality": "Quality analysis", "refine": "Energy refinement"}
KIND_LABEL.update({"mutate": "In silico mutagenesis", "alascan": "Alanine scan"})  # F9.2
MUTATION_KINDS = ("mutate", "alascan")


def _image_error(reason: str) -> AppError:
    return AppError(f"The 3D image is not a valid PNG: {reason}.", code="report_image_invalid")


def _too_large() -> AppError:
    return AppError(f"The 3D image exceeds the limit of {MAX_IMAGE_BYTES // (1024 * 1024)} MB: make the viewer window "
                    "smaller or generate the report without the image.", code="report_image_too_large", status=413)


def decode_png(value: str) -> bytes:
    """Byte di un PNG inviato in base64, anche come data URI `data:image/png;base64,…` (3Dmol `pngURI`).

    Rifiuta (400 `report_image_invalid`) testo non base64, altri tipi di immagine e PNG malformati, e (413
    `report_image_too_large`) immagini oltre `MAX_IMAGE_BYTES`, controllando la lunghezza prima di decodificare.
    """
    text = re.sub(r"\s+", "", value or "")
    if text[:5].lower() == "data:":
        head, sep, text = text.partition(",")
        if not sep or head.lower() != "data:image/png;base64":
            raise _image_error("a data:image/png;base64 data URI is required")
    if not text:
        raise _image_error("empty image")
    if len(text) > _B64_MAX:
        raise _too_large()
    try:
        data = base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError):
        raise _image_error("the text is not base64")
    if len(data) > MAX_IMAGE_BYTES:
        raise _too_large()
    png_size(data)
    return data


def png_size(data: bytes) -> tuple[int, int]:
    """Larghezza e altezza di un PNG valido, altrimenti AppError `report_image_invalid`.

    Controlli della specifica PNG: firma; blocchi con lunghezza entro il file, tipo di 4 lettere e CRC-32 corretto;
    IHDR per primo (13 byte, dimensioni positive, profondità di bit ammessa per il tipo di colore); almeno un IDAT;
    IEND per ultimo e nessun dato dopo.
    """
    if not data.startswith(PNG_SIGNATURE):
        raise _image_error("the PNG signature is missing")
    pos, size, has_idat = len(PNG_SIGNATURE), None, False
    while True:
        if pos + 12 > len(data):
            raise _image_error("truncated file (IEND is missing)")
        length = int.from_bytes(data[pos:pos + 4], "big")
        ctype = data[pos + 4:pos + 8]
        end = pos + 12 + length
        if length > 0x7FFFFFFF or end > len(data):
            raise _image_error("truncated chunk")
        if not all(65 <= b <= 90 or 97 <= b <= 122 for b in ctype):
            raise _image_error("invalid chunk type")
        body = data[pos + 8:pos + 8 + length]
        if zlib.crc32(ctype + body) & 0xFFFFFFFF != int.from_bytes(data[end - 4:end], "big"):
            raise _image_error(f"wrong CRC in the {ctype.decode('ascii')} chunk")
        if size is None:
            if ctype != b"IHDR" or length != 13:
                raise _image_error("the first chunk is not IHDR")
            width, height = struct.unpack(">II", body[:8])
            depth, color = body[8], body[9]
            if not (0 < width <= MAX_IMAGE_SIDE and 0 < height <= MAX_IMAGE_SIDE):
                raise _image_error(f"size {width}×{height} out of range")
            if depth not in PNG_DEPTHS.get(color, ()):
                raise _image_error("color type or bit depth not allowed")
            size = (width, height)
        elif ctype == b"IHDR":
            raise _image_error("repeated IHDR")
        elif ctype == b"IDAT":
            has_idat = True
        pos = end
        if ctype == b"IEND":
            break
    if not has_idat:
        raise _image_error("no IDAT data chunk")
    if pos != len(data):
        raise _image_error("data after the end of the image (IEND)")
    return size


def safe_filename(stem: str, suffix: str = ".html", default: str = "report") -> str:
    """Nome di file ASCII sicuro per `Content-Disposition`: lettere, cifre, '_', '-', '.' (senza '.', '_' e '-' ai
    bordi, quindi nomi diversi possono dare lo stesso file: lo ZIP delle pipeline usa i nomi degli elementi)."""
    clean = re.sub(r"[^A-Za-z0-9_.-]+", "_", stem or "")
    clean = re.sub(r"\.{2,}", ".", re.sub(r"_+", "_", clean)).strip("._-")[:80].strip("._-")
    return (clean or default) + suffix


# ---------------------------------------------------------------------------------------------- formattazione
def _e(value: Any) -> str:
    """Testo sicuro in HTML e SVG (anche dentro gli attributi): None → vuoto."""
    return "" if value is None else html.escape(str(value), quote=True)


def _isnum(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _num(value: Any, digits: int = 2, suffix: str = "") -> str:
    """Numero all'italiana (virgola decimale, segno meno tipografico); '—' se assente."""
    if not _isnum(value):
        return "—"
    text = f"{float(value):.{digits}f}"
    return ("−" + text[1:] if text.startswith("-") else text) + suffix


def _signed(value: Any, digits: int = 2, suffix: str = "") -> str:
    """Differenza con il segno esplicito (+1,20 / −1,20); '—' se assente."""
    if not _isnum(value):
        return "—"
    return ("+" if float(value) > 0 else "") + _num(value, digits, suffix)


def _sci(value: Any) -> str:
    """E-value: notazione scientifica sotto 0,001."""
    if not _isnum(value):
        return "—"
    if value == 0:
        return "0"
    if abs(value) < 1e-3:
        mant, exp = f"{float(value):.1e}".split("e")
        return f"{mant}·10^{int(exp)}".replace("-", "−")
    return _num(value, 3)


def _f(value: float) -> str:
    """Coordinata SVG (sempre un numero: niente testo in ingresso negli attributi)."""
    return f"{float(value):.1f}"


def _date(value: Any) -> str:
    if not value:
        return "—"
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    except ValueError:
        return _e(value)
    if dt.tzinfo is None:
        return dt.strftime("%Y-%m-%d %H:%M")
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")


def _letters(seq: str) -> int:
    return sum(1 for c in seq if c.isalpha())


_RESNUM = re.compile(r"^-?\d+")


def _resnum_int(resnum: Any) -> Optional[int]:
    m = _RESNUM.match(str(resnum))
    return int(m.group()) if m else None


def _consecutive(a: dict, b: dict) -> bool:
    """Residui adiacenti nella stessa catena (come domain/consensus): una linea dei profili non li scavalca."""
    if a.get("chain") != b.get("chain"):
        return False
    na, nb = _resnum_int(a.get("resnum")), _resnum_int(b.get("resnum"))
    return na is None or nb is None or 0 <= nb - na <= 1


def _residue_label(r: dict) -> str:
    return f"{r.get('resname') or ''} {r.get('chain') or ''}{r.get('resnum') or ''}".strip()


def alignment_identity(target: str, template: str) -> tuple[Optional[float], Optional[float]]:
    """(identità %, copertura %) del template sul bersaglio in un allineamento.

    Identità = residui identici / colonne con un residuo in entrambe le righe (come `sequences.validate_pir` e il
    `% SEQ ID` di MODELLER); copertura = quelle colonne / residui del bersaglio. Gap, separatori di catena '/' e
    ligandi '.' non contano.
    """
    pairs = [(x, y) for x, y in zip(target.upper(), template.upper()) if x.isalpha() and y.isalpha()]
    length = _letters(target)
    identity = round(100.0 * sum(1 for x, y in pairs if x == y) / len(pairs), 4) if pairs else None
    coverage = round(100.0 * len(pairs) / length, 4) if length else None
    return identity, coverage


# ---------------------------------------------------------------------------------------------- testi di MODELLER
_MODELLER_EXPDTA = re.compile(r"^EXPDTA\s+THEORETICAL MODEL, MODELLER\s+([0-9][\w.]*)", re.MULTILINE)
_TRIM_REMARK = re.compile(r"^REMARK 999 MAKPHI PLDDT_TRIM THRESHOLD (\S+) REMOVED (\d+) OF (\d+)(?: FRAGMENTS (\d+))?",
                          re.MULTILINE)
# ALPHAFOLD, ESMFOLD o PREDICTED (plddt.predictor_tag): i modelli precedenti a F9.3 scrivono sempre ALPHAFOLD
_MODEL_TRIM = re.compile(r"^REMARK 999 MAKPHI TEMPLATE (\S+) (?:ALPHAFOLD|ESMFOLD|PREDICTED) "
                         r"(?:PLDDT<(\S+) REMOVED (\d+)|(PLDDT_TRIM OFF))", re.MULTILINE)


def modeller_version(head: str) -> Optional[str]:
    """Versione di MODELLER dall'intestazione del modello (`EXPDTA THEORETICAL MODEL, MODELLER 10.8 …`)."""
    m = _MODELLER_EXPDTA.search(head or "")
    return m.group(1)[:20] if m else None


def prepared_trim(head: str) -> Optional[dict]:
    """Ritaglio pLDDT dalla copia preparata del template (`REMARK 999 MAKPHI PLDDT_TRIM …`), None se assente."""
    m = _TRIM_REMARK.search(head or "")
    if not m:
        return None
    try:
        return {"threshold": float(m.group(1)), "removed": int(m.group(2)), "total": int(m.group(3)),
                "removed_fragments": int(m.group(4) or 0), "kept": int(m.group(3)) - int(m.group(2))}
    except ValueError:
        return None


def model_trims(head: str) -> dict[str, Optional[dict]]:
    """Template predetti dalle righe di tracciabilità del modello: codice → ritaglio (None = ritaglio spento)."""
    out: dict[str, Optional[dict]] = {}
    for m in _MODEL_TRIM.finditer(head or ""):
        if m.group(4):
            out[m.group(1)] = None
            continue
        try:
            out[m.group(1)] = {"threshold": float(m.group(2)), "removed": int(m.group(3))}
        except ValueError:
            continue
    return out


# ---------------------------------------------------------------------------------------------- grafici SVG
SVG_NS = "http://www.w3.org/2000/svg"
FONT = "font-family=\"Helvetica, Arial, sans-serif\""
# colori standard del grafico di Ramachandran (convenzione PROCHECK, Laskowski et al. 1993): favorite rosse, consentite
# gialle, non consentite bianche, residui neri, outlier etichettati in rosso
REGION_FILL = {"allowed": "#ffff00", "favored": "#ff0000"}
DISALLOWED_FILL = "#ffffff"
POINT_FILL = {"favored": "#000000", "allowed": "#000000", "outlier": "#000000"}
OUTLIER_LABEL = "#c00000"
REGION_LABEL = {"favored": "favored", "allowed": "allowed", "outlier": "outlier"}
# Pannelli come nell'interfaccia (frontend/src/components/charts/Ramachandran.tsx): la pre-prolina usa le regioni del caso generale
RAMA_PANELS = (("general", "General case (including pre-proline)"), ("glycine", "Glycine"), ("proline", "Proline"))
SS_FILL = {"H": "#c0392b", "E": "#d4a106", "C": "#cfd8dc"}
SS_LABEL = {"H": "helix (H, G, I)", "E": "β-strand (E, B)", "C": "coil"}
DSSP_STATE = {"H": "H α-helix", "G": "G 3₁₀-helix", "I": "I π-helix", "E": "E strand", "B": "B β-bridge",
              "T": "T turn", "S": "S bend", "-": "– none", "P": "P polyproline helix"}


def _svg_open(width: int, height: int, label: str) -> str:
    return (f'<svg xmlns="{SVG_NS}" viewBox="0 0 {width} {height}" width="{width}" height="{height}" '
            f'role="img" aria-label="{_e(label)}" {FONT} font-size="10">')


def _choice(value: Any, allowed: Iterable[str], default: str) -> str:
    """Valore di un insieme noto (regione, classe, stato DSSP), altrimenti `default`: i dati letti dai file non
    entrano mai negli attributi e un valore inatteso non fa fallire il report."""
    return value if isinstance(value, str) and value in allowed else default


def _lookup(table: dict, value: Any, default: Any = None) -> Any:
    """Etichetta di un valore noto; per un valore sconosciuto (o non testuale) il valore stesso o `default`."""
    if isinstance(value, str) and value in table:
        return table[value]
    return value if default is None else default


def _rama_panel(point: dict) -> str:
    return _choice(point.get("class"), ("glycine", "proline"), "general")


def rama_svg(rama: dict, panel: str) -> str:
    """Grafico di Ramachandran di una classe di residui con i colori standard: regioni favorite (rosso) e consentite
    (giallo) dai rettangoli di domain/ramachandran, calibrati sulle aree di MolProbity, il resto bianco; un cerchio nero
    per residuo, outlier etichettati in rosso."""
    title = dict(RAMA_PANELS)[panel]
    size, pl, pr, pt, pb = 250, 42, 12, 22, 34
    width, height = pl + size + pr, pt + size + pb

    def x(phi: float) -> float:
        return pl + (max(-180.0, min(180.0, phi)) + 180.0) / 360.0 * size

    def y(psi: float) -> float:
        return pt + (180.0 - max(-180.0, min(180.0, psi))) / 360.0 * size

    regions = rama.get("regions").get(panel) if isinstance(rama.get("regions"), dict) else None
    if not isinstance(regions, dict):  # rapporti senza le regioni: quelle di domain/ramachandran
        regions = ramachandran.REGIONS[panel]
    out = [_svg_open(width, height, f"Ramachandran plot: {title}"),
           f'<text x="{pl}" y="14" font-size="11" font-weight="bold" fill="#1f2933">{_e(title)}</text>',
           f'<rect x="{pl}" y="{pt}" width="{size}" height="{size}" fill="{DISALLOWED_FILL}" stroke="#1f2933"/>']
    for kind in ("allowed", "favored"):
        rects = regions.get(kind)
        for rect in rects if isinstance(rects, (list, tuple)) else []:
            try:
                a, b, c, d = (float(v) for v in rect)
            except (TypeError, ValueError):
                continue
            out.append(f'<rect x="{_f(x(a))}" y="{_f(y(d))}" width="{_f(x(b) - x(a))}" height="{_f(y(c) - y(d))}" '
                       f'fill="{REGION_FILL[kind]}"/>')
    for v in (-90, 0, 90):
        out.append(f'<line x1="{_f(x(v))}" x2="{_f(x(v))}" y1="{pt}" y2="{pt + size}" stroke="#7b8794" '
                   'stroke-dasharray="3 3" stroke-width="0.6"/>')
        out.append(f'<line x1="{pl}" x2="{pl + size}" y1="{_f(y(v))}" y2="{_f(y(v))}" stroke="#7b8794" '
                   'stroke-dasharray="3 3" stroke-width="0.6"/>')
    for v in (-180, -90, 0, 90, 180):
        out.append(f'<text x="{_f(x(v))}" y="{pt + size + 13}" text-anchor="middle" fill="#52606d">{v}</text>')
        out.append(f'<text x="{pl - 5}" y="{_f(y(v) + 3)}" text-anchor="end" fill="#52606d">{v}</text>')
    out.append(f'<text x="{pl + size / 2:.1f}" y="{height - 4}" text-anchor="middle" fill="#1f2933">φ (degrees)</text>')
    out.append(f'<text x="11" y="{pt + size / 2:.1f}" text-anchor="middle" fill="#1f2933" transform="rotate(-90 11 '
               f'{pt + size / 2:.1f})">ψ (degrees)</text>')
    points = [p for p in rama.get("points") or []
              if _rama_panel(p) == panel and _isnum(p.get("phi")) and _isnum(p.get("psi"))]
    # outlier sopra gli altri punti
    points.sort(key=lambda p: p.get("region") == "outlier")
    labels = []
    for p in points:
        region = _choice(p.get("region"), POINT_FILL, "allowed")
        cx, cy = x(p["phi"]), y(p["psi"])
        outlier = region == "outlier"
        tip = f"{_residue_label(p)}: φ {_num(p['phi'], 0)}°, ψ {_num(p['psi'], 0)}° ({REGION_LABEL[region]})"
        out.append(f'<circle class="rp {region}" cx="{_f(cx)}" cy="{_f(cy)}" r="{3.6 if outlier else 2.4}" '
                   f'fill="{POINT_FILL[region]}"'
                   + (' stroke="#ffffff" stroke-width="0.8"' if outlier else ' fill-opacity="0.85"')
                   + f'><title>{_e(tip)}</title></circle>')
        if outlier:  # etichetta a destra del punto, a sinistra vicino al bordo destro del grafico
            right = cx > pl + size - 60
            tx, anchor = (cx - 5, "end") if right else (cx + 5, "start")
            labels.append(f'<text class="lab" x="{_f(tx)}" y="{_f(max(pt + 9, cy - 4))}" text-anchor="{anchor}" '
                          f'font-size="9" font-weight="bold" fill="{OUTLIER_LABEL}">{_e(_residue_label(p))}</text>')
    out.extend(labels)
    out.append("</svg>")
    return "".join(out)


def _ticks(residues: list[dict], count: int = 10) -> list[int]:
    n = len(residues)
    if n <= 1:
        return [0] if n else []
    raw = max(1, n // count)
    step = next((s for s in (1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000) if s >= raw), raw)
    return list(range(0, n, step))


def _x_axis(residues: list[dict], x, top: float, bottom: float) -> list[str]:
    """Etichette dei residui e confini di catena di un grafico per residuo."""
    out = []
    for i in _ticks(residues):
        r = residues[i]
        out.append(f'<line x1="{_f(x(i))}" x2="{_f(x(i))}" y1="{_f(bottom)}" y2="{_f(bottom + 3)}" stroke="#7b8794"/>')
        out.append(f'<text x="{_f(x(i))}" y="{_f(bottom + 13)}" text-anchor="middle" fill="#52606d">'
                   f'{_e(str(r.get("chain") or "") + str(r.get("resnum") or ""))}</text>')
    for i in range(1, len(residues)):
        if residues[i].get("chain") != residues[i - 1].get("chain"):
            xm = (x(i - 1) + x(i)) / 2
            out.append(f'<line x1="{_f(xm)}" x2="{_f(xm)}" y1="{_f(top)}" y2="{_f(bottom)}" stroke="#52606d" '
                       'stroke-dasharray="2 2"/>')
            out.append(f'<text x="{_f(xm + 3)}" y="{_f(top + 9)}" fill="#52606d">chain '
                       f'{_e(residues[i].get("chain"))}</text>')
    return out


def profile_svg(residues: list[dict], values: list[Optional[float]], *, title: str,
                threshold: Optional[float] = None, threshold_label: str = "", flag_above: bool = True,
                y_range: Optional[tuple[float, float]] = None, guides: Iterable[tuple[float, str]] = (),
                digits: int = 2, mark: bool = True, shade: Iterable[tuple[int, int, str]] = ()) -> str:
    """Profilo per residuo (linea interrotta tra catene e numerazioni non consecutive), con soglia tratteggiata e i
    residui oltre la soglia (sopra se `flag_above`, altrimenti sotto) segnati in rosso (`mark`). `shade`: tratti
    (indice iniziale, finale, descrizione) evidenziati sullo sfondo. '' se mancano i valori."""
    n = len(residues)
    vals = [float(v) if _isnum(v) else None for v in values[:n]] + [None] * max(0, n - len(values))
    numeric = [v for v in vals if v is not None]
    if n < 2 or len(numeric) < 2:
        return ""
    width, height, pl, pr, pt, pb = 760, 190, 58, 14, 24, 34
    pw, ph = width - pl - pr, height - pt - pb
    if y_range:
        lo, hi = y_range
    else:
        extra = [threshold] if _isnum(threshold) else []
        lo, hi = min(numeric + extra), max(numeric + extra)
        margin = (hi - lo) * 0.06 or 1.0
        lo, hi = lo - margin, hi + margin

    def x(i: float) -> float:
        return pl + i * pw / (n - 1)

    def y(v: float) -> float:
        return pt + (hi - max(lo, min(hi, v))) / (hi - lo) * ph

    out = [_svg_open(width, height, title),
           f'<text x="{pl}" y="14" font-size="11" font-weight="bold" fill="#1f2933">{_e(title)}</text>',
           f'<rect x="{pl}" y="{pt}" width="{pw}" height="{ph}" fill="#f7f9fb" stroke="#9aa5b1"/>']
    for a, b, label in shade:
        x0, x1 = max(pl, x(a - 0.5)), min(pl + pw, x(b + 0.5))
        out.append(f'<rect class="shade" x="{_f(x0)}" y="{pt}" width="{_f(max(1.0, x1 - x0))}" height="{ph}" '
                   f'fill="#fbe3e1"><title>{_e(label)}</title></rect>')
    for value, label in guides:
        out.append(f'<line x1="{pl}" x2="{pl + pw}" y1="{_f(y(value))}" y2="{_f(y(value))}" stroke="#c4cdd5"/>')
        out.append(f'<text x="{pl + pw - 2}" y="{_f(y(value) - 2)}" text-anchor="end" fill="#7b8794">'
                   f'{_e(label)}</text>')
    for value in (lo, (lo + hi) / 2, hi):
        out.append(f'<text x="{pl - 5}" y="{_f(y(value) + 3)}" text-anchor="end" fill="#52606d">'
                   f'{_num(value, digits)}</text>')
    path, pen = [], False
    for i, v in enumerate(vals):
        if v is None:
            pen = False
            continue
        joined = pen and _consecutive(residues[i - 1], residues[i])
        path.append(f"{'L' if joined else 'M'}{_f(x(i))},{_f(y(v))}")
        pen = True
    out.append(f'<path d="{" ".join(path)}" fill="none" stroke="#1d4e89" stroke-width="1.4"/>')
    if _isnum(threshold):
        ty = y(threshold)
        out.append(f'<line x1="{pl}" x2="{pl + pw}" y1="{_f(ty)}" y2="{_f(ty)}" stroke="#c62828" '
                   'stroke-dasharray="5 3"/>')
        if threshold_label:
            out.append(f'<text x="{pl + pw - 2}" y="{_f(ty - 3)}" text-anchor="end" fill="#c62828">'
                       f'{_e(threshold_label)}</text>')
        for i, v in enumerate(vals):
            if mark and v is not None and (v > threshold if flag_above else v < threshold):
                out.append(f'<circle class="flag" cx="{_f(x(i))}" cy="{_f(y(v))}" r="2.2" fill="#c62828">'
                           f'<title>{_e(_residue_label(residues[i]))}: {_num(v, digits)}</title></circle>')
    out.extend(_x_axis(residues, x, pt, pt + ph))
    out.append("</svg>")
    return "".join(out)


DISORDER_TITLE = "Predicted disorder (FoldIndex, 51-residue window)"


def disorder_svg(residues: list[dict], scores: list[Optional[float]], flags: list[bool]) -> str:
    """Profilo di FoldIndex del consenso (F5.5): soglia 0 (sotto: probabilmente disordinato) e, sullo sfondo, le
    regioni disordinate lunghe. I singoli residui sotto 0 non si segnano: conta la regione di almeno 30 residui."""
    shade = []
    for a, b in disorder_mod.ranges(flags[:len(residues)]):
        first, last = residues[a].get("resnum"), residues[b].get("resnum")
        shade.append((a, b, f"predicted disordered region {first}-{last} (chain {residues[a].get('chain')})"))
    return profile_svg(residues, scores, title=DISORDER_TITLE, threshold=0.0, threshold_label="0 (below: disorder)",
                       flag_above=False, mark=False, shade=shade, digits=2)


def ss_strip_svg(residues: list[dict]) -> str:
    """Striscia della struttura secondaria (3 stati DSSP) lungo la sequenza, con i confini di catena."""
    n = len(residues)
    if not n:
        return ""
    width, height, pl, pr, pt, bar = 760, 62, 58, 14, 10, 18  # sotto la barra: etichette dei residui
    pw = width - pl - pr

    def x(i: float) -> float:
        return pl + i * pw / n

    out = [_svg_open(width, height, "Secondary structure per residue")]
    states = [_choice(r.get("ss3"), SS_FILL, "C") for r in residues]
    i = 0
    while i < n:
        state = states[i]
        j = i + 1
        while j < n and states[j] == state and residues[j].get("chain") == residues[j - 1].get("chain"):
            j += 1
        h = bar if state != "C" else bar / 3
        out.append(f'<rect x="{_f(x(i))}" y="{_f(pt + (bar - h) / 2)}" width="{_f(x(j) - x(i))}" height="{_f(h)}" '
                   f'fill="{SS_FILL[state]}"/>')
        i = j
    out.extend(_x_axis(residues, lambda k: x(k + 0.5), pt, pt + bar + 4))
    out.append("</svg>")
    return "".join(out)


# colori fissi dei grafici a barre (scelti dal codice, mai dai dati): stessi toni del CSS del documento
BAR_COLOR = {"accent": "#1d4e89", "ok": "#1e7b4a", "warn": "#c77700", "err": "#b3261e", "info": "#2f7f9e",
             "muted": "#9aa5b1", "pos": "#1d4ed8", "neg": "#c62828", "chain2": "#7c3aed"}


def bars_svg(items: list[tuple[str, Any, str]], *, title: str, digits: int = 2, threshold: Optional[float] = None,
             threshold_label: str = "", y_range: Optional[tuple[float, float]] = None, height: int = 200,
             dots: bool = False) -> str:
    """Grafico a barre verticali dallo zero (anche negative): `items` = (etichetta, valore, chiave di BAR_COLOR); un
    valore assente lascia lo spazio vuoto. Etichette ruotate oltre 12 barre, una ogni tante oltre 40. Con `dots` un
    punto per valore su una scala adattata ai dati (senza lo zero: punteggi come il DOPE, vicini fra loro e lontani
    da zero). '' senza valori."""
    n = len(items)
    numeric = [float(v) for _l, v, _c in items if _isnum(v)]
    if not numeric:
        return ""
    rotate = n > 12
    width, pl, pr, pt, pb = 760, 58, 14, 24, (62 if rotate else 30)
    height += pb - 30
    pw, ph = width - pl - pr, height - pt - pb
    if y_range:
        lo, hi = y_range
    elif dots:
        extra = [float(threshold)] if _isnum(threshold) else []
        lo, hi = min(numeric + extra), max(numeric + extra)
        margin = (hi - lo) * 0.12 or max(1.0, abs(hi) * 0.01)
        lo, hi = lo - margin, hi + margin
    else:
        extra = [float(threshold)] if _isnum(threshold) else []
        lo, hi = min(numeric + extra + [0.0]), max(numeric + extra + [0.0])
        margin = (hi - lo) * 0.06 or 1.0
        lo, hi = (lo - margin if lo < 0 else lo), (hi + margin if hi > 0 else hi)

    def y(v: float) -> float:
        return pt + (hi - max(lo, min(hi, v))) / (hi - lo) * ph

    band = pw / n
    bw = max(0.6, band * (0.8 if n <= 200 else 1.0))
    out = [_svg_open(width, height, title),
           f'<text x="{pl}" y="14" font-size="11" font-weight="bold" fill="#1f2933">{_e(title)}</text>',
           f'<rect x="{pl}" y="{pt}" width="{pw}" height="{ph}" fill="#f7f9fb" stroke="#9aa5b1"/>']
    ticks = (lo, (lo + hi) / 2, hi) if dots else sorted({lo, hi, *([0.0] if lo < 0 < hi else [])})
    for value in ticks:
        out.append(f'<text x="{pl - 5}" y="{_f(y(value) + 3)}" text-anchor="end" fill="#52606d">{_num(value, digits)}</text>')
    zero = y(0.0)
    for i, (label, value, color) in enumerate(items):
        if not _isnum(value):
            continue
        fill = BAR_COLOR.get(color, BAR_COLOR["accent"])
        tip = f"<title>{_e(label)}: {_num(value, digits)}</title>"
        if dots:
            cx = pl + (i + 0.5) * band
            out.append(f'<line x1="{_f(cx)}" x2="{_f(cx)}" y1="{pt}" y2="{pt + ph}" stroke="#d9e2ec"/>')
            out.append(f'<circle class="dot" cx="{_f(cx)}" cy="{_f(y(float(value)))}" r="5" fill="{fill}">{tip}</circle>')
            continue
        top, bottom = sorted((y(float(value)), zero))
        out.append(f'<rect class="bar" x="{_f(pl + i * band + (band - bw) / 2)}" y="{_f(top)}" width="{_f(bw)}" '
                   f'height="{_f(max(0.6, bottom - top))}" fill="{fill}">{tip}</rect>')
    if lo < 0 < hi and not dots:
        out.append(f'<line x1="{pl}" x2="{pl + pw}" y1="{_f(zero)}" y2="{_f(zero)}" stroke="#52606d"/>')
    if _isnum(threshold):
        ty = y(float(threshold))
        out.append(f'<line x1="{pl}" x2="{pl + pw}" y1="{_f(ty)}" y2="{_f(ty)}" stroke="#c62828" stroke-dasharray="5 3"/>')
        if threshold_label:
            out.append(f'<text x="{pl + pw - 2}" y="{_f(ty - 3)}" text-anchor="end" fill="#c62828">'
                       f"{_e(threshold_label)}</text>")
    step = max(1, math.ceil(n / 40))
    for i in range(0, n, step):
        cx, ly = pl + (i + 0.5) * band, pt + ph + 12
        label = _e(str(items[i][0])[:16])
        if rotate:
            out.append(f'<text x="{_f(cx)}" y="{_f(ly)}" text-anchor="end" fill="#52606d" '
                       f'transform="rotate(-45 {_f(cx)} {_f(ly)})">{label}</text>')
        else:
            out.append(f'<text x="{_f(cx)}" y="{_f(ly)}" text-anchor="middle" fill="#52606d">{label}</text>')
    out.append("</svg>")
    return "".join(out)


def stack_svg(parts: list[tuple[str, Any, str]], *, title: str) -> str:
    """Barra orizzontale impilata delle percentuali (etichetta, valore, colore esadecimale costante), con il valore
    nei tratti abbastanza larghi. '' se il totale è zero."""
    values = [(label, float(v), color) for label, v, color in parts if _isnum(v) and v > 0]
    total = sum(v for _l, v, _c in values)
    if total <= 0:
        return ""
    width, pl, pr, bar = 760, 8, 8, 26
    pw = width - pl - pr
    out = [_svg_open(width, bar + 4, title)]
    x = float(pl)
    for label, value, color in values:
        w = value / total * pw
        out.append(f'<rect class="seg" x="{_f(x)}" y="2" width="{_f(w)}" height="{bar}" fill="{color}">'
                   f"<title>{_e(label)}: {_num(value / total * 100, 1, '%')}</title></rect>")
        if w > 44:
            out.append(f'<text x="{_f(x + w / 2)}" y="{_f(2 + bar / 2 + 4)}" text-anchor="middle" fill="#ffffff" '
                       f'font-weight="bold">{_num(value / total * 100, 1, "%")}</text>')
        x += w
    out.append("</svg>")
    return "".join(out)


def _stack_figure(parts: list[tuple[str, Any, str]], *, title: str) -> str:
    svg = stack_svg(parts, title=title)
    if not svg:
        return ""
    legend = "".join(f'<span class="swatch" style="background:{color}"></span>{_e(label)} {_num(v, 1, "%")}'
                     for label, v, color in parts if _isnum(v))
    return f"<figure><figcaption><b>{_e(title)}</b></figcaption>{svg}<figcaption>{legend}</figcaption></figure>"


def _runs(flags: list[bool]) -> list[tuple[int, int]]:
    """Tratti consecutivi (inizio, fine compresa) dei valori veri."""
    out, start = [], None
    for i, flag in enumerate(list(flags) + [False]):
        if flag and start is None:
            start = i
        elif not flag and start is not None:
            out.append((start, i - 1))
            start = None
    return out


# colori delle segnalazioni del consenso (come --sig-* del tema chiaro dell'interfaccia)
SIGNAL_FILL = {"rama": "#dc2626", "clash": "#b45309", "dope": "#7c3aed", "qmean": "#0369a1", "prosa": "#047857"}
DISORDER_FILL, PREDICTOR_FILL = "#64748b", "#be185d"
TRACKS_TITLE = "Flags per residue"


def tracks_svg(residues: list[dict], cons: dict) -> str:
    """Tracce del consenso lungo la sequenza (come ConsensusTracks dell'interfaccia): una riga per metodo con i
    residui segnalati, il numero di metodi per residuo, le regioni problematiche (piene; tratteggiate se attese in
    una regione disordinata) e, se ci sono, disordine predetto e divergenza dalla predizione. '' senza i dati."""
    per = cons.get("per_residue") if isinstance(cons.get("per_residue"), dict) else {}
    flags = per.get("flags") or []
    n = len(residues)
    if n < 2 or len(flags) != n:
        return ""
    lanes: list[tuple[str, list[bool], str]] = []
    for s in per.get("signals") or []:
        key = _choice(s.get("key"), SIGNAL_FILL, "")
        if key:
            lanes.append((str(s.get("label") or key), [key in (f or []) for f in flags], SIGNAL_FILL[key]))
    dis = cons.get("disorder") if isinstance(cons.get("disorder"), dict) else {}
    if len(dis.get("flags") or []) == n:
        lanes.append(("Predicted disorder", [bool(f) for f in dis["flags"]], DISORDER_FILL))
    pred = cons.get("predictor") if isinstance(cons.get("predictor"), dict) else {}
    if len(pred.get("flags") or []) == n:
        lanes.append(("Diverges from the prediction", [bool(f) for f in pred["flags"]], PREDICTOR_FILL))
    width, pl, pr, pt, lane, gap, count_h = 760, 132, 14, 22, 11, 4, 26
    pw = width - pl - pr
    counts = [len(f or []) for f in flags]
    top_count = max(3, *counts)
    rows_h = len(lanes) * (lane + gap) + count_h + gap + lane
    height = pt + rows_h + 30

    def x(i: float) -> float:
        return pl + i * pw / n

    out = [_svg_open(width, height, TRACKS_TITLE),
           f'<text x="{pl}" y="14" font-size="11" font-weight="bold" fill="#1f2933">{TRACKS_TITLE}</text>']
    y0 = pt
    for label, values, color in lanes:
        out.append(f'<text x="{pl - 6}" y="{_f(y0 + lane - 2)}" text-anchor="end" fill="#1f2933">{_e(label)}</text>')
        out.append(f'<rect x="{pl}" y="{_f(y0)}" width="{pw}" height="{lane}" fill="#f7f9fb"/>')
        for a, b in _runs(values):
            out.append(f'<rect class="trk" x="{_f(x(a))}" y="{_f(y0)}" width="{_f(max(0.8, x(b + 1) - x(a)))}" '
                       f'height="{lane}" fill="{color}"/>')
        y0 += lane + gap
    out.append(f'<text x="{pl - 6}" y="{_f(y0 + count_h - 4)}" text-anchor="end" fill="#1f2933">Methods per '
               'residue</text>')
    out.append(f'<rect x="{pl}" y="{_f(y0)}" width="{pw}" height="{count_h}" fill="#f7f9fb"/>')
    for i, c in enumerate(counts):
        if c:
            h = count_h * min(c, top_count) / top_count
            tone = "#b3261e" if c >= 2 else "#c77700"
            out.append(f'<rect x="{_f(x(i))}" y="{_f(y0 + count_h - h)}" width="{_f(max(0.8, x(i + 1) - x(i)))}" '
                       f'height="{_f(h)}" fill="{tone}"><title>{_e(_residue_label(residues[i]))}: {c} '
                       'methods</title></rect>')
    y0 += count_h + gap
    out.append(f'<text x="{pl - 6}" y="{_f(y0 + lane - 2)}" text-anchor="end" fill="#1f2933">Problem regions</text>')
    out.append(f'<rect x="{pl}" y="{_f(y0)}" width="{pw}" height="{lane}" fill="#f7f9fb"/>')
    for r in cons.get("regions") or []:
        a, b = r.get("start_index"), r.get("end_index")
        if not (isinstance(a, int) and isinstance(b, int) and 0 <= a <= b < n):
            continue
        style = ('fill="#fff6e6" stroke="#c77700" stroke-dasharray="3 2"' if r.get("expected")
                 else 'fill="#b3261e"')
        out.append(f'<rect class="region" x="{_f(x(a))}" y="{_f(y0)}" width="{_f(max(1.0, x(b + 1) - x(a)))}" '
                   f'height="{lane}" {style}><title>{_e(r.get("text"))}</title></rect>')
    y0 += lane
    out.extend(_x_axis(residues, lambda k: x(k + 0.5), pt, y0 + 2))
    out.append("</svg>")
    return "".join(out)


def _tracks_legend(cons: dict) -> str:
    per = cons.get("per_residue") if isinstance(cons.get("per_residue"), dict) else {}
    parts = [f'<span class="swatch" style="background:{SIGNAL_FILL[s["key"]]}"></span>{_e(s.get("label"))}'
             for s in per.get("signals") or [] if isinstance(s, dict) and s.get("key") in SIGNAL_FILL]
    if isinstance(cons.get("disorder"), dict):
        parts.append(f'<span class="swatch" style="background:{DISORDER_FILL}"></span>predicted disorder')
    if isinstance(cons.get("predictor"), dict):
        parts.append(f'<span class="swatch" style="background:{PREDICTOR_FILL}"></span>diverges from the prediction')
    parts.append('<span class="swatch" style="background:#b3261e"></span>problem region (solid) or 2+ methods')
    parts.append('<span class="swatch" style="background:#fff6e6;box-shadow:inset 0 0 0 1px #c77700"></span>region '
                 'expected from predicted disorder')
    return "".join(parts)


# ---------------------------------------------------------------------------------------------- blocchi di testo
def sequence_block(sequence: str, width: int = 60, group: int = 10) -> str:
    """Sequenza a righe di `width` residui in gruppi di `group`, con la posizione del primo residuo della riga."""
    lines = []
    for start in range(0, len(sequence), width):
        chunk = sequence[start:start + width]
        groups = " ".join(chunk[i:i + group] for i in range(0, len(chunk), group))
        lines.append(f"{start + 1:>6}  {groups}")
    return '<pre class="seq">' + _e("\n".join(lines)) + "</pre>"


def alignment_blocks(entries: list[sequences.PirEntry], width: int = 60) -> str:
    """Allineamento PIR a blocchi di `width` colonne: righello delle colonne, per ogni voce il numero del primo e
    dell'ultimo residuo del blocco (contati sulla voce), residui identici al bersaglio evidenziati e riga di
    conservazione Clustal ('*' identico, ':' gruppo forte, '.' gruppo debole)."""
    if not entries:
        return ""
    seqs = [e.sequence for e in entries]
    total = max(len(s) for s in seqs)
    target = next((e.sequence for e in entries if e.kind == "sequence"), "")
    conservation = sequences.consensus_line(seqs) if len({len(s) for s in seqs}) == 1 else ""
    names = [e.code[:24] for e in entries]
    name_w = max(len(n) for n in names)
    pad = " " * (name_w + 7)
    counts = [0] * len(entries)
    blocks = []
    for start in range(0, total, width):
        stop = min(total, start + width)
        ruler = [" "] * (stop - start)
        for col in range(start + 10, stop + 1, 10):
            label = str(col)
            end = col - start
            for k, ch in enumerate(label):
                pos = end - len(label) + k
                if 0 <= pos < len(ruler):
                    ruler[pos] = ch
        rows = [_e(pad + "".join(ruler))]
        for k, e in enumerate(entries):
            chunk = e.sequence[start:stop]
            residues = _letters(chunk)
            first = counts[k] + 1 if residues else counts[k]
            counts[k] += residues
            body = []
            for col, ch in enumerate(chunk, start=start):
                same = e.kind != "sequence" and ch.isalpha() and col < len(target) and target[col] == ch
                body.append(f'<b class="id">{_e(ch)}</b>' if same else _e(ch))
            rows.append(f'{_e(names[k].ljust(name_w))} {first:>5} {"".join(body)} {counts[k]}')
        if conservation:
            line = "".join("/" if col < len(target) and target[col] == "/" else conservation[col]
                           for col in range(start, stop))
            rows.append(_e(pad + line))
        blocks.append('<pre class="aln blk">' + "\n".join(rows) + "</pre>")
    return "".join(blocks)


# ---------------------------------------------------------------------------------------------- legenda e fonti
REFERENCES = {
    "modeller": "Šali A., Blundell T.L. (1993) Comparative protein modelling by satisfaction of spatial restraints. "
                "J. Mol. Biol. 234:779–815.",
    "dope": "Shen M.Y., Sali A. (2006) Statistical potential for assessment and prediction of protein structures. "
            "Protein Sci. 15:2507–2524.",
    "ga341": "Melo F., Sánchez R., Sali A. (2002) Statistical potentials for fold assessment. Protein Sci. "
             "11:430–448.",
    "ga341_b": "John B., Sali A. (2003) Comparative protein structure modeling by iterative alignment, model building "
               "and model assessment. Nucleic Acids Res. 31:3982–3992.",
    "qmean": "Benkert P., Biasini M., Schwede T. (2011) Toward the estimation of the absolute quality of individual "
             "protein structure models. Bioinformatics 27:343–350.",
    "prosa": "Wiederstein M., Sippl M.J. (2007) ProSA-web: interactive web service for the recognition of errors in "
             "three-dimensional structures of proteins. Nucleic Acids Res. 35:W407–W410.",
    "prosa_b": "Sippl M.J. (1993) Recognition of errors in three-dimensional structures of proteins. Proteins "
               "17:355–362.",
    "procheck": "Laskowski R.A., MacArthur M.W., Moss D.S., Thornton J.M. (1993) PROCHECK: a program to check the "
                "stereochemical quality of protein structures. J. Appl. Cryst. 26:283–291.",
    "alphafold": "Jumper J. et al. (2021) Highly accurate protein structure prediction with AlphaFold. Nature "
                 "596:583–589.",
    "afdb": "Tunyasuvunakool K. et al. (2021) Highly accurate protein structure prediction for the human proteome. "
            "Nature 596:590–596.",
    "lddt": "Mariani V., Biasini M., Barbato A., Schwede T. (2013) lDDT: a local superposition-free score for "
            "comparing protein structures and models using distance difference tests. Bioinformatics 29:2722–2728.",
    "ramachandran": "Ramachandran G.N., Ramakrishnan C., Sasisekharan V. (1963) Stereochemistry of polypeptide chain "
                    "configurations. J. Mol. Biol. 7:95–99.",
    "lovell": "Lovell S.C. et al. (2003) Structure validation by Cα geometry: φ, ψ and Cβ deviation. Proteins "
              "50:437–450.",
    "probe": "Word J.M. et al. (1999) Visualizing and quantifying molecular goodness-of-fit: small-probe contact dots "
             "with explicit hydrogen atoms. J. Mol. Biol. 285:1711–1733.",
    "dssp": "Kabsch W., Sander C. (1983) Dictionary of protein secondary structure: pattern recognition of "
            "hydrogen-bonded and geometrical features. Biopolymers 22:2577–2637.",
    "sasa": "Shrake A., Rupley J.A. (1973) Environment and exposure to solvent of protein atoms. Lysozyme and "
            "insulin. J. Mol. Biol. 79:351–371.",
    "tien": "Tien M.Z., Meyer A.G., Sydykova D.K., Spielman S.J., Wilke C.O. (2013) Maximum allowed solvent "
            "accessibilites of residues in proteins. PLoS ONE 8:e80635.",
    "rost": "Rost B. (1999) Twilight zone of protein sequence alignments. Protein Eng. 12:85–94.",
    "harding": "Harding M.M. (2006) Small revisions to predicted distances around metal sites in proteins. "
               "Acta Cryst. D62:678–682.",
    "cmm": "Zheng H., Cooper D.R., Porebski P.J., Shabalin I.G., Handing K.B., Minor W. (2017) CheckMyMetal: a "
           "macromolecular metal-binding validation tool. Acta Cryst. D73:223–233.",
    "kuppuraj": "Kuppuraj G., Dudev M., Lim C. (2009) Factors governing metal–ligand distances and coordination "
                "geometries of metal complexes. J. Phys. Chem. B 113:2952–2960.",
    "biolip": "Yang J., Roy A., Zhang Y. (2013) BioLiP: a semi-manually curated database for biologically relevant "
              "ligand–protein interactions. Nucleic Acids Res. 41:D1096–D1103.",
    "foldindex": "Prilusky J., Felder C.E., Zeev-Ben-Mordehai T., Rydberg E.H., Man O., Beckmann J.S., Silman I., "
                 "Sussman J.L. (2005) FoldIndex: a simple tool to predict whether a given protein sequence is "
                 "intrinsically unfolded. Bioinformatics 21:3435–3438.",
    "uversky": "Uversky V.N., Gillespie J.R., Fink A.L. (2000) Why are 'natively unfolded' proteins unstructured "
               "under physiologic conditions? Proteins 41:415–427.",
    "kyte": "Kyte J., Doolittle R.F. (1982) A simple method for displaying the hydropathic character of a protein. "
            "J. Mol. Biol. 157:105–132.",
    "ward": "Ward J.J., Sodhi J.S., McGuffin L.J., Buxton B.F., Jones D.T. (2004) Prediction and functional analysis "
            "of native disorder in proteins from the three kingdoms of life. J. Mol. Biol. 337:635–645.",
    # analisi strutturale (F7)
    "krissinel": "Krissinel E., Henrick K. (2007) Inference of macromolecular assemblies from crystalline state. J. "
                 "Mol. Biol. 372:774–797.",
    "janin2008": "Janin J., Bahadur R.P., Chakrabarti P. (2008) Protein-protein interaction and quaternary structure. "
                 "Q. Rev. Biophys. 41:133–180.",
    "loconte": "Lo Conte L., Chothia C., Janin J. (1999) The atomic structure of protein-protein recognition sites. J. "
               "Mol. Biol. 285:2177–2198.",
    "baker": "Baker E.N., Hubbard R.E. (1984) Hydrogen bonding in globular proteins. Prog. Biophys. Mol. Biol. "
             "44:97–179.",
    "barlow": "Barlow D.J., Thornton J.M. (1983) Ion-pairs in proteins. J. Mol. Biol. 168:867–885.",
    "richardson": "Richardson J.S. (1981) The anatomy and taxonomy of protein structure. Adv. Protein Chem. "
                  "34:167–339.",
    # complessi e omo-oligomeri (F5.3)
    "dockq": "Basu S., Wallner B. (2016) DockQ: a quality measure for protein-protein docking models. PLoS ONE "
             "11:e0161879.",
    "capri": "Méndez R., Leplae R., De Maria L., Wodak S.J. (2003) Assessment of blind predictions of protein-protein "
             "interactions: current status of docking methods. Proteins 52:51–67.",
    # rifinitura energetica (F9.1)
    "openmm": "Eastman P. et al. (2017) OpenMM 7: rapid development of high performance algorithms for molecular "
              "dynamics. PLoS Comput. Biol. 13:e1005659.",
    "ff14sb": "Maier J.A., Martinez C., Kasavajhala K., Wickstrom L., Hauser K.E., Simmerling C. (2015) ff14SB: "
              "improving the accuracy of protein side chain and backbone parameters from ff99SB. J. Chem. Theory "
              "Comput. 11:3696–3713.",
    "obc": "Onufriev A., Bashford D., Case D.A. (2004) Exploring protein native states and large-scale conformational "
           "changes with a modified generalized Born model. Proteins 55:383–394.",
    "lbfgs": "Liu D.C., Nocedal J. (1989) On the limited memory BFGS method for large scale optimization. Math. "
             "Program. 45:503–528.",
    "kabsch": "Kabsch W. (1976) A solution for the best rotation to relate two sets of vectors. Acta Cryst. "
              "A32:922–923.",
    # confronto con una predizione esterna (F9.3)
    "esmfold": "Lin Z., Akin H., Rao R., Hie B., Zhu Z., Lu W., Smetanin N., Verkuil R., Kabeli O., Shmueli Y., dos "
               "Santos Costa A., Fazel-Zarandi M., Sercu T., Candido S., Rives A. (2023) Evolutionary-scale prediction "
               "of atomic-level protein structure with a language model. Science 379:1123–1130.",
    "tmscore": "Zhang Y., Skolnick J. (2004) Scoring function for automated assessment of protein structure template "
               "quality. Proteins 57:702–710.",
    "xu_zhang": "Xu J., Zhang Y. (2010) How significant is a protein structure similarity with TM-score = 0.5? "
                "Bioinformatics 26:889–895.",
}

LEGEND = {
    "identity": ("Identity and coverage", "identity = identical residues / columns where target and template both have "
                                         "a residue, in the alignment used by MODELLER; coverage = those columns / "
                                         "residues of the target. Below 25–30% identity the alignment is in the "
                                         "twilight zone (Rost 1999)."),
    "dope": ("DOPE", "statistical energy of MODELLER (Discrete Optimized Protein Energy, Shen & Sali 2006), in "
                     "arbitrary units: more negative is better; it can be compared only between models of the same "
                     "sequence."),
    "zdope": ("zDOPE", "DOPE normalized with respect to native structures: below −1 the model is similar to a native "
                       "structure, positive values probably indicate a poor model (MODELLER manual)."),
    "ga341": ("GA341", "reliability of the fold from 0 to 1 (Melo et al. 2002; John & Sali 2003): above 0.7 the fold "
                       "is considered reliable. It also depends on the identity with the template."),
    "molpdf": ("molpdf", "objective function of MODELLER (violation of the spatial restraints): lower means better "
                         "satisfied restraints; it cannot be compared between different alignments."),
    "grade": ("MakPhi grade A–D", "100 − Ramachandran penalty (8 points per percentage point of outliers above 0.5%, at "
                                 "most 40) − clash penalty (clashscore / 1.5, at most 30) − zDOPE penalty (10 points "
                                 "per unit above −1, at most 20). A ≥ 85, B ≥ 70, C ≥ 55, D below 55."),
    "rama": ("Ramachandran", "backbone φ/ψ dihedrals (Ramachandran et al. 1963) classified into favored and allowed "
                             "regions calibrated on the MolProbity areas (Lovell et al. 2003), distinct for the "
                             "general case, glycine and proline; pre-proline uses the general regions. The regions are "
                             "an approximation of the real contours."),
    "clash": ("Clashscore", "severe steric contacts (overlap of the Probe van der Waals radii, Word et al. 1999, above "
                            "0.4 Å; 0.8 Å for the N/O pairs that can form a hydrogen bond) per 1000 heavy atoms, "
                            "excluding pairs within 3 covalent bonds and waters. Without explicit hydrogens it can be "
                            "compared with MolProbity only as an order of magnitude."),
    "consensus": ("Consensus", "each available method is mapped to 0–100 with a piecewise linear scale built on the "
                              "thresholds of the literature (70 = reliability threshold, 40 = problem threshold); the "
                              "consensus is the weighted average of the available methods only. Bands: good ≥ 70, "
                              "intermediate 40–70, poor < 40. Two methods disagree when one is in the good band and "
                              "the other in the poor band."),
    "regions": ("Problem regions", "segments of at least 3 residues flagged by at least 2 methods, with one "
                                         "unflagged residue tolerated between two flagged ones; a segment does not "
                                         "cross chains or breaks in the numbering."),
    "dope_profile": ("DOPE profile", "DOPE energy per residue as a moving average over 15 residues computed by "
                                     "MODELLER (assess_dope); it has no absolute threshold: the peaks above mean + 1 "
                                     "standard deviation of the profile of the same structure are flagged."),
    "qmean": ("QMEAN", "QMEAN4 Z-score (Benkert et al. 2011): close to 0 quality comparable to experimental structures "
                       "of the same size, −4 or less low quality. Local score per residue from 0 to 1: below 0.6 low "
                       "quality expected (SWISS-MODEL)."),
    "prosa": ("ProSA II", "z-score of the pair and surface energy compared with native structures of the same length "
                          "(Sippl 1993; Wiederstein & Sippl 2007); energy over the 10-residue window above 0 = "
                          "potentially problematic parts."),
    "procheck": ("PROCHECK", "percentage of residues in the core regions of the Ramachandran plot (Laskowski et al. "
                             "1993): over 90% expected for structures at 2 Å or better; overall G-factor above −0.5 "
                             "normal, below −1 unusual."),
    "plddt": ("pLDDT", "local confidence of the predictor (AlphaFold, ESMFold) from 0 to 100 (predicted lDDT-Cα; "
                       "Jumper et al. 2021; Lin et al. 2023; Mariani et al. 2013), in the B-factor column. AlphaFold "
                       "DB bands (Tunyasuvunakool et al. 2021): ≥ 90 very high, 70–90 confident, 50–70 low, < 50 very "
                       "low (often disorder). A predicted model is a prediction, not an experimental structure."),
    "ss": ("Secondary structure", "DSSP assignment (Kabsch & Sander 1983) reduced to 3 states: helix (H, G, I), "
                                   "β-strand (E, B), coil (T, S and the rest)."),
    "disorder": ("Predicted disorder", "FoldIndex (Prilusky et al. 2005) from the sequence of the structure alone: "
                                       "2.785·⟨H⟩ − |⟨R⟩| − 1.151 over a 51-residue window, with ⟨H⟩ mean "
                                       "Kyte-Doolittle hydropathy on 0–1 and ⟨R⟩ mean net charge (charge-hydropathy "
                                       "boundary of Uversky et al. 2000); below 0 probably disordered. Regions of at "
                                       "least 30 residues (Ward et al. 2004), with at most 3 residues above 0 "
                                       "tolerated: expected to be unreliable in the model. Informative signal, outside "
                                       "the consensus score. A simple method, much less accurate than modern "
                                       "predictors (IUPred2A, deep learning): it sees neither disorder with the "
                                       "composition of a folded protein nor the context (partners, cofactors)."),
    "sasa": ("Relative SASA", "solvent-accessible surface (Shrake & Rupley 1973 or mkdssp) divided by the maximum area "
                              "of the residue (Tien et al. 2013); buried below 20%."),
    "ligands": ("Ligands and metals", "for each heteroatom group: residues within 4 Å, clashes between heavy atoms "
                                     "below 2.2 Å (excluding coordination and covalent bonds of the template); for "
                                     "metals, N, O, S donors within the expected distance + 0.5 Å (Harding 2006), "
                                     "normal within ± 0.25 Å, coordination number compared with the typical range and "
                                     "geometry from the donor–metal–donor angles with vacant positions (gRMSD above "
                                     "13.5° to be checked, above 21.5° anomalous; Zheng et al. 2017). In models, "
                                     "comparison with the residues that coordinate the metal in the template. The A–D "
                                     "grade does not take this into account."),
    "disulfide": ("Disulfide bridges", "pairs of cysteines with SG–SG within 2.0 ± 0.2 Å (typical S–S bond about 2.04 "
                                     "Å); χ3 is the CB–SG–SG–CB dihedral, usually close to ±90° (Richardson 1981)."),
    "interface": ("Interfaces", "residues with ΔSASA > 1 Å² between the isolated chain and the pair of chains (Shrake "
                                "& Rupley 1973, 1.4 Å probe, amino acids only); interface area = half of the total "
                                "buried area (PISA convention, Krissinel & Henrick 2007). Interactions across the "
                                "interface: hydrogen bonds (D…A ≤ 3.5 Å, D–H…A ≥ 120°, Baker & Hubbard 1984) and salt "
                                "bridges (N–O ≤ 4.0 Å, Barlow & Thornton 1983). Plausibility from the area alone: "
                                "below 400 Å² low (crystal contacts, Janin et al. 2008), 400–600 Å² uncertain, from "
                                "600 Å² compatible (standard interfaces, Lo Conte et al. 1999): a simple indicator, "
                                "not a classification like PISA or EPPIC."),
    "complex": ("Interfaces of the complex", "each interface of the template (residues with ΔSASA > 1 Å²) is compared "
                                            "with that of the corresponding chains of the model through the alignment: "
                                            "conserved template interface residues (the aligned residue is at the "
                                            "interface in the model too), area of the model and of the template, and "
                                            "DockQ with the template as reference (Basu & Wallner 2016): Fnat = "
                                            "fraction of the residue contacts within 5 Å (CAPRI, Méndez et al. 2003) "
                                            "present in the model; iRMS = backbone RMSD of the residues within 10 Å of "
                                            "the other chain after their superposition; LRMS = backbone RMSD of the "
                                            "shorter chain after the superposition of the longer one; DockQ = (Fnat + "
                                            "1/(1 + (iRMS/1.5)²) + 1/(1 + (LRMS/8.5)²)) / 3. Outcome: ≥ 0.80 high, ≥ "
                                            "0.49 medium, ≥ 0.23 acceptable, below that not reproduced. It measures "
                                            "the fidelity to the interface of the template, not the accuracy with "
                                            "respect to the real complex. Symmetry: MODELLER restraints on the "
                                            "C-alphas of the chains with the same sequence, which make the chains "
                                            "equal (not the arrangement, which comes from the template)."),
    "refine_energy": ("Force field energy", "AMBER ff14SB potential energy with OBC2 implicit solvent (Maier "
                                                    "et al. 2015; Onufriev et al. 2004), in kJ/mol, without the "
                                                    "restraint term (reported separately): before the minimization, on "
                                                    "the structure with the atoms and hydrogens added by PDBFixer, and "
                                                    "at the end. It is meaningful for comparing before and after on "
                                                    "the same structure, not between different structures; a very high "
                                                    "initial value indicates severe steric contacts."),
    "refine_rmsd": ("Backbone RMSD", "N, CA, C and O atoms shared by the starting structure and the "
                                                    "refined one, after the optimal superposition (Kabsch 1976) and "
                                                    "without superposition (the restraints keep the absolute "
                                                    "positions); maximum displacement with the atom that has it. With "
                                                    "the harmonic restraints on the backbone it usually stays below "
                                                    "0.5 Å."),
    "refine_compare": ("Before and after the "
                       "refinement", "the same quality metrics computed on the copy given to OpenMM "
                                                     "(same residues, without ligands or hydrogens) and on the refined "
                                                     "model; \"unchanged\" for differences within the rounding of the "
                                                     "reports. The refinement mainly improves clashes and rotamers; it "
                                                     "does not correct alignment or fold errors."),
    "prediction": ("Comparison with a prediction", "the model (reference) and the prediction by ESMFold (Lin et al. "
                                                   "2023) or AlphaFold DB of the same sequence, with the residues "
                                                   "paired by sequence. TM-score normalized on the model: from 0.5 "
                                                   "same fold (Xu & Zhang 2010; two random structures about 0.17, "
                                                   "Zhang & Skolnick 2004). lDDT-Cα of each residue of the model with "
                                                   "respect to the prediction (Mariani et al. 2013): below 0.5 the "
                                                   "residue diverges; regions of at least 3 divergent residues (one "
                                                   "non-divergent residue tolerated). The prediction is confident in a "
                                                   "region if its mean pLDDT is at least 70 (AlphaFold DB bands, "
                                                   "Tunyasuvunakool et al. 2021): there a divergence more likely "
                                                   "indicates an error of the model (alignment, template); where the "
                                                   "prediction is uncertain the comparison is not informative. With "
                                                   "fewer than 30 residues with a confident prediction the outcome is "
                                                   "inconclusive. In the consensus, agreement = mean lDDT over the "
                                                   "residues with a confident prediction, scale 0.5 → 40 and 0.7 → 70, "
                                                   "weight 0.25 (the lowest). A prediction is not an experimental "
                                                   "measurement."),
}

# mutagenesi in silico e scansione di alanina (F9.2): fonti e voci della legenda delle sezioni "Mutagenesi"
REFERENCES.update({
    "mutate_model": "Feyfant E., Sali A., Fiser A. (2007) Modeling mutations in protein structures. Protein Sci. "
                    "16:2030–2039.",
    "pace_scholtz": "Pace C.N., Scholtz J.M. (1998) A helix propensity scale based on experimental studies of peptides "
                    "and proteins. Biophys. J. 75:422–427.",
    "macarthur": "MacArthur M.W., Thornton J.M. (1991) Influence of proline residues on protein conformation. J. Mol. "
                 "Biol. 218:397–412.",
    "minor_kim": "Minor D.L. Jr., Kim P.S. (1994) Measurement of the β-sheet-forming propensities of amino acids. Nature "
                 "367:660–663.",
    "myers_pace": "Myers J.K., Pace C.N. (1996) Hydrogen bonding stabilizes globular proteins. Biophys. J. "
                  "71:2033–2039.",
    "strop_mayo": "Strop P., Mayo S.L. (2000) Contribution of surface salt bridges to protein stability. Biochemistry "
                  "39:1251–1255.",
    "chothia1974": "Chothia C. (1974) Hydrophobic bonding and accessible surface area in proteins. Nature 248:338–339.",
    "betz": "Betz S.F. (1993) Disulfide bonds and the stability of globular proteins. Protein Sci. 2:1551–1558.",
    "isom": "Isom D.G., Castañeda C.A., Cannon B.R., García-Moreno E.B. (2011) Large shifts in pKa values of lysine "
            "residues buried inside a protein. Proc. Natl. Acad. Sci. USA 108:5260–5265.",
    "blosum": "Henikoff S., Henikoff J.G. (1992) Amino acid substitution matrices from protein blocks. Proc. Natl. Acad. "
              "Sci. USA 89:10915–10919.",
    "kortemme": "Kortemme T., Baker D. (2002) A simple physical model for binding energy hot spots in protein–protein "
                "complexes. Proc. Natl. Acad. Sci. USA 99:14116–14121.",
    "bogan_thorn": "Bogan A.A., Thorn K.S. (1998) Anatomy of hot spots in protein interfaces. J. Mol. Biol. 280:1–9.",
})
LEGEND.update({
    "mutation_class": ("Estimated effect of the mutation", "qualitative class from declared indicators, each with a "
                                                          "weight (strong, moderate, informative): probably "
                                                          "destabilizing with one strong signal or at least two "
                                                          "moderate ones; uncertain with a single moderate signal, "
                                                          "with a buried residue without signals or with only signals "
                                                          "of possible stabilization; probably neutral without signals "
                                                          "on an exposed residue. It is not a ΔΔG: it indicates the "
                                                          "likely direction of the effect on stability."),
    "mutation_dope": ("ΔDOPE of the mutation", "DOPE of the mutant minus that of the wild type reoptimized with the "
                                               "same protocol (same seeds, the best of 3 models is kept for each); in "
                                               "equivalent residues = ΔDOPE / (|DOPE of the wild type| / residues). "
                                               "Local: pairs of atoms with at least one atom in the residues within 8 "
                                               "Å of the sites; between the chains: pairs between the mutated chain "
                                               "and the others. From 1 equivalent residue moderate signal, from 2 "
                                               "strong."),
    "mutation_energy": ("ΔΔE with OpenMM", "(E_mutant − E_wild type) − (E_ref,mutant − E_ref,wild type): AMBER ff14SB "
                                          "potential energies with OBC2 implicit solvent after the minimization with "
                                          "the refinement restraints; the reference (isolated i−1..i+1 tripeptides) "
                                          "removes the part that depends only on the composition. It is an energy "
                                          "without entropy, not a free energy: from 50 kJ/mol moderate signal, from "
                                          "100 strong (beyond the difference measured between two optimized wild "
                                          "types, up to 36 kJ/mol)."),
    "alascan": ("Alanine scan", "each chosen residue becomes alanine with the same protocol as the "
                                        "mutagenesis; glycine and proline excluded (Kortemme & Baker 2002). Probable "
                                        "interface hot spot: interface residue buried in the complex (RSA < 20%) with "
                                        "a contribution to binding (ΔDOPE between the chains ≥ 0.5 equivalent residues "
                                        "or interactions between chains lost); possible with the contribution alone "
                                        "(experimental definition of hot spot: binding ΔΔG ≥ 2 kcal/mol, Bogan & Thorn "
                                        "1998)."),
})

# interazioni, conservazione, tasche ed elettrostatica (F7, F7b): fonti e voci della legenda
REFERENCES.update({
    "mcdonald": "McDonald I.K., Thornton J.M. (1994) Satisfying hydrogen bonding potential in proteins. J. Mol. Biol. "
                "238:777–793.",
    "mcgaughey": "McGaughey G.B., Gagné M., Rappé A.K. (1998) π-Stacking interactions. Alive and well in proteins. J. "
                 "Biol. Chem. 273:15458–15463.",
    "gallivan": "Gallivan J.P., Dougherty D.A. (1999) Cation-π interactions in structural biology. Proc. Natl. Acad. "
                "Sci. USA 96:9459–9464.",
    "salentin": "Salentin S., Schreiber S., Haupt V.J., Adasme M.F., Schroeder M. (2015) PLIP: fully automated "
                "protein–ligand interaction profiler. Nucleic Acids Res. 43:W443–W447.",
    "capra": "Capra J.A., Singh M. (2007) Predicting functionally important residues from sequence conservation. "
             "Bioinformatics 23:1875–1882.",
    "henikoff1994": "Henikoff S., Henikoff J.G. (1994) Position-based sequence weights. J. Mol. Biol. 243:574–578.",
    "fpocket": "Le Guilloux V., Schmidtke P., Tufféry P. (2009) Fpocket: an open source platform for ligand pocket "
               "detection. BMC Bioinformatics 10:168.",
    "schmidtke": "Schmidtke P., Barril X. (2010) Understanding and predicting druggability. A high-throughput method for "
                 "detection of drug binding sites. J. Med. Chem. 53:5858–5867.",
    "apbs": "Baker N.A., Sept D., Joseph S., Holst M.J., McCammon J.A. (2001) Electrostatics of nanosystems: "
            "application to microtubules and the ribosome. Proc. Natl. Acad. Sci. USA 98:10037–10041.",
    "pdb2pqr": "Jurrus E. et al. (2018) Improvements to the APBS biomolecular solvation software suite. Protein Sci. "
               "27:112–128.",
    "propka": "Olsson M.H.M., Søndergaard C.R., Rostkowski M., Jensen J.H. (2011) PROPKA3: consistent treatment of "
              "internal and surface residues in empirical pKa predictions. J. Chem. Theory Comput. 7:525–537.",
    "sitkoff": "Sitkoff D., Sharp K.A., Honig B. (1994) Accurate calculation of hydration free energies using "
               "macroscopic solvent models. J. Phys. Chem. 98:1978–1988.",
})
LEGEND.update({
    "interactions": ("Interactions", "hydrogen bonds with D…A ≤ 3.5 Å and D…A–AA ≥ 90°, with the hydrogen H…A ≤ 2.5 Å "
                                    "and D–H…A ≥ 120° (Baker & Hubbard 1984; McDonald & Thornton 1994), hydrogens from "
                                    "the file or placed where the geometry is fixed; salt bridges with a charged O of "
                                    "Asp/Glu within 4.0 Å of an N of Lys/Arg/His (Barlow & Thornton 1983); π-stacking "
                                    "with centroids ≤ 5.5 Å and cation-π within 6.0 Å of the centroid (McGaughey et "
                                    "al. 1998; Gallivan & Dougherty 1999; PLIP parameters, Salentin et al. 2015). "
                                    "Amino acids only: waters, ligands and ions excluded."),
    "conservation": ("Conservation", "0–1 score per residue = (1 − normalized Shannon entropy) × (1 − gap fraction) "
                                      "of the column of the multiple alignment, with the Henikoff sequence weights "
                                      "(Henikoff & Henikoff 1994; Capra & Singh 2007); columns with too many gaps have "
                                      "no score. 1 = conserved."),
    "pockets": ("Pockets (fpocket)", "alpha spheres (empty, tangent to 4 atoms) with radius 3.4–6.2 Å grouped into "
                                    "pockets of at least 15 spheres (Le Guilloux et al. 2009); druggability 0–1 from "
                                    "logistic regression on the pocket descriptors (Schmidtke & Barril 2010): from 0.5 "
                                    "probably able to bind a drug-like small molecule. A statistical indicator, not an "
                                    "affinity prediction."),
    "electrostatics": ("Electrostatic potential", "PDB2PQR charges and radii (Jurrus et al. 2018) with PROPKA 3 "
                                                    "protonation (Olsson et al. 2011), linearized Poisson-Boltzmann "
                                                    "equation solved by APBS (Baker et al. 2001); potential per "
                                                    "residue = mean over the exposed atoms of the map interpolated on "
                                                    "the accessible surface, in kT/e (1 kT/e ≈ 25.7 mV at 298 K)."),
    "bfactor": ("B-factor", "atomic displacement factor of the experimental structure (Å², B-factor column of the "
                            "file): high values indicate parts that are mobile or poorly defined by the electron "
                            "density."),
})


# ---------------------------------------------------------------------------------------------- composizione
CSS = """
:root{--ink:#1f2933;--muted:#52606d;--line:#d9e2ec;--soft:#f5f7fa;--accent:#1d4e89;--ok:#1e7b4a;--warn:#b26a00;
--err:#b3261e;--A:#1e7b4a;--B:#2f7f9e;--C:#c77700;--D:#b3261e}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#fff;color:var(--ink);font:14px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,
"Helvetica Neue",Arial,sans-serif}
main,header.doc,footer{max-width:960px;margin:0 auto;padding:0 24px}
header.doc{padding-top:28px;border-bottom:3px solid var(--accent);padding-bottom:14px}
.brand{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--accent);font-weight:700}
h1{font-size:24px;margin:4px 0 10px;overflow-wrap:anywhere}
h2{font-size:18px;margin:28px 0 10px;padding-bottom:4px;border-bottom:1px solid var(--line);color:var(--accent)}
h3{font-size:15px;margin:18px 0 8px}
p{margin:6px 0}
dl.meta{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px 18px;margin:0}
dl.meta div{min-width:0}
dt{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
dd{margin:0;overflow-wrap:anywhere}
nav.toc{display:flex;flex-wrap:wrap;gap:2px 14px;font-size:12px;margin:12px 0 0}
nav.toc a{color:var(--accent);text-decoration:none;white-space:nowrap}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px}
.card{border:1px solid var(--line);border-radius:8px;padding:10px 12px;background:var(--soft);break-inside:avoid}
.card .k{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted)}
.card .v{font-size:22px;font-weight:700}
.card .n{font-size:12px;color:var(--muted)}
.grade{display:inline-block;min-width:34px;padding:0 8px;border-radius:6px;color:#fff;font-weight:800;text-align:center}
.grade.A{background:var(--A)}.grade.B{background:var(--B)}.grade.C{background:var(--C)}.grade.D{background:var(--D)}
.grade.big{font-size:30px;line-height:44px;min-width:52px}
table{border-collapse:collapse;width:100%;font-size:13px;margin:6px 0}
th,td{border-bottom:1px solid var(--line);padding:5px 8px;text-align:left;vertical-align:top}
th{background:var(--soft);font-size:11px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
tr.best td{background:#e8f3ec;font-weight:600}
tr.chosen td:first-child{box-shadow:inset 3px 0 0 var(--accent)}
tr.flagged td{background:#fdecea}
.tag{display:inline-block;font-size:11px;padding:0 6px;border-radius:10px;border:1px solid currentColor;
margin-left:4px;font-weight:600}
.tag.ok{color:var(--ok)}.tag.warn{color:var(--warn)}.tag.err{color:var(--err)}.tag.info{color:var(--accent)}
.note{border-left:4px solid var(--accent);background:#eef4fb;padding:8px 12px;margin:8px 0;border-radius:4px;
break-inside:avoid}
.note.warn{border-color:var(--warn);background:#fff6e6}.note.err{border-color:var(--err);background:#fdecea}
.note.ok{border-color:var(--ok);background:#e8f3ec}
details{margin:6px 0 12px}
details>summary{cursor:pointer;color:var(--accent);font-size:13px;font-weight:600;margin:4px 0}
table.dense{font-size:12px}table.dense td,table.dense th{padding:3px 6px}
pre{font:12px/1.35 ui-monospace,"SFMono-Regular",Menlo,Consolas,"Liberation Mono",monospace;margin:4px 0 10px;
white-space:pre;overflow-x:auto}
pre.aln b.id{font-weight:400;background:#d7e8f7}
.muted{color:var(--muted)}.small{font-size:12px}
.figs{display:flex;flex-wrap:wrap;gap:12px}
figure{margin:8px 0;break-inside:avoid}
figcaption{font-size:12px;color:var(--muted)}
svg{max-width:100%;height:auto}
img.shot{max-width:100%;height:auto;border:1px solid var(--line);border-radius:6px}
.swatch{display:inline-block;width:10px;height:10px;border-radius:2px;margin:0 4px 0 10px;vertical-align:middle}
ol.refs li{margin:3px 0}
dl.legend dt{font-size:13px;text-transform:none;letter-spacing:0;color:var(--ink);font-weight:700;margin-top:8px}
footer{margin-top:32px;padding-top:10px;padding-bottom:28px;border-top:1px solid var(--line);font-size:12px;
color:var(--muted)}
@media screen and (max-width:760px){main,header.doc,footer{padding:0 16px}table{display:block;overflow-x:auto}}
@page{size:A4;margin:14mm 12mm}
@media print{
body{font-size:10.5pt}
main,header.doc,footer{max-width:none;padding:0}
nav.toc{display:none}
h2{break-after:avoid;page-break-after:avoid}
h3{break-after:avoid;page-break-after:avoid}
section.page{break-before:page;page-break-before:always}
figure,.blk,.card,.note,svg,img.shot,tr{break-inside:avoid;page-break-inside:avoid}
thead{display:table-header-group}
pre{white-space:pre-wrap;overflow:visible;font-size:8.5pt}
pre.aln{white-space:pre;font-size:7.5pt}
a{color:inherit;text-decoration:none}
details>summary{color:var(--ink);list-style:none}
}
@media print{details::details-content{content-visibility:visible}}
"""


class ReportStructureError(RuntimeError):
    """Errore di programmazione nella struttura del report: sezione aperta dentro un'altra, chiusa due volte, id
    ripetuto o documento finito con una sezione aperta."""


class _Doc:
    """Accumula il testo del documento e ricorda quali voci della legenda e quali fonti servono.

    L'equilibrio delle sezioni è una proprietà della classe, non di ogni funzione: `section` con una sezione ancora
    aperta, `end` senza una sezione aperta, un id ripetuto e `html` con una sezione aperta sollevano
    `ReportStructureError`. Si è scelto l'errore e non la chiusura automatica con un avviso: le sezioni dipendono solo
    dal codice (mai dai dati), quindi uno squilibrio è un errore di programmazione che il test parametrizzato su tutti i
    tipi di report (test_report.py) ferma subito; chiuderle in silenzio nasconderebbe proprio la svista (un `end`
    perso in un'unione di rami) che ha prodotto HTML con le sezioni annidate."""

    def __init__(self) -> None:
        self.parts: list[str] = []
        self.legend: set[str] = set()
        self.refs: set[str] = set()
        self.toc: list[tuple[str, str]] = []
        self.current: Optional[str] = None

    def add(self, *chunks: str) -> None:
        self.parts.extend(chunks)

    def section(self, sid: str, title: str, page_break: bool = False) -> None:
        if self.current is not None:
            raise ReportStructureError(f"section \"{sid}\" opened while \"{self.current}\" is still open")
        if any(sid == s for s, _t in self.toc):
            raise ReportStructureError(f"section \"{sid}\" repeated: the ids of the report must be unique")
        self.toc.append((sid, title))
        self.current = sid
        self.add(f'<section id="{sid}"' + (' class="page"' if page_break else "") + f"><h2>{_e(title)}</h2>")

    def end(self) -> None:
        if self.current is None:
            raise ReportStructureError("end() without an open section")
        self.current = None
        self.add("</section>")

    def html(self) -> str:
        """Testo del corpo; solo a sezioni tutte chiuse."""
        if self.current is not None:
            raise ReportStructureError(f"report finished with section \"{self.current}\" still open")
        return "".join(self.parts)

    def explain(self, *keys: str) -> None:
        """Voci della legenda (chiavi di LEGEND)."""
        self.legend.update(keys)

    def cite(self, *keys: str) -> None:
        """Fonti bibliografiche (chiavi di REFERENCES)."""
        self.refs.update(keys)


def _note(text: str, tone: str = "") -> str:
    return f'<div class="note {tone}">{text}</div>'


def _card(label: str, value: str, note: str = "") -> str:
    return (f'<div class="card"><div class="k">{_e(label)}</div><div class="v">{value}</div>'
            + (f'<div class="n">{note}</div>' if note else "") + "</div>")


def _grade(letter: Any, big: bool = False) -> str:
    cls = letter if letter in ("A", "B", "C", "D") else "D"
    return f'<span class="grade {cls}{" big" if big else ""}">{_e(letter or "—")}</span>'


def _table(head: list[tuple[str, bool]], rows: list[str], dense: bool = False) -> str:
    cols = "".join(('<th class="num">' if num else "<th>") + f"{_e(label)}</th>" for label, num in head)
    cls = ' class="dense"' if dense else ""
    return (f"<table{cls}><thead><tr>{cols}</tr></thead>"
            f"<tbody>{''.join(rows)}</tbody></table>")


def _details(summary: str, *chunks: str) -> str:
    """Blocco richiudibile (chiuso sullo schermo, aperto in stampa dove il browser lo consente): tabelle lunghe."""
    return f"<details><summary>{_e(summary)}</summary>{''.join(chunks)}</details>"


def _td(value: str, num: bool = False) -> str:
    return f'<td class="num">{value}</td>' if num else f"<td>{value}</td>"


BAND_TONE = {"good": "ok", "intermediate": "warn", "poor": "err"}
REFINEMENT_LABEL = {
    "very_fast": "very fast (a.very_fast())",
    "fast": "fast (AutoModel defaults: autosched.normal, refine.very_fast)",
    "normal": "standard (autosched.normal, longer dynamics refine.fast)",
    "thorough": "thorough (autosched.slow, 300 iterations, refine.slow, 2 repetitions)",
}
LOOP_LEVEL_LABEL = {"very_fast": "refine.very_fast", "fast": "refine.fast", "slow": "refine.slow"}


def _raw(method: dict) -> str:
    if method.get("key") == "grade":
        return _num(method.get("raw"), 1, "/100")
    if method.get("key") == "procheck":
        return _num(method.get("raw"), 1, "%")
    return _num(method.get("raw"), 2)


# ---------------------------------------------------------------------------------------------- sezioni
def _header(data: dict, toc: list[tuple[str, str]]) -> str:
    """Intestazione: titolo del job, progetto, date, strumenti e indice delle sezioni (fuori dalla stampa)."""
    kind = data.get("kind")
    heading = {"quality": "Quality analysis report", "refine": "Refined model report",
               "mutate": "Mutagenesis report", "alascan": "Alanine scan report"}.get(
        str(kind), "Model report")
    meta = [("Job", f"{_e(data.get('job_id'))} · {_e(_lookup(KIND_LABEL, kind))}"),
            ("Project", _e(data.get("project")) or "—")]
    if data.get("model"):
        meta.append(("Model", _e(data.get("model"))))
    meta += [("Run on", _date(data.get("finished_at") or data.get("created_at"))),
             ("Report generated on", _date(data.get("generated_at")))]
    tools = " · ".join(f"{_e(name)} {_e(value)}".strip() for name, value in data.get("tools") or [])
    meta.append(("Tools", tools or "—"))
    nav = '<nav class="toc">' + "".join(f'<a href="#{sid}">{_e(title)}</a>' for sid, title in toc) + "</nav>"
    return ('<header class="doc">' + f'<div class="brand">MakPhi · {heading}</div>'
            + f"<h1>{_e(data.get('title') or data.get('model') or 'Report')}</h1>" + '<dl class="meta">'
            + "".join(f"<div><dt>{_e(k)}</dt><dd>{v}</dd></div>" for k, v in meta) + "</dl>" + nav + "</header>")


def _summary(doc: _Doc, data: dict) -> None:
    quality, cons = data.get("quality"), data.get("consensus")
    chosen = next((m for m in data.get("models") or [] if m.get("chosen")), None) or {}
    methods = {m.get("key"): m for m in (cons or {}).get("methods") or []}
    cards = []
    if quality:
        g = quality.get("grade") or {}
        cards.append(_card("MakPhi grade", _grade(g.get("grade"), big=True), f"score {_num(g.get('score'), 1)}/100"))
        rs = (quality.get("ramachandran") or {}).get("summary") or {}
        cards.append(_card("Ramachandran", _num(rs.get("favored_pct"), 1, "%"),
                           f"favored · {_num(rs.get('outlier_pct'), 1, '%')} outliers"))
        cards.append(_card("Clashscore", _num((quality.get("clashes") or {}).get("clashscore"), 2),
                           "severe contacts per 1000 atoms"))
        doc.explain("grade", "rama", "clash")
    if cons and _isnum(cons.get("score")):
        band = cons.get("band")
        cards.append(_card("Consensus", _num(cons.get("score"), 1, "/100"),
                           f'band <span class="tag {_lookup(BAND_TONE, band, "")}">{_e(band)}</span> · '
                           f'{_e(cons.get("methods_used"))} methods'))
    dope = (quality or {}).get("dope") or {}
    dope_value = dope.get("score") if _isnum(dope.get("score")) else chosen.get("dope")
    zdope = dope.get("zscore") if _isnum(dope.get("zscore")) else chosen.get("zdope")
    if _isnum(dope_value) or _isnum(zdope):
        cards.append(_card("DOPE", _num(dope_value, 0), f"zDOPE {_num(zdope, 2)}"))
        doc.explain("dope", "zdope")
        doc.cite("dope")
    ga341 = chosen.get("ga341") if _isnum(chosen.get("ga341")) else (methods.get("ga341") or {}).get("raw")
    if _isnum(ga341):
        cards.append(_card("GA341", _num(ga341, 2), "reliable fold above 0.7"))
        doc.explain("ga341")
        doc.cite("ga341", "ga341_b")
    qmean = methods.get("qmean")
    if qmean:
        cards.append(_card("QMEAN4 Z-score", _num(qmean.get("raw"), 2), "−4 or less: low quality"))
    refine = data.get("refine") if isinstance(data.get("refine"), dict) else None
    if refine:  # rifinitura: energia e spostamento della catena principale
        energy = refine.get("energy") if isinstance(refine.get("energy"), dict) else {}
        rmsd = refine.get("rmsd") if isinstance(refine.get("rmsd"), dict) else {}
        cards.append(_card("Energy (kJ/mol)", _num(energy.get("after"), 0),
                           f"before {_num(energy.get('before'), 0)} · Δ {_signed(energy.get('delta'), 0)}"))
        cards.append(_card("Backbone RMSD", _num(rmsd.get("rmsd"), 2, " Å"),
                           f"{_e(rmsd.get('atoms'))} atoms N, CA, C, O"))
        doc.explain("refine_energy", "refine_rmsd")
    cards += _mutation_cards(doc, data)  # mutagenesi e scansione di alanina (F9.2)
    if not cards:
        return
    doc.section("summary", "Summary")
    doc.add('<div class="cards">', *cards, "</div>")
    if not quality and data.get("kind") != "alascan":
        doc.add(_note("Quality analysis not computed for this model: the report contains only the results "
                      + ("of the refinement." if data.get("kind") == "refine" else "of MODELLER."), "warn"))
    doc.end()


def _target(doc: _Doc, data: dict) -> None:
    target = data.get("target") or {}
    structure = data.get("structure")
    doc.section("target", {"quality": "Analyzed structure", "refine": "Refined structure",
                              "mutate": "Mutated model", "alascan": "Scanned structure"}.get(
        str(data.get("kind")), "Target"))
    chains = [c for c in str(target.get("sequence") or "").split("/") if c]
    rows = [("Name", _e(target.get("name"))),
            ("Length", f"{sum(len(c) for c in chains)} residues" + (f" in {len(chains)} chains" if len(chains) > 1
                                                                       else ""))]
    if structure:
        rows.append(("File", _e(structure.get("file"))))
        if structure.get("title"):
            rows.append(("Title", _e(structure.get("title"))))
        if structure.get("method"):
            rows.append(("Method", _e(structure.get("method"))))
        if _isnum(structure.get("resolution")):
            rows.append(("Resolution", _num(structure.get("resolution"), 2, " Å")))
    if data.get("source"):
        rows.append(("Source", _e(data.get("source"))))
    doc.add("<table><tbody>", *(f"<tr><th>{_e(k)}</th><td>{v}</td></tr>" for k, v in rows), "</tbody></table>")
    labels = target.get("chains") or []
    for i, seq in enumerate(chains):
        if len(chains) > 1:
            doc.add(f"<h3>Chain {_e(labels[i] if i < len(labels) else i + 1)}</h3>")
        doc.add(f'<div class="blk">{sequence_block(seq)}</div>')
    doc.end()


def _trim_text(t: dict) -> str:
    trim = t.get("trim")
    if t.get("trim_off"):
        return "used without trimming the low-pLDDT residues"
    if not trim:
        return "without information on the trimming of the low-pLDDT residues"
    text = f"with pLDDT threshold {_num(trim.get('threshold'), 0)}: {_e(trim.get('removed'))} residues removed"
    if trim.get("removed_fragments"):
        text += (f" (including {_e(trim.get('removed_fragments'))} in isolated fragments of fewer than "
                 f"{_e(trim.get('min_fragment') or plddt.MIN_FRAGMENT)} residues)")
    if _isnum(trim.get("kept")) and _isnum(trim.get("total")):
        text += f", {_e(trim.get('kept'))} of {_e(trim.get('total'))} left"
    if _isnum(trim.get("mean_before")) and _isnum(trim.get("mean_after")):
        text += f"; mean pLDDT {_num(trim.get('mean_before'), 1)} → {_num(trim.get('mean_after'), 1)}"
    where = []
    ranges = trim.get("removed_ranges") or []
    for item in ranges[:12]:
        try:
            a, b, c = item
        except (TypeError, ValueError):
            continue
        where.append(f"{a}–{b}:{c}" if a != b else f"{a}:{c}")
    if where:
        text += f" (removed {_e(', '.join(where))}{' …' if len(ranges) > 12 else ''})"
    return text


def _templates(doc: _Doc, data: dict) -> None:
    templates = data.get("templates") or []
    search = data.get("search")
    if not templates and not search:
        return
    doc.section("template", "Template")
    rows = []
    for t in templates:
        chains = ", ".join(str(c) for c in t.get("chains") or []) or "—"
        span = f"{_e(t.get('first'))}–{_e(t.get('last'))}" if t.get("first") or t.get("last") else "—"
        desc = [str(x) for x in (t.get("title"), t.get("method")) if x]
        if _isnum(t.get("resolution")):
            desc.append(f"{_num(t.get('resolution'), 2)} Å")
        source = _e(t.get("source") or "—")
        if t.get("predicted"):
            source += ' <span class="tag warn">predicted model</span>'
        if desc:
            source += f'<div class="small muted">{_e(" · ".join(desc))}</div>'
        name = f"<b>{_e(t.get('code') or t.get('id'))}</b>"
        if t.get("id") and t.get("id") != t.get("code"):
            name += f'<div class="small muted">{_e(t.get("id"))}</div>'
        rows.append("<tr>" + _td(name) + _td(_e(chains)) + _td(span) + _td(source)
                    + _td(_num(t.get("identity"), 1, "%"), True) + _td(_num(t.get("coverage"), 1, "%"), True) + "</tr>")
    if rows:
        doc.add(_table([("Template", False), ("Chains", False), ("Range", False), ("Source", False),
                        ("Identity", True), ("Coverage", True)], rows))
        doc.explain("identity")
        doc.cite("rost")
    for t in templates:
        if not t.get("predicted"):
            continue
        mean = f" Mean pLDDT of the model {_num(t.get('plddt_mean'), 1)}." if _isnum(t.get("plddt_mean")) else ""
        name = str(t.get("id") or t.get("code") or "")
        doc.add(_note(f"<b>{_e(t.get('code') or t.get('id'))}: {_e(plddt.predicted_text(t.get('predictor'), name))}, "
                      f"not an experimental structure.</b>{mean} Template {_trim_text(t)}. The removed residues are "
                      "built without restraints from the template.", "warn"))
        doc.explain("plddt")
        doc.cite(*(("esmfold",) if t.get("predictor") == "esmfold" else ("alphafold", "afdb")), "lddt")
    if search:
        engine = search.get("engine") or "—"
        if _isnum(search.get("identity")):
            text = (f"Template chosen by the search ({_e(engine)}): identity {_num(search.get('identity'), 1, '%')}, "
                    f"coverage {_num(search.get('coverage'), 1, '%')}, E-value {_sci(search.get('evalue'))}.")
            if search.get("twilight"):
                text += " <b>Twilight zone</b>: identity or coverage below the thresholds of the pipeline."
            doc.add(_note(text, "warn" if search.get("twilight") else ""))
        else:
            doc.add(f'<p class="small muted">Template: {_e(engine)}.</p>')
    doc.end()


def _alignment(doc: _Doc, data: dict) -> None:
    text = data.get("alignment")
    entries = sequences.parse_pir(text) if text else []
    if not entries:
        return
    doc.section("alignment", "Alignment (PIR)", page_break=True)
    doc.add('<p class="small muted">Blocks of 60 columns with the column ruler; the numbers indicate the first and '
            'last residue of the row in the numbering of the entry; in light blue the template residues identical to '
            'the target. Conservation row: * identical, : strong group, . weak group.</p>')
    heads = []
    for e in entries:
        kind = "target" if e.kind == "sequence" else "template"
        fields = ":".join(e.fields[:4]) if e.fields else ""
        heads.append("<tr>" + _td(f"<b>{_e(e.code)}</b>") + _td(kind) + _td(_e(fields.strip(": ")) or "—")
                     + _td(str(_letters(e.sequence)), True) + "</tr>")
    doc.add(_table([("Entry", False), ("Type", False), ("Range (PIR)", False), ("Residues", True)], heads))
    doc.add(alignment_blocks(entries))
    doc.end()


def _options(doc: _Doc, data: dict) -> None:
    opts, loop, pipe = data.get("options"), data.get("loop"), data.get("pipeline")
    if not opts and not loop:
        return
    doc.section("parameters", "MODELLER parameters")
    rows: list[tuple[str, str]] = []
    if loop:
        rows += [("Protocol", "DOPELoopModel: the specified region is rebuilt, the rest of the model stays fixed; "
                                "best model = lowest DOPE"),
                 ("Starting structure", _e(loop.get("source"))),
                 ("Region", f"{_e(loop.get('start'))} – {_e(loop.get('end'))}"),
                 ("Loop models", _e(loop.get("models"))),
                 ("Dynamics", _e(_lookup(LOOP_LEVEL_LABEL, loop.get("level"))))]
    if opts:
        rows += [("Protocol", "AutoModel" + (" + DOPELoopModel" if opts.get("loop_refinement") else "")
                  + "; DOPE, GA341 and normalized DOPE assessment; best model = lowest DOPE"),
                 ("Models", _e(opts.get("models"))),
                 ("Refinement", _e(_lookup(REFINEMENT_LABEL, opts.get("refinement")))),
                 ("Random seed", _e(opts.get("seed"))),
                 ("Ligands (HETATM)", _ligand_option(data, opts))]
        if opts.get("loop_refinement"):
            regions = ", ".join(f"{r[0]}–{r[1]}" for r in opts.get("loop_regions") or []
                                if isinstance(r, (list, tuple)) and len(r) == 2)
            rows += [("Loop models per model", _e(opts.get("loop_models"))),
                     ("Loop dynamics", _e(_lookup(LOOP_LEVEL_LABEL, opts.get("loop_level")))),
                     ("Loop regions", _e(regions) or "alignment gaps")]
        restraints = []
        for r in opts.get("restraints") or []:
            if not isinstance(r, dict):
                continue
            if r.get("type") == "distance":
                restraints.append(f"distance {r.get('atom1')} – {r.get('atom2')}: {_num(r.get('mean'), 2)} ± "
                                  f"{_num(r.get('stdev'), 2)} Å")
            else:
                label = "α-helix" if r.get("type") == "helix" else "β-strand"
                restraints.append(f"{label} {r.get('start')} – {r.get('end')}")
        rows.append(("Additional restraints", _e("; ".join(restraints)) or "none"))
        if opts.get("plddt_trim") is not None:
            rows.append(("pLDDT trimming (predicted templates only)",
                         f"yes, threshold {_num(opts.get('plddt_min'), 0)}" if opts.get("plddt_trim") else "no"))
        if opts.get("symmetry") or isinstance(data.get("complex"), dict):  # bersaglio a più catene (F5.3)
            rows.append(("Symmetry between chains", "yes, C-alphas of the chains with the same sequence, weight "
                                                 f"{_num(opts.get('symmetry_weight'), 1)}" if opts.get("symmetry")
                         else "no"))
    if pipe:
        auto = pipe.get("template_mode") != "fixed"
        tw = pipe.get("twilight") if isinstance(pipe.get("twilight"), dict) else {}
        choice = "automatic search" if auto else "fixed template"
        if pipe.get("template_mode") == "multi":
            choice = f"several complementary templates (at most {_e(pipe.get('max_templates') or 3)})"
        elif not auto and pipe.get("fixed_combination") == "each":
            choice = ("fixed templates, one model for each template (sequences × templates); best of the sequence = "
                      "lowest zDOPE")
        rows += [("Template choice", choice),
                 ("Search engine", _e(pipe.get("engine")) if auto else "—"),
                 ("Maximum E-value", _sci(pipe.get("evalue")) if auto else "—"),
                 ("Twilight zone", f"identity < {_num(tw.get('identity'), 0, '%')} or coverage < "
                                       f"{_num(tw.get('coverage'), 0, '%')}"
                                       + (" (items filtered out)" if tw.get("filter") else " (only flagged)"))]
    doc.add("<table><tbody>", *(f"<tr><th>{_e(k)}</th><td>{v}</td></tr>" for k, v in rows), "</tbody></table>")
    doc.cite("modeller")
    doc.end()


def _models(doc: _Doc, data: dict) -> None:
    models = data.get("models") or []
    if not models:
        return
    doc.section("models", "Models")
    rows = []
    for m in models:
        cls = " ".join(c for c, on in (("best", m.get("best")), ("chosen", m.get("chosen"))) if on)
        name = f"<b>{_e(m.get('file'))}</b>"
        if m.get("best"):
            name += ' <span class="tag ok">best</span>'
        if m.get("chosen"):
            name += ' <span class="tag info">in this report</span>'
        if m.get("kind") == "loop":
            name += ' <span class="tag info">loop</span>'
        if m.get("failure"):
            name += f'<div class="small" style="color:#b3261e">{_e(m.get("failure"))}</div>'
        grade = f"{_grade(m.get('grade'))} {_num(m.get('grade_score'), 1)}" if m.get("grade") else "—"
        rows.append(f'<tr class="{cls}">' + _td(name) + _td(_num(m.get("dope"), 1), True)
                    + _td(_num(m.get("zdope"), 2), True) + _td(_num(m.get("ga341"), 2), True)
                    + _td(_num(m.get("molpdf"), 1), True) + _td(grade) + "</tr>")
    doc.add(_table([("Model", False), ("DOPE", True), ("zDOPE", True), ("GA341", True), ("molpdf", True),
                    ("Grade", False)], rows))
    doc.add('<p class="small muted">The best model has the lowest DOPE; the grade is present only for the analyzed '
            'models.</p>')
    figs = []
    if len(models) >= 2:
        color = ["ok" if m.get("best") else "info" if m.get("kind") == "loop" else "accent" for m in models]
        names = [re.sub(r"\.pdb$", "", str(m.get("file") or ""))[-16:] for m in models]
        for key, label, digits in (("dope", "DOPE per model (lower is better)", 0),
                                   ("zdope", "zDOPE per model (below −1 similar to a native structure)", 2),
                                   ("molpdf", "molpdf per model (lower is better)", 0),
                                   ("ga341", "GA341 per model (above 0.7 reliable fold)", 2),
                                   ("grade_score", "MakPhi grade score per model", 1)):
            values = [m.get(key) for m in models]
            if sum(1 for v in values if _isnum(v)) >= 2:
                figs.append(bars_svg(list(zip(names, values, color)), title=label, digits=digits, height=150, dots=True,
                                     y_range=(0.0, 1.0) if key == "ga341" else (0.0, 100.0) if key == "grade_score"
                                     else None, threshold=0.7 if key == "ga341" else -1.0 if key == "zdope" else None))
    if figs:
        doc.add('<h3 id="model-scores">Model scores</h3>', *(f"<figure>{f}</figure>" for f in figs if f),
                f'<p class="small muted"><span class="swatch" style="background:{BAR_COLOR["ok"]}"></span>best<span '
                f'class="swatch" style="background:{BAR_COLOR["info"]}"></span>loop<span class="swatch" '
                f'style="background:{BAR_COLOR["accent"]}"></span>other models</p>')
    doc.explain("dope", "zdope", "molpdf", "grade")
    doc.cite("modeller", "dope")
    if any(_isnum(m.get("ga341")) for m in models):
        doc.explain("ga341")
        doc.cite("ga341", "ga341_b")
    doc.end()


def _grade_block(doc: _Doc, quality: dict) -> None:
    g = quality.get("grade") or {}
    pen = g.get("penalties") or {}
    doc.add('<h3 id="grade">Grade</h3>', '<div class="cards">',
            _card("MakPhi grade", _grade(g.get("grade"), big=True), f"score {_num(g.get('score'), 1)}/100"),
            _card("Ramachandran penalty", _num(pen.get("ramachandran"), 1), "8 per percentage point of outliers above "
                                                                             "0.5%"),
            _card("Clash penalty", _num(pen.get("clashes"), 1), "clashscore / 1.5"),
            _card("zDOPE penalty", _num(pen.get("dope"), 1), "10 per unit above −1"), "</div>")
    doc.explain("grade")


def _consensus_block(doc: _Doc, cons: Optional[dict], residues: Optional[list] = None) -> None:
    if not cons:
        return
    doc.add('<h3 id="consensus">Consensus between the methods</h3>')
    band = cons.get("band")
    doc.add(f"<p>Consensus score <b>{_num(cons.get('score'), 1)}/100</b>, band <span class=\"tag "
            f"{_lookup(BAND_TONE, band, '')}\">{_e(band or '—')}</span>, {_e(cons.get('methods_used'))} methods out of "
            f"{_e(cons.get('methods_total'))}.</p>")
    rows = []
    for m in cons.get("methods") or []:
        label = f"<b>{_e(m.get('label'))}</b>" + f'<div class="small muted">{_e(m.get("measures"))}</div>'
        rows.append("<tr>" + _td(label) + _td(_raw(m), True) + _td(_num(m.get("normalized"), 1), True)
                    + _td(_num(m.get("weight"), 2), True)
                    + _td(f'<span class="tag {_lookup(BAND_TONE, m.get("band"), "")}">{_e(m.get("band"))}</span>') + "</tr>")
    if rows:
        doc.add(_table([("Method", False), ("Value", True), ("Normalized (0–100)", True), ("Weight", True),
                        ("Band", False)], rows))
    missing = cons.get("missing") or []
    if missing:
        doc.add('<p class="small muted">Not available: '
                + "; ".join(f"{_e(m.get('label'))} ({_e(m.get('reason'))})" for m in missing) + ".</p>")
    disc = cons.get("discordances") or []
    if disc:
        doc.add("<h3>Disagreements</h3>", *(_note(_e(d.get("text")), "warn") for d in disc))
    elif (cons.get("methods_used") or 0) > 1:
        doc.add(_note("The available methods agree: none is in the good band while another is in the poor band.",
                      "ok"))
    regions = cons.get("regions") or []
    doc.add("<h3>Problem regions</h3>")
    if regions:
        doc.add("<ul>", *(f"<li>{_e(r.get('text'))}: {_e(r.get('flagged'))} residues flagged out of "
                          f"{_e(r.get('length'))}</li>" for r in regions), "</ul>")
    else:
        doc.add('<p class="small muted">No segment of at least 3 residues flagged by at least 2 methods.</p>')
    dis = cons.get("disorder") if isinstance(cons.get("disorder"), dict) else {}
    if dis.get("regions"):  # segnale informativo (F5.5): spiega le regioni problematiche, non penalizza
        doc.add(_note(_e(dis.get("text")), "warn"))
        doc.explain("disorder")
        doc.cite("foldindex", "uversky", "kyte", "ward")
    pred = cons.get("predictor") if isinstance(cons.get("predictor"), dict) else {}
    if pred:  # accordo con una predizione esterna (F9.3), solo se il confronto è stato eseguito
        doc.add(_note(_e(pred.get("text")), _lookup(PREDICTION_TONE, pred.get("status"), "")))
        doc.explain("prediction")
        doc.cite("lddt", "afdb")
    signals = ((cons.get("per_residue") or {}).get("signals")) or []
    if signals:
        doc.add(_table([("Signal per residue", False), ("Rule", False), ("Flagged residues", True)],
                       ["<tr>" + _td(f"<b>{_e(s.get('label'))}</b>") + _td(_e(s.get("rule")))
                        + _td(_e(s.get("flagged")), True) + "</tr>" for s in signals]))
    tracks = tracks_svg([r for r in residues if isinstance(r, dict)] if isinstance(residues, list) else [], cons)
    if tracks:
        doc.add(f'<figure>{tracks}<figcaption>{_tracks_legend(cons)}</figcaption></figure>')
    for w in cons.get("warnings") or []:
        doc.add(f'<p class="small muted">{_e(w)}</p>')
    doc.explain("consensus", "regions")
    keys = {m.get("key") for m in cons.get("methods") or []}
    for key, legend, refs in (("zdope", "zdope", ("dope",)), ("ga341", "ga341", ("ga341", "ga341_b")),
                              ("qmean", "qmean", ("qmean",)), ("prosa", "prosa", ("prosa", "prosa_b")),
                              ("procheck", "procheck", ("procheck",))):
        if key in keys:
            doc.explain(legend)
            doc.cite(*refs)


def _rama_block(doc: _Doc, quality: dict) -> None:
    rama = quality.get("ramachandran") or {}
    rs = rama.get("summary") or {}
    doc.add('<h3 id="ramachandran">Ramachandran</h3>',
            f"<p>{_e(rs.get('total'))} residues with φ and ψ: {_num(rs.get('favored_pct'), 1, '%')} in favored "
            f"regions, {_num(rs.get('allowed_pct'), 1, '%')} allowed, {_num(rs.get('outlier_pct'), 1, '%')} outliers"
            + (f"; {_e(rs.get('cis_non_proline'))} non-proline cis peptide bonds" if rs.get("cis_non_proline")
               else "") + ".</p>")
    points = [p for p in rama.get("points") or [] if isinstance(p, dict)]
    panels = [p for p, _label in RAMA_PANELS if p == "general" or any(_rama_panel(x) == p for x in points)]
    doc.add('<div class="figs">', *(f"<figure>{rama_svg(rama, p)}</figure>" for p in panels), "</div>")
    doc.add(f'<p class="small muted"><span class="swatch" style="background:{REGION_FILL["favored"]}"></span>favored '
            f'region<span class="swatch" style="background:{REGION_FILL["allowed"]}"></span>allowed region<span '
            f'class="swatch" style="background:{DISALLOWED_FILL};box-shadow:inset 0 0 0 1px '
            '#9aa5b1"></span>disallowed<span class="swatch" '
            f'style="background:{POINT_FILL["favored"]};border-radius:50%"></span>residue<b '
            f'style="color:{OUTLIER_LABEL};margin-left:10px">ABC A1</b> outlier (labeled in red)</p>')
    outliers = [p for p in points if p.get("region") == "outlier"]
    if outliers:
        doc.add("<p>Outliers: " + ", ".join(f"{_e(_residue_label(p))} ({_num(p.get('phi'), 0)}°, "
                                            f"{_num(p.get('psi'), 0)}°)" for p in outliers) + ".</p>")
    else:
        doc.add(_note("No residue in a disallowed region.", "ok"))
    doc.explain("rama")
    doc.cite("ramachandran", "lovell")


def _profiles_block(doc: _Doc, quality: dict, cons: Optional[dict]) -> None:
    residues = [r for r in quality.get("residues") or [] if isinstance(r, dict)]
    per = (cons or {}).get("per_residue") or {}
    values = per.get("values") or {}
    aligned = len(per.get("counts") or []) == len(residues)
    figs = []
    dope_res, dope_values = residues, [r.get("dope") for r in residues]
    if not any(_isnum(v) for v in dope_values):  # profilo non allineabile ai residui: per indice, come nell'interfaccia
        profile = [p for p in ((quality.get("dope") or {}).get("profile")) or [] if isinstance(p, dict)]
        dope_res = [{"chain": "", "resnum": str(p.get("index")), "resname": p.get("resname")} for p in profile]
        dope_values = [p.get("energy") for p in profile]
    if sum(1 for v in dope_values if _isnum(v)) >= 2:
        threshold = per.get("dope_threshold") if aligned and dope_res is residues else \
            consensus_mod.dope_threshold(dope_values)
        figs.append(profile_svg(dope_res, dope_values, title="DOPE energy per residue (MODELLER moving average)",
                                threshold=threshold, threshold_label="mean + 1 SD", digits=3))
        doc.explain("dope_profile")
        doc.cite("dope")
    if aligned and values.get("qmean"):
        figs.append(profile_svg(residues, values["qmean"], title="Local QMEAN per residue", threshold=0.6,
                                threshold_label="0,6", flag_above=False, y_range=(0.0, 1.0)))
        doc.explain("qmean")
        doc.cite("qmean")
    prosa_profile = [p for p in ((quality.get("prosa") or {}).get("profile")) or [] if isinstance(p, dict)]
    if aligned and values.get("prosa"):
        figs.append(profile_svg(residues, values["prosa"], title="ProSA energy (10-residue window)",
                                threshold=0.0, threshold_label="0"))
        doc.explain("prosa")
        doc.cite("prosa", "prosa_b")
    elif sum(1 for p in prosa_profile if _isnum(p.get("energy_w10"))) >= 2:
        # profilo di ProSA non attribuibile ai residui del rapporto: per indice sequenziale, come nell'interfaccia
        same = len(prosa_profile) == len(residues)
        rows = residues if same else [{"chain": "", "resnum": str(p.get("index")), "resname": ""} for p in prosa_profile]
        figs.append(profile_svg(rows, [p.get("energy_w10") for p in prosa_profile],
                                title="ProSA energy (10-residue window)", threshold=0.0, threshold_label="0"))
        doc.explain("prosa")
        doc.cite("prosa", "prosa_b")
    if any(_isnum(r.get("rsa")) for r in residues):
        figs.append(profile_svg(residues, [100 * float(r["rsa"]) if _isnum(r.get("rsa")) else None for r in residues],
                                title="Relative accessible surface (RSA, %)", threshold=20.0,
                                threshold_label="20% (below: buried)", flag_above=False, mark=False,
                                y_range=(0.0, max(100.0, max(100 * float(r["rsa"]) for r in residues
                                                             if _isnum(r.get("rsa"))))), digits=0))
        doc.explain("sasa")
        doc.cite("sasa", "tien")
    kind = (quality.get("structure") or {}).get("bfactor_kind")
    if kind != "plddt" and sum(1 for r in residues if _isnum(r.get("bfactor"))) >= 2 and \
            len({r.get("bfactor") for r in residues if _isnum(r.get("bfactor"))}) > 1:
        figs.append(profile_svg(residues, [r.get("bfactor") for r in residues], title="B-factor per residue (Å²)",
                                digits=1))
        doc.explain("bfactor")
    if kind == "plddt":
        esm = (quality.get("structure") or {}).get("predictor") == "esmfold"
        figs.append(profile_svg(residues, [r.get("bfactor") for r in residues],
                                title=f"pLDDT confidence ({'ESMFold' if esm else 'AlphaFold'})",
                                y_range=(0.0, 100.0), digits=0, guides=((90.0, "90"), (70.0, "70"), (50.0, "50"))))
        doc.explain("plddt")
        doc.cite(*(("esmfold",) if esm else ("alphafold", "afdb")), "lddt")
    dis = (cons or {}).get("disorder") if isinstance((cons or {}).get("disorder"), dict) else {}
    scores = dis.get("scores") or []
    disorder_fig = ""
    if len(scores) == len(residues) and sum(1 for v in scores if _isnum(v)) >= 2:  # accanto ai profili (F5.5)
        disorder_fig = disorder_svg(residues, scores, dis.get("flags") or [])
        figs.append(disorder_fig)
        doc.explain("disorder")
        doc.cite("foldindex", "uversky", "kyte", "ward")
    figs = [f for f in figs if f]
    doc.add('<h3 id="profiles">Profiles per residue</h3>')
    if figs:
        doc.add(*(f"<figure>{f}</figure>" for f in figs))
        doc.add('<p class="small muted">Dashed red line: threshold; red dots: residues beyond the threshold. The line '
                'breaks between chains and where the numbering skips.'
                + (" Predicted disorder: pink background = long disordered region predicted from the sequence "
                   "(expected to be unreliable in the model)." if disorder_fig else "") + "</p>")
    else:
        doc.add('<p class="small muted">No profile per residue available (DOPE not computed).</p>')


def _secondary_block(doc: _Doc, quality: dict) -> None:
    ss = quality.get("secondary_structure") or {}
    sasa = quality.get("sasa") or {}
    residues = [r for r in quality.get("residues") or [] if isinstance(r, dict)]
    doc.add('<h3 id="secondary-structure">Secondary structure</h3>',
            f"<p>{_e(ss.get('method'))}: helix {_num(ss.get('helix_pct'), 1, '%')}, β-strand "
            f"{_num(ss.get('strand_pct'), 1, '%')}, coil {_num(ss.get('coil_pct'), 1, '%')}.</p>")
    doc.add(_stack_figure([(SS_LABEL["H"], ss.get("helix_pct"), SS_FILL["H"]),
                           (SS_LABEL["E"], ss.get("strand_pct"), SS_FILL["E"]),
                           (SS_LABEL["C"], ss.get("coil_pct"), "#7b8794")],
                          title="Composition of the secondary structure (% of the residues)"))
    detail = ss.get("detail") if isinstance(ss.get("detail"), dict) else {}
    if detail:
        doc.add('<p class="small muted">DSSP states: '
                + ", ".join(f"{_e(DSSP_STATE.get(k, k))} {_e(v)}" for k, v in sorted(detail.items(), key=lambda kv: str(kv[0]))
                            if _isnum(v)) + ".</p>")
    strip = ss_strip_svg(residues)
    if strip:
        doc.add(f"<figure>{strip}<figcaption>"
                + "".join(f'<span class="swatch" style="background:{SS_FILL[k]}"></span>{_e(v)}'
                          for k, v in SS_LABEL.items()) + "</figcaption></figure>")
    if _isnum(sasa.get("mean_rsa")):
        doc.add(f'<p class="small">Surface ({_e(sasa.get("method"))}): mean RSA '
                f'{_num(sasa["mean_rsa"] * 100, 0, "%")}, {_num(sasa.get("buried_pct"), 1, "%")} of the residues '
                'buried.</p>')
        doc.explain("sasa")
        doc.cite("sasa", "tien")
    doc.explain("ss")
    doc.cite("dssp")


def _clash_block(doc: _Doc, quality: dict, limit: int = 20) -> None:
    clash = quality.get("clashes") or {}
    listed = [c for c in clash.get("clashes") or [] if isinstance(c, dict)]
    doc.add('<h3 id="clash">Steric contacts</h3>',
            f"<p>Clashscore {_num(clash.get('clashscore'), 2)}: {_e(clash.get('count'))} severe contacts over "
            f"{_e(clash.get('atoms'))} heavy atoms.</p>")
    if listed:
        rows = ["<tr>" + _td(_e(c.get("atom1"))) + _td(_e(c.get("atom2"))) + _td(_num(c.get("distance"), 2), True)
                + _td(_num(c.get("overlap"), 2), True) + "</tr>" for c in listed]
        head = [("Atom 1", False), ("Atom 2", False), ("Distance (Å)", True), ("Overlap (Å)", True)]
        doc.add(_table(head, rows[:limit]))
        if len(rows) > limit:
            doc.add(_details(f"{len(rows) - limit} more contacts", _table(head, rows[limit:], dense=True)))
        total = clash.get("count") if _isnum(clash.get("count")) else len(listed)
        if total > len(listed):
            doc.add(f'<p class="small muted">The report lists the {len(listed)} contacts with the largest overlap out '
                    f'of {_e(total)}.</p>')
    else:
        doc.add(_note("No severe steric contact (overlap above 0.4 Å).", "ok"))
    doc.explain("clash")
    doc.cite("probe")


PROCHECK_FIELDS = (("residues", "Analyzed residues", 0, ""), ("bad_contacts", "Bad contacts", 0, ""),
                   ("max_deviation", "Maximum deviation", 1, ""), ("bond_len_angle", "Bond lengths and angles", 1, ""),
                   ("mc_bond_lengths_ok", "Main-chain bond lengths within limits", 1, "%"),
                   ("mc_bond_angles_ok", "Main-chain bond angles within limits", 1, "%"),
                   ("planar_groups_ok", "Planar groups within limits", 1, "%"))


def _external_block(doc: _Doc, quality: dict) -> None:
    pc, pr = quality.get("procheck"), quality.get("prosa")
    if not isinstance(pc, dict) and not isinstance(pr, dict):
        return
    doc.add('<h3 id="external-validation">PROCHECK and ProSA II</h3>')
    if isinstance(pc, dict):
        rama = pc.get("ramachandran") or {}
        g = pc.get("g_factors") or {}
        doc.add(f"<p><b>PROCHECK</b>: core regions {_num(rama.get('core'), 1, '%')}, allowed "
                f"{_num(rama.get('allowed'), 1, '%')}, generously allowed {_num(rama.get('generous'), 1, '%')}, "
                f"disallowed {_num(rama.get('disallowed'), 1, '%')}; overall G-factor {_num(g.get('overall'), 2)} "
                f"(dihedrals {_num(g.get('dihedrals'), 2)}, covalent {_num(g.get('covalent'), 2)}).</p>")
        doc.add(_stack_figure([("core", rama.get("core"), "#1e7b4a"), ("allowed", rama.get("allowed"), "#2f7f9e"),
                               ("generous", rama.get("generous"), "#c77700"),
                               ("disallowed", rama.get("disallowed"), "#b3261e")],
                              title="Ramachandran according to PROCHECK (% of the non-Gly and non-Pro residues)"))
        rows = [(label, _num(pc.get(key), digits, unit)) for key, label, digits, unit in PROCHECK_FIELDS
                if _isnum(pc.get(key))]
        if rows:
            doc.add(_table([("PROCHECK parameter", False), ("Value", True)],
                           ["<tr>" + _td(_e(k)) + _td(v, True) + "</tr>" for k, v in rows], dense=True))
        doc.explain("procheck")
        doc.cite("procheck")
    if isinstance(pr, dict):
        doc.add(f"<p><b>ProSA II</b>: z-score {_num(pr.get('zscore'), 2)} (pairs {_num(pr.get('zscore_pair'), 2)}, "
                f"surface {_num(pr.get('zscore_surface'), 2)}).</p>")
        doc.explain("prosa")
        doc.cite("prosa", "prosa_b")


def _quality(doc: _Doc, data: dict) -> None:
    quality = data.get("quality")
    title = {"quality": "Quality of the structure", "refine": "Quality of the refined model",
             "mutate": "Quality of the mutated model"}.get(str(data.get("kind")), "Quality of the chosen model")
    doc.section("quality", title, page_break=True)
    image = data.get("image_png")
    if image:
        width, height = png_size(image)
        doc.add(f'<figure><img class="shot" alt="3D view" width="{width}" height="{height}" '
                f'src="data:image/png;base64,{base64.b64encode(image).decode("ascii")}"><figcaption>3D view when the '
                'report was generated (MakPhi viewer).</figcaption></figure>')
    if not quality:
        doc.add(_note("Quality analysis not computed for this model: start it from the Quality page to have grade, "
                      "consensus, Ramachandran and profiles in the report.", "warn"))
        doc.end()
        return
    if (quality.get("structure") or {}).get("bfactor_kind") == "plddt":
        esm = (quality.get("structure") or {}).get("predictor") == "esmfold"  # F9.3: predizione di ESMFold
        doc.add(_note(("ESMFold prediction" if esm else "AlphaFold model") + ": the B-factor column contains the "
                                                                                  "pLDDT (local confidence), not a "
                                                                                  "temperature factor."))
        doc.explain("plddt")
        doc.cite("esmfold" if esm else "alphafold", "afdb", "lddt")
    _grade_block(doc, quality)
    _consensus_block(doc, data.get("consensus"), quality.get("residues"))
    _rama_block(doc, quality)
    _profiles_block(doc, quality, data.get("consensus"))
    _secondary_block(doc, quality)
    _clash_block(doc, quality)
    _external_block(doc, quality)
    doc.end()


LIGAND_TONE = {"good": "ok", "to be checked": "warn", "problematic": "err"}


def _ligand_data(data: dict) -> Optional[dict]:
    """Verifica dei ligandi: quella del rapporto di qualità, altrimenti quella del risultato del job (modello migliore
    senza analisi di qualità)."""
    lig = ((data.get("quality") or {}).get("ligands")) or data.get("ligands")
    return lig if isinstance(lig, dict) and lig.get("groups") else None


def _ligand_option(data: dict, opts: dict) -> str:
    """Riga "Ligandi (HETATM)" dei parametri: gruppi trasferiti e da quale template, altrimenti sì/no."""
    groups = [g for g in (_ligand_data(data) or {}).get("groups") or [] if isinstance(g.get("template"), dict)]
    if groups:
        return _e(", ".join(f"{g['template'].get('group')} from {g['template'].get('code')}" for g in groups))
    if isinstance(opts.get("ligands"), list) and opts.get("ligands"):
        return _e(", ".join(f"{g.get('resname')} {g.get('chain')}{g.get('resnum')}" for g in opts["ligands"]
                            if isinstance(g, dict)))
    return "yes (additives excluded)" if opts.get("hetatm") else "no"


def _donor_text(d: dict) -> str:
    text = f"{_e(d.get('label'))} {_num(d.get('distance'), 2, ' Å')}"
    if _isnum(d.get("expected")):
        text += f' <span class="muted">(expected {_num(d.get("expected"), 2)})</span>'
    if d.get("status") not in (None, "normal"):
        text += f' <span class="tag warn">{_e(d.get("status"))}</span>'
    return text


def _ligands(doc: _Doc, data: dict) -> None:
    """Sezione "Ligandi e metalli", solo se la struttura ha gruppi eteroatomici non d'acqua."""
    lig = _ligand_data(data)
    if lig is None:
        return
    groups = [g for g in lig.get("groups") or [] if isinstance(g, dict)]
    counts = lig.get("counts") if isinstance(lig.get("counts"), dict) else {}
    doc.section("ligands", "Ligands and metals")
    doc.add(f"<p>{len(groups)} {'heteroatom group' if len(groups) == 1 else 'heteroatom groups'} (waters excluded): "
            f"{_e(counts.get('good', 0))} good, {_e(counts.get('to be checked', 0))} to be checked, "
            f"{_e(counts.get('problematic', 0))} problematic"
            + (", with the comparison of the template sites" if lig.get("template_compared") else "") + ".</p>")
    rows = []
    for g in groups:
        name = f"<b>{_e(g.get('resname'))} {_e(g.get('chain'))}{_e(g.get('resnum'))}</b>"
        if g.get("description"):
            name += f'<div class="small muted">{_e(g.get("description"))}</div>'
        if isinstance(g.get("template"), dict):
            name += (f'<div class="small muted">from {_e(g["template"].get("code"))}: '
                     f'{_e(g["template"].get("group"))}</div>')
        coord = []
        for m in g.get("metals") or []:
            if not isinstance(m, dict):
                continue
            geo = m.get("geometry") if isinstance(m.get("geometry"), dict) else None
            line = f"<b>{_e(m.get('symbol'))}</b>: {_e(m.get('coordination_number'))} donors"
            if geo:
                line += f", {_e(geo.get('name'))} (gRMSD {_num(geo.get('grmsd'), 1)}°)"
            donors = [d for d in m.get("donors") or [] if isinstance(d, dict)]
            if donors:
                line += "<br>" + "; ".join(_donor_text(d) for d in donors)
            site = m.get("template_site") if isinstance(m.get("template_site"), dict) else None
            if site:
                line += (f'<br><span class="small">Template site: {_e(site.get("conserved"))} of '
                         f'{_e(site.get("protein_donors"))} protein donors conserved'
                         + (f", {_e(site.get('waters'))} waters not transferred" if site.get("waters") else "")
                         + "</span>")
            coord.append(line)
        contacts = [c for c in g.get("contacts") or [] if isinstance(c, dict)]
        near = ", ".join(f"{_e(str(c.get('resname') or '').capitalize())} {_e(c.get('chain'))}{_e(c.get('resnum'))}"
                         for c in contacts[:6]) + (" …" if len(contacts) > 6 else "")
        status = g.get("status")
        rows.append("<tr>" + _td(name) + _td(_e(g.get("label")))
                    + _td(f'<span class="tag {_lookup(LIGAND_TONE, status, "")}">{_e(status)}</span>')
                    + _td("<br>".join(coord) or '<span class="muted">—</span>')
                    + _td(f"{len(contacts)}" + (f'<div class="small muted">{near}</div>' if near else ""))
                    + _td(_e(g.get("summary"))) + "</tr>")
    doc.add(_table([("Group", False), ("Class", False), ("Outcome", False), ("Coordination", False),
                    ("Residues within 4 Å", False), ("Reason", False)], rows))
    for note in lig.get("notes") or []:
        doc.add(f'<p class="small muted">{_e(note)}</p>')
    doc.explain("ligands")
    doc.cite("harding", "cmm", "kuppuraj")
    if any(g.get("template") for g in groups):
        doc.cite("biolip")
    doc.end()


PLAUSIBILITY_TONE = {"low": "err", "uncertain": "warn", "compatible": "ok"}


INTERACTION_KIND = {"backbone": "backbone", "mixed": "mixed", "sidechain": "side chains"}
AROMATIC_KIND = {"pi_parallel": "parallel π-stacking", "pi_tshaped": "T-shaped π-stacking", "cation_pi": "cation-π"}


def _end(end: Any) -> str:
    """Estremità di un'interazione: residuo e atomo (o anello)."""
    e = _dict(end)
    return _e(f"{_residue_label(e)} {e.get('atom') or ''}".strip())


def _inter_chain(row: dict) -> str:
    return ' <span class="tag info">between chains</span>' if row.get("inter_chain") else ""


def _interaction_tables(doc: _Doc, info: dict) -> None:
    """Legami idrogeno, ponti salini e interazioni aromatiche, ciascuno in un blocco richiudibile."""
    hb = [h for h in info.get("hbonds") or [] if isinstance(h, dict)]
    if hb:
        rows = ["<tr>" + _td(_end(h.get("a"))) + _td(_end(h.get("b"))) + _td(_num(h.get("distance"), 2), True)
                + _td(_num(h.get("ha_distance"), 2), True) + _td(_num(h.get("angle"), 0, "°"), True)
                + _td(_e(_lookup(INTERACTION_KIND, h.get("kind"), h.get("kind") or "—")) + _inter_chain(h)) + "</tr>"
                for h in hb]
        doc.add(_details(f"Hydrogen bonds ({len(hb)})",
                         _table([("Donor", False), ("Acceptor", False), ("D…A (Å)", True), ("H…A (Å)", True),
                                 ("D–H…A", True), ("Type", False)], rows, dense=True)))
    sb = [s for s in info.get("salt_bridges") or [] if isinstance(s, dict)]
    if sb:
        rows = ["<tr>" + _td(_end(s.get("a"))) + _td(_end(s.get("b"))) + _td(_num(s.get("distance"), 2), True)
                + _td(_e(s.get("pairs")), True)
                + _td(("histidine (charged if protonated)" if s.get("his") else "—") + _inter_chain(s)) + "</tr>"
                for s in sb]
        doc.add(_details(f"Salt bridges ({len(sb)})",
                         _table([("Cation", False), ("Anion", False), ("Distance (Å)", True),
                                 ("Pairs within 4 Å", True), ("Notes", False)], rows, dense=True)))
    ar = [a for a in info.get("aromatic") or [] if isinstance(a, dict)]
    if ar:
        rows = ["<tr>" + _td(_e(_lookup(AROMATIC_KIND, a.get("type"), a.get("type") or "—"))) + _td(_end(a.get("a")))
                + _td(_end(a.get("b"))) + _td(_num(a.get("distance"), 2), True) + _td(_num(a.get("angle"), 0, "°"), True)
                + _td(_num(a.get("offset"), 2), True) + _td(_inter_chain(a) or "—") + "</tr>" for a in ar]
        doc.add(_details(f"Aromatic interactions ({len(ar)})",
                         _table([("Type", False), ("Residue 1 (cation or ring)", False), ("Ring", False),
                                 ("Distance (Å)", True), ("Angle", True), ("Offset (Å)", True),
                                 ("Chains", False)], rows, dense=True)))


def _interfaces_block(doc: _Doc, pairs: list[dict]) -> None:
    rows = []
    for p in pairs:
        chains = [str(c) for c in p.get("chains") or []][:2]
        counts = p.get("counts") if isinstance(p.get("counts"), dict) else {}
        inter = p.get("interactions") if isinstance(p.get("interactions"), dict) else {}
        level = (p.get("plausibility") or {}).get("level")
        aromatic = [inter.get(k) for k in ("pi_stacking", "cation_pi") if _isnum(inter.get(k))]
        rows.append("<tr>" + _td(_e(" – ".join(chains))) + _td(_num(p.get("area"), 0), True)
                    + _td(_e(" / ".join(str(counts.get(c, "—")) for c in chains)), True)
                    + _td(_e(inter.get("hbonds", "—")), True) + _td(_e(inter.get("salt_bridges", "—")), True)
                    + _td(_e(inter.get("disulfides", "—")), True)
                    + _td(_e(sum(aromatic)) if aromatic else "—", True)
                    + _td(_num(100 * p["apolar_fraction"], 0, "%") if _isnum(p.get("apolar_fraction")) else "—",
                          True)
                    + _td(f'<span class="tag {_lookup(PLAUSIBILITY_TONE, level, "")}">{_e(level or "—")}</span>')
                    + "</tr>")
    doc.add('<h3 id="interfaces">Interfaces between chains</h3>',
            _table([("Chains", False), ("Area (Å²)", True), ("Residues", True), ("H-bonds", True),
                    ("Salt bridges", True), ("Disulfides", True), ("Aromatic", True), ("Apolar area", True),
                    ("Plausibility", False)], rows))
    for p in pairs:
        residues = p.get("residues") if isinstance(p.get("residues"), dict) else {}
        chains = [str(c) for c in p.get("chains") or []][:2]
        parts = []
        for chain in chains:
            names = ", ".join(_residue_label(r) for r in residues.get(chain) or [] if isinstance(r, dict))
            parts.append(f"<b>{_e(chain)}</b>: {_e(names) or '—'}")
        text = (p.get("plausibility") or {}).get("text")
        comp = _dict(_dict(p.get("composition")).get("percent"))
        composition = ", ".join(f"{k} {_num(v, 0, '%')}" for k, v in comp.items() if _isnum(v))
        doc.add(f'<p class="small">Interface residues (ΔSASA &gt; 1 Å²) — {"; ".join(parts)}.'
                + (f" Plausibility: {_e(text)}." if text else "")
                + (f" Composition: {_e(composition)}." if composition else "") + "</p>")
        items = []
        for k, chain in enumerate(chains):
            for r in residues.get(chain) or []:
                if isinstance(r, dict):
                    items.append((f"{chain}{r.get('resnum')}", r.get("delta"), "accent" if k == 0 else "chain2"))
        fig = bars_svg(items, title=f"ΔSASA of the interface residues · chains {' – '.join(chains)} (Å²)", digits=1,
                       height=170) if items else ""
        if fig:
            legend = "".join('<span class="swatch" '
                             f'style="background:{BAR_COLOR["accent" if k == 0 else "chain2"]}"></span>chain '
                             f'{_e(c)}' for k, c in enumerate(chains))
            doc.add(f"<figure>{fig}<figcaption>{legend}</figcaption></figure>")
    limits = next(((p.get("plausibility") or {}).get("limits") for p in pairs if p.get("plausibility")), None)
    if limits:
        doc.add(_note(_e(limits), "warn"))
    doc.explain("interface")
    doc.cite("sasa", "krissinel", "janin2008", "loconte", "baker", "barlow")


def _conservation_block(doc: _Doc, cons: dict) -> None:
    residues = [r for r in cons.get("residues") or [] if isinstance(r, dict)]
    doc.add('<h3 id="conservation">Conservation</h3>',
            f"<p>{_e(cons.get('sequences'))} sequences, {_e(cons.get('columns'))} columns · {_e(cons.get('source'))}. "
            f"<span class=\"small muted\">{_e(cons.get('method'))}</span></p>")
    lines = [f"Chain <b>{_e(c.get('chain'))}</b>: row {_e(c.get('row'))} (identity {_num(c.get('identity'), 1, '%')}, "
             f"coverage {_num(c.get('coverage'), 1, '%')}) · {_e(c.get('scored'))} of {_e(c.get('residues'))} residues "
             f"with a score, mean {_num(c.get('mean'), 2)}" for c in cons.get("chains") or [] if isinstance(c, dict)]
    lines += [f"Chain <b>{_e(u.get('chain'))}</b> without conservation: the most similar row ({_e(u.get('best_row'))}) "
              f"has identity {_num(u.get('identity'), 1, '%')} and coverage {_num(u.get('coverage'), 1, '%')}"
              for u in cons.get("unmatched") or [] if isinstance(u, dict)]
    if lines:
        doc.add("<ul>", *(f'<li class="small">{line}.</li>' for line in lines), "</ul>")
    for w in cons.get("warnings") or []:
        doc.add(_note(_e(w), "warn"))
    rows = [{**r, "resname": r.get("aa")} for r in residues]
    fig = profile_svg(rows, [r.get("score") for r in residues], title="Conservation per residue (0–1)",
                      y_range=(0.0, 1.0), guides=((0.5, "0.5"),))
    if fig:
        doc.add(f"<figure>{fig}<figcaption>Broken line: residues without a score (gaps above the threshold or not "
                "aligned to the row).</figcaption></figure>")
    doc.explain("conservation")
    doc.cite("capra", "henikoff1994")


def _structural(doc: _Doc, data: dict) -> None:
    """Analisi strutturale (F7) della stessa struttura: interazioni (legami idrogeno, ponti salini, disolfuri,
    aromatiche), interfacce fra catene con la superficie sepolta per residuo e conservazione."""
    info = data.get("analysis")
    if not isinstance(info, dict):
        return
    ss = [d for d in info.get("disulfides") or [] if isinstance(d, dict)]
    pairs = [p for p in info.get("interfaces") or [] if isinstance(p, dict)]
    s = _dict(info.get("summary"))
    if not (s or ss or pairs or isinstance(info.get("conservation"), dict)
            or any(info.get(k) for k in ("hbonds", "salt_bridges", "aromatic"))):
        return
    doc.section("analysis", "Structural analysis")
    doc.add(f'<p class="small muted">From the structural analysis {_e(info.get("job_id"))} of '
            f'{_date(info.get("finished_at"))} on the same structure.</p>')
    for w in info.get("warnings") or []:
        doc.add(_note(_e(w), "warn"))
    if s:
        inter = _dict(s.get("inter_chain"))
        multi = _isnum(s.get("chains")) and s["chains"] > 1

        def across(key: str) -> str:
            return f" · {_e(inter.get(key))} between chains" if multi and inter.get(key) is not None else ""

        hydrogens = "from the file" if info.get("hydrogens") == "explicit" else "placed"
        aromatic = sum(v for v in (s.get("pi_stacking"), s.get("cation_pi")) if _isnum(v))
        doc.add('<h3 id="interactions">Interactions</h3>', '<div class="cards">',
                _card("Hydrogen bonds", _e(s.get("hbonds")),
                      f"{_e(s.get('hbonds_backbone'))} backbone, {_e(s.get('hbonds_mixed'))} mixed, "
                      f"{_e(s.get('hbonds_sidechain'))} side chains · hydrogens {hydrogens}{across('hbonds')}"),
                _card("Salt bridges", _e(s.get("salt_bridges")), "N–O ≤ 4,0 Å" + across("salt_bridges")),
                _card("Disulfide bridges", _e(s.get("disulfides")), "SG–SG 2.0 ± 0.2 Å" + across("disulfides")),
                _card("Aromatic", _e(aromatic),
                      f"{_e(s.get('pi_stacking'))} π-stacking, {_e(s.get('cation_pi'))} cation-π{across('aromatic')}"),
                "</div>")
        doc.explain("interactions")
        doc.cite("baker", "mcdonald", "barlow", "mcgaughey", "gallivan", "salentin")
    _interaction_tables(doc, info)
    if ss:
        rows = ["<tr>" + _td(_e(_residue_label(d.get("a") or {}))) + _td(_e(_residue_label(d.get("b") or {})))
                + _td(_num(d.get("distance"), 2), True) + _td(_num(d.get("ca_distance"), 2), True)
                + _td(_num(d.get("chi3"), 0, "°"), True) + "</tr>" for d in ss]
        doc.add('<h3 id="disulfides">Disulfide bridges</h3>',
                _table([("Cysteine", False), ("Cysteine", False), ("SG–SG (Å)", True), ("Cα–Cα (Å)", True),
                        ("χ3", True)], rows))
        doc.explain("disulfide")
        doc.cite("richardson")
    if pairs:
        _interfaces_block(doc, pairs)
    if info.get("interface_note"):
        doc.add(f'<p class="small muted">{_e(info["interface_note"])}</p>')
    if isinstance(info.get("conservation"), dict):
        _conservation_block(doc, info["conservation"])
    doc.end()


COMPLEX_TONE = {"high": "ok", "medium": "ok", "acceptable": "warn", "not reproduced": "err", "new": "warn",
                "not assessable": "warn"}


def _complex(doc: _Doc, data: dict) -> None:
    """Interfacce del complesso (F5.3): catene del modello, simmetria e confronto di ogni interfaccia con quella del
    template (residui conservati, aree, DockQ con esito motivato). Solo per i modelli a più catene."""
    info = data.get("complex")
    if not isinstance(info, dict):
        return
    doc.section("complex", "Interfaces of the complex")
    chains = [c for c in info.get("chains") or [] if isinstance(c, dict)]
    if chains:
        parts = []
        for c in chains:
            extra = [f"chain {c['template_chain']} of the template" if c.get("template_chain") else "",
                     f"{c['length']} residues" if _isnum(c.get("length")) else "",
                     f"«{c['name']}»" if c.get("name") and c.get("name") != c.get("template_chain") else "",
                     f"same sequence as chain {c['same_as']}" if c.get("same_as") else ""]
            parts.append(f"<b>{_e(c.get('model_chain'))}</b> ({_e(', '.join(x for x in extra if x))})")
        doc.add(f'<p>Chains of the model: {"; ".join(parts)}. The residues of each chain are numbered from 1.</p>')
    sym = info.get("symmetry") if isinstance(info.get("symmetry"), dict) else {}
    if sym.get("applied"):
        groups = ", ".join(" = ".join(str(x) for x in g) for g in sym.get("groups") or [] if isinstance(g, list))
        doc.add('<p class="small">MODELLER symmetry restraints on the C-alphas of the standard residues between the '
                f'chains with the same sequence ({_e(groups)}), weight {_num(sym.get("weight"), 1)}.</p>')
    elif sym.get("requested"):
        doc.add('<p class="small muted">Symmetry requested but not applied: no pair of chains with the same '
                'sequence.</p>')
    assessment = info.get("assessment") if isinstance(info.get("assessment"), dict) else None
    if assessment is None:
        doc.add('<p class="small muted">Interfaces not analyzed for this model (quality analysis not run).</p>')
        doc.end()
        return
    rows = []
    for c in [x for x in assessment.get("comparison") or [] if isinstance(x, dict)]:
        status = c.get("status")
        tchains = c.get("template_chains")
        origin = (f"template {' – '.join(str(x) for x in tchains)}" if isinstance(tchains, list)
                  else "absent in the template")
        rows.append("<tr>" + _td(f"{_e(' – '.join(str(x) for x in c.get('model_chains') or [] if x))}"
                                 f'<div class="small muted">{_e(origin)}</div>')
                    + _td(f"{_num(c.get('area_model'), 0)} ({_num(c.get('area_template'), 0)})", True)
                    + _td(f"{_num(c.get('conserved_percent'), 0, '%')} ({_e(c.get('conserved'))}/"
                          f"{_e(c.get('template_residues'))})" if _isnum(c.get("conserved_percent")) else "—", True)
                    + _td(_num(c.get("fnat"), 2), True) + _td(_num(c.get("irms"), 2), True)
                    + _td(_num(c.get("lrms"), 2), True) + _td(_num(c.get("dockq"), 2), True)
                    + _td(f'<span class="tag {_lookup(COMPLEX_TONE, status, "")}">{_e(status or "—")}</span>')
                    + "</tr>")
    template = assessment.get("template")
    if template:
        doc.add(f'<p class="small muted">Comparison with the template {_e(template)} (corresponding chains through the '
                'alignment).</p>')
    if rows:
        doc.add(_table([("Chains", False), ("Area (template), Å²", True), ("Conserved residues", True),
                        ("Fnat", True), ("iRMS (Å)", True), ("LRMS (Å)", True), ("DockQ", True), ("Outcome", False)],
                       rows))
        for c in [x for x in assessment.get("comparison") or [] if isinstance(x, dict)]:
            if c.get("text"):
                doc.add(_note(_e(c["text"]), _lookup(COMPLEX_TONE, c.get("status"), "")))
    else:
        pairs = ((assessment.get("interfaces") or {}).get("pairs")) or []
        doc.add('<p class="small muted">' + (f"{len(pairs)} interfaces in the model, none to compare."
                                              if pairs else "No interface between the chains of the model.") + "</p>")
    for note in assessment.get("notes") or []:
        doc.add(_note(_e(note), "warn"))
    if assessment.get("limits"):
        doc.add(_note(_e(assessment["limits"]), "warn"))
    doc.explain("complex", "interface")
    doc.cite("dockq", "capri", "sasa", "krissinel")
    doc.end()


REFINE_DIGITS = {"grade_score": 1, "rama_favored": 1, "rama_outliers": 1, "clashscore": 2, "dope": 0, "zdope": 2}
REFINE_VERDICT_TONE = {"better": "ok", "worse": "err", "unchanged": "info"}
ENERGY_TERMS = (("bonds", "Bonds"), ("angles", "Angles"), ("torsions", "Torsions"),
                ("nonbonded", "Non-bonded (van der Waals, Coulomb)"), ("solvation", "Solvation (OBC2)"),
                ("total", "Total"))
ENERGY_STAGES = (("before", "Initial"), ("after_minimization", "After the minimization"),
                 ("after_md", "After the dynamics"), ("final", "Final"))


def _dict(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def _refinement(doc: _Doc, data: dict) -> None:
    """Rifinitura energetica (F9.1): confronto prima/dopo, energia con le componenti, spostamento della catena
    principale, protocollo e parametri di OpenMM, preparazione della struttura (PDBFixer e copia pulita)."""
    ref = _dict(data.get("refine"))
    if not ref:
        return
    doc.section("refinement", "Energy refinement (OpenMM)")
    rows = []
    for r in ref.get("comparison") or []:
        if not isinstance(r, dict):
            continue
        digits = REFINE_DIGITS.get(str(r.get("key")), 2)
        verdict = r.get("verdict")
        tag = (f'<span class="tag {_lookup(REFINE_VERDICT_TONE, verdict, "")}">{_e(verdict)}</span>' if verdict
               else "—")
        rows.append("<tr>" + _td(_e(r.get("label"))) + _td(_num(r.get("before"), digits), True)
                    + _td(_num(r.get("after"), digits), True) + _td(_signed(r.get("delta"), digits + 1), True)
                    + _td(tag) + "</tr>")
    if rows:
        doc.add("<h3>Before and after</h3>",
                _table([("Metric", False), ("Before", True), ("After", True), ("Difference", True), ("Outcome", False)],
                       rows),
                '<p class="small muted">"Before" is the copy given to OpenMM (same residues, without ligands or '
                'hydrogens), so the comparison concerns the same atoms.</p>')
        doc.explain("refine_compare", "grade", "rama", "clash")
    energy = _dict(ref.get("energy"))
    components = _dict(energy.get("components"))
    stages = [(key, label) for key, label in ENERGY_STAGES if isinstance(components.get(key), dict)]
    doc.add("<h3>Force field energy</h3>")
    trend = ("decreased" if energy.get("decreased") else "not decreased") if _isnum(energy.get("delta")) else ""
    doc.add(f"<p>From {_num(energy.get('before'), 1)} to {_num(energy.get('after'), 1)} kJ/mol (Δ "
            f"{_signed(energy.get('delta'), 1)} kJ/mol{', ' + trend if trend else ''}); restraint energy at the end "
            f"{_num(energy.get('restraint_final'), 2)} kJ/mol.</p>")
    if stages:
        erows = ["<tr>" + _td(_e(label)) + "".join(_td(_num(_dict(components.get(key)).get(term), 1), True)
                                                    for key, _l in stages) + "</tr>" for term, label in ENERGY_TERMS]
        doc.add(_table([("Term (kJ/mol)", False), *((label, True) for _k, label in stages)], erows))
    doc.explain("refine_energy")
    rmsd = _dict(ref.get("rmsd"))
    doc.add("<h3>Backbone displacement</h3>",
            f"<p>RMSD {_num(rmsd.get('rmsd'), 3, ' Å')} after the superposition, "
            f"{_num(rmsd.get('rmsd_no_fit'), 3, ' Å')} without; maximum displacement "
            f"{_num(rmsd.get('max_displacement'), 3, ' Å')} ({_e(rmsd.get('max_atom'))}), over {_e(rmsd.get('atoms'))} "
            "shared N, CA, C, O atoms.</p>")
    doc.explain("refine_rmsd")

    protocol, openmm, added, prepared = (_dict(ref.get(k)) for k in ("protocol", "openmm", "added", "input"))
    restraint, minimization, md = (_dict(protocol.get(k)) for k in ("restraint", "minimization", "md"))
    cutoff = _dict(protocol.get("cutoff"))
    params: list[tuple[str, str]] = [
        ("Force field", _e(protocol.get("forcefield"))),
        ("Implicit solvent", _e(protocol.get("solvent"))),
        ("Protonation", f"PDBFixer at pH {_num(protocol.get('ph'), 1)} (variants of the titratable residues at the "
                         "pKa of the free residue)"),
        ("Restraints", f"harmonic on {_e(', '.join(str(a) for a in restraint.get('atoms') or []))}, k = "
                        f"{_num(restraint.get('k_kcal_mol_A2'), 1)} kcal·mol⁻¹·Å⁻² "
                        f"({_num(restraint.get('k_kj_mol_nm2'), 0)} kJ·mol⁻¹·nm⁻²), {_e(restraint.get('form'))}"),
        ("Minimization", f"L-BFGS to {_num(minimization.get('tolerance_kj_mol_nm'), 0)} kJ·mol⁻¹·nm⁻¹ or "
                           f"{_e(minimization.get('max_iterations'))} iterations"),
        ("Dynamics", f"Langevin, {_num(md.get('ps'), 1)} ps at {_num(md.get('temperature_k'), 0)} K (time step "
                     f"{_num(md.get('timestep_fs'), 1)} fs, {_e(md.get('steps'))} steps, friction "
                     f"{_num(md.get('friction_ps'), 1)} ps⁻¹, seed {_e(md.get('seed'))}), then a second "
                     "minimization" if md else "none (minimization only)"),
        ("Non-bonded interactions", _e(openmm.get("nonbonded")) + (
            f" (cutoff above {_e(cutoff.get('atoms_over'))} atoms)" if cutoff else "")),
        ("Computation", f"OpenMM {_e(openmm.get('openmm'))}, platform {_e(openmm.get('platform'))}, "
                    f"{_e(openmm.get('threads'))} threads; {_e(openmm.get('atoms'))} atoms, "
                    f"{_e(openmm.get('restrained_atoms'))} restrained"),
        ("Atoms added by PDBFixer", f"{_e(added.get('heavy_atoms'))} heavy, {_e(added.get('terminal_atoms'))} "
                                       f"terminal, {_e(added.get('hydrogens'))} hydrogens"),
        ("Hydrogens in the refined model", "yes" if protocol.get("hydrogens_in_output") else "no"),
    ]
    if added.get("nonstandard"):
        params.append(("Replaced non-standard residues", _e(", ".join(str(x) for x in added["nonstandard"]))))
    clean = []
    if prepared.get("excluded"):
        clean.append("excluded heteroatom groups " + ", ".join(str(x) for x in prepared["excluded"][:20]))
    if prepared.get("modified"):
        clean.append("modified residues kept " + ", ".join(str(x) for x in prepared["modified"][:20]))
    breaks = [b for b in prepared.get("breaks") or [] if isinstance(b, dict)]
    if breaks:
        clean.append("broken chain (" + ", ".join(f"{b.get('chain')}{b.get('after')}/{b.get('before')}"
                                                       for b in breaks[:12]) + "), no residue rebuilt")
    if prepared.get("hydrogens_removed"):
        clean.append(f"{prepared['hydrogens_removed']} hydrogens of the file replaced")
    params.append(("Copy given to OpenMM", f"{_e(prepared.get('residues'))} residues"
                   + (": " + _e("; ".join(clean)) if clean else "; no group excluded")))
    doc.add("<h3>Protocol</h3>", "<table><tbody>",
            *(f"<tr><th>{_e(k)}</th><td>{v}</td></tr>" for k, v in params), "</tbody></table>")
    doc.cite("openmm", "ff14sb", "obc", "lbfgs", "kabsch")
    doc.end()


# ---------------------------------------------------------------------------------------------- mutagenesi (F9.2)
MUTATION_TONE = {"destabilizing": "err", "uncertain": "warn", "neutral": "ok"}
SCAN_COLOR = MUTATION_TONE  # chiavi di BAR_COLOR con gli stessi nomi dei toni
SIGNAL_LEVEL = {"strong": ("strong", "err"), "moderate": ("moderate", "warn"), "gain": ("possible gain", "info"),
                "info": ("informative", "info")}


def _class_tag(assessment: dict) -> str:
    code = assessment.get("code")
    return f'<span class="tag {_lookup(MUTATION_TONE, code, "")}">{_e(assessment.get("label") or "—")}</span>'


def _mutation_cards(doc: _Doc, data: dict) -> list[str]:
    """Riquadri del riepilogo di un mutante (classe, ΔDOPE, ΔΔE) o di una scansione di alanina (conteggi)."""
    cards: list[str] = []
    mut, scan = _dict(data.get("mutation")), _dict(data.get("scan"))
    if mut:
        a, d, e = _dict(mut.get("assessment")), _dict(mut.get("dope")), _dict(mut.get("energy"))
        cards.append(_card("Estimated effect", _class_tag(a), _e(mut.get("notation"))))
        cards.append(_card("ΔDOPE", _signed(d.get("delta"), 0),
                           f"{_signed(d.get('delta_eq'), 2)} equivalent residues"))
        if _isnum(e.get("ddE")):
            cards.append(_card("ΔΔE (OpenMM)", _signed(e.get("ddE"), 0, " kJ/mol"),
                               f"{_signed(e.get('ddE_kcal'), 1)} kcal/mol · energy, not ΔΔG"))
        doc.explain("mutation_class", "mutation_dope")
    if scan:
        s, counts = _dict(scan.get("summary")), _dict(_dict(scan.get("summary")).get("counts"))
        cards.append(_card("Residues to alanine", _e(s.get("residues")), f"{_e(s.get('skipped'))} excluded"))
        cards.append(_card("Probably destabilizing", _e(counts.get("destabilizing")),
                           f"uncertain {_e(counts.get('uncertain'))} · neutral {_e(counts.get('neutral'))}"))
        if scan.get("interface"):
            cards.append(_card("Interface hot spots", _e(s.get("hotspots")), "probable or possible"))
        doc.explain("alascan", "mutation_class", "mutation_dope")
    return cards


def _signal_items(signals: list) -> list[str]:
    out = []
    for s in signals:
        if not isinstance(s, dict):
            continue
        label, tone = SIGNAL_LEVEL.get(str(s.get("level")), ("", "info"))
        site = f" <b>{_e(s.get('site'))}</b>" if s.get("site") else ""
        out.append(f'<li><span class="tag {tone}">{_e(label)}</span>{site} {_e(s.get("text"))}</li>')
    return out


def _mutation_protocol(doc: _Doc, protocol: dict, energy: bool) -> None:
    seeds = ", ".join(str(s) for s in protocol.get("seeds") or [])
    rows = [
        ("Method", _e(protocol.get("method"))),
        ("Optimization", f"mutated residue randomized by {_num(protocol.get('randomize'), 1)} Å and optimized, then "
                           f"with the side chains within {_num(protocol.get('radius'), 1)} Å (conjugate gradients and "
                           "annealing up to 1000 K; the rest fixed)"),
        ("Models", f"{_e(protocol.get('models'))} per variant (seeds {_e(seeds)}); {_e(protocol.get('selection'))}"),
        ("Wild type", _e(protocol.get("wild_type"))),
        ("Local DOPE", f"residues within {_num(protocol.get('local_radius'), 1)} Å of the sites"),
        ("Core", f"RSA below {_num(100 * float(protocol.get('core_rsa') or 0), 0)}% (maximum ASA of Tien et al. "
                   "2013)"),
        ("Energy", "OpenMM: restrained minimization of wild type, mutant and reference tripeptides"
         if energy else "not computed"),
    ]
    doc.add("<h3>Protocol</h3>", "<table><tbody>",
            *(f"<tr><th>{_e(k)}</th><td>{v}</td></tr>" for k, v in rows), "</tbody></table>")
    doc.cite("mutate_model", "modeller", "dope", "pace_scholtz", "macarthur", "minor_kim", "myers_pace", "strop_mayo",
             "chothia1974", "betz", "isom", "blosum", "tien", "lovell", "probe")
    if energy:
        doc.cite("openmm", "ff14sb", "obc")
        doc.explain("mutation_energy")


def _mutagenesis(doc: _Doc, data: dict) -> None:
    """Mutagenesi in silico (F9.2): classe con le motivazioni e l'avvertenza, siti, DOPE ed energia, confronto delle
    metriche fra selvatico riottimizzato e mutante, protocollo."""
    mut = _dict(data.get("mutation"))
    if not mut:
        return
    from .secondary import SS_LABELS

    a = _dict(mut.get("assessment"))
    doc.section("mutagenesis", "In silico mutagenesis")
    doc.add(_note(f"<b>{_e(mut.get('notation'))}</b>: {_class_tag(a)} {_e(a.get('summary'))}",
                  _lookup(MUTATION_TONE, a.get("code"), "")))
    doc.add(_note(_e(mut.get("caveat")), "warn"))
    rows = []
    for s in mut.get("sites") or []:
        s = _dict(s)
        lost = _dict(s.get("interactions")).get("lost") or []
        rsa = s.get("rsa_wt")
        rows.append("<tr>" + _td(_e(s.get("label"))) + _td(_e(_lookup(SS_LABELS, s.get("ss"), s.get("ss") or "—")))
                    + _td(_num(100 * rsa, 0, "%") if _isnum(rsa) else "—", True)
                    + _td(_num(s.get("blosum62"), 0), True)
                    + _td(_signed(_dict(s.get("buried_delta")).get("apolar"), 0, " Å²"), True)
                    + _td(_e(len(lost)), True) + _td("yes" if s.get("interface") else "no") + "</tr>")
    doc.add("<h3>Sites</h3>", _table([("Mutation", False), ("Secondary structure", False), ("RSA", True),
                                     ("BLOSUM62", True), ("Δ buried apolar surface", True),
                                     ("Interactions lost", True), ("Interface", False)], rows))
    doc.add("<h3>Reasons</h3>", "<ul>", *_signal_items(a.get("signals") or []), "</ul>")
    binding = _dict(a.get("binding"))
    if binding:
        doc.add(_note(_e(binding.get("text")), "warn" if binding.get("hotspot") else ""))
        doc.cite("krissinel", "bogan_thorn")
    d, e = _dict(mut.get("dope")), _dict(mut.get("energy"))
    erows = [("Total DOPE", d.get("wild_type"), d.get("mutant"), d.get("delta"), d.get("delta_eq")),
             (f"Local DOPE ({_e(d.get('local_residues'))} residues within {_num(d.get('local_radius'), 0)} Å)",
              d.get("local_wild_type"), d.get("local_mutant"), d.get("delta_local"), None)]
    if _isnum(d.get("interchain_delta")):
        erows.append(("DOPE between the chains", d.get("interchain_wild_type"), d.get("interchain_mutant"),
                      d.get("interchain_delta"), d.get("interchain_delta_eq")))
    table = ["<tr>" + _td(label) + _td(_num(w, 1), True) + _td(_num(m, 1), True) + _td(_signed(delta, 1), True)
             + _td(_signed(eq, 2), True) + "</tr>" for label, w, m, delta, eq in erows]
    if _isnum(e.get("ddE")):
        table.append("<tr>" + _td("OpenMM energy (kJ/mol)") + _td(_num(e.get("wild_type"), 1), True)
                     + _td(_num(e.get("mutant"), 1), True) + _td(_signed(e.get("delta_folded"), 1), True)
                     + _td("—", True) + "</tr>")
        table.append("<tr>" + _td("Reference: isolated tripeptides (kJ/mol)")
                     + _td(_num(e.get("reference_wild_type"), 1), True) + _td(_num(e.get("reference_mutant"), 1), True)
                     + _td(_signed(e.get("delta_reference"), 1), True) + _td("—", True) + "</tr>")
    doc.add("<h3>DOPE and energy</h3>",
            _table([("Term", False), ("Wild type", True), ("Mutant", True), ("Difference", True),
                    ("Equivalent residues", True)], table))
    if _isnum(e.get("ddE")):
        doc.add(f"<p>ΔΔE = {_signed(e.get('ddE'), 1)} kJ/mol ({_signed(e.get('ddE_kcal'), 1)} kcal/mol): energy "
                "difference between mutant and wild type minus that of the reference tripeptides.</p>")
    spread = _dict(d.get("spread"))
    if spread:
        doc.add('<p class="small muted">Spread of the DOPE between the models of the same variant: wild type '
                f'{_num(spread.get("wild_type"), 1)}, mutant {_num(spread.get("mutant"), 1)} (noise of the '
                'protocol).</p>')
    rows = []
    for r in mut.get("comparison") or []:
        r = _dict(r)
        digits = REFINE_DIGITS.get(str(r.get("key")), 2)
        verdict = r.get("verdict")
        tag = (f'<span class="tag {_lookup(REFINE_VERDICT_TONE, verdict, "")}">{_e(verdict)}</span>' if verdict
               else "—")
        rows.append("<tr>" + _td(_e(r.get("label"))) + _td(_num(r.get("before"), digits), True)
                    + _td(_num(r.get("after"), digits), True) + _td(_signed(r.get("delta"), digits + 1), True)
                    + _td(tag) + "</tr>")
    if rows:
        doc.add("<h3>Reoptimized wild type and mutant</h3>",
                _table([("Metric", False), ("Wild type", True), ("Mutant", True), ("Difference", True),
                        ("Outcome", False)], rows))
        doc.explain("grade", "rama", "clash")
    rmsd = _dict(mut.get("rmsd"))
    if rmsd:
        doc.add(f"<p>Backbone RMSD between wild type and mutant: {_num(rmsd.get('all'), 3, ' Å')} over "
                f"{_e(rmsd.get('atoms'))} atoms, {_num(rmsd.get('outside'), 3, ' Å')} outside the optimized residues "
                "(fixed by construction).</p>")
    _mutation_protocol(doc, _dict(mut.get("protocol")), bool(_dict(mut.get("protocol")).get("energy")))
    doc.end()


def _scan(doc: _Doc, data: dict) -> None:
    """Scansione di alanina (F9.2): tabella dalla sostituzione più destabilizzante, esclusi, hot spot, protocollo."""
    scan = _dict(data.get("scan"))
    if not scan:
        return
    doc.section("scan", "Alanine scan")
    sel = _dict(scan.get("selection"))
    doc.add(f"<p>Chosen residues: {_e(sel.get('detail'))}. Order: from the most destabilizing substitution (class, "
            "then signals, then ΔDOPE).</p>", _note(_e(scan.get("caveat")), "warn"))
    rows = []
    for r in scan.get("rows") or []:
        r = _dict(r)
        a, d, e, s = _dict(r.get("assessment")), _dict(r.get("dope")), _dict(r.get("energy")), _dict(r.get("site"))
        binding = _dict(a.get("binding"))
        iface = ("hot spot " + str(binding.get("hotspot"))) if binding.get("hotspot") else (
            "yes" if s.get("interface") else "no")
        reason = (a.get("reasons") or ["—"])[0]
        rows.append("<tr>" + _td(_e(r.get("label"))) + _td(_class_tag(a)) + _td(_signed(d.get("delta"), 0), True)
                    + _td(_signed(d.get("delta_eq"), 2), True) + _td(_signed(d.get("interchain_delta"), 0), True)
                    + _td(_signed(e.get("ddE"), 0), True)
                    + _td(_num(100 * s["rsa_wt"], 0, "%") if _isnum(s.get("rsa_wt")) else "—", True)
                    + _td(_e(s.get("ss"))) + _td(_e(iface)) + _td(f'<span class="small">{_e(reason)}</span>') + "</tr>")
    doc.add(_table([("Mutation", False), ("Effect", False), ("ΔDOPE", True), ("Equiv. residues", True),
                    ("ΔDOPE between chains", True), ("ΔΔE kJ/mol", True), ("RSA", True), ("DSSP", False),
                    ("Interface", False), ("Main reason", False)], rows))
    scanned = [_dict(r) for r in scan.get("rows") or []]
    color = [_lookup(SCAN_COLOR, _dict(r.get("assessment")).get("code"), "muted") for r in scanned]
    names = [str(r.get("label") or "") for r in scanned]
    figs = [bars_svg(list(zip(names, [_dict(r.get(part)).get(key) for r in scanned], color)), title=title, digits=digits,
                     height=170, threshold=threshold, threshold_label=label)
            for part, key, title, digits, threshold, label in (
                ("dope", "delta_eq", "ΔDOPE per scanned residue (equivalent residues)", 2, 1.0, "1 (moderate)"),
                ("dope", "interchain_delta_eq", "ΔDOPE between the chains (equivalent residues)", 2, 0.5, "0.5"),
                ("energy", "ddE", "ΔΔE with OpenMM (kJ/mol)", 0, 50.0, "50 (moderate)"))]
    if any(figs):
        doc.add(*(f"<figure>{f}</figure>" for f in figs if f),
                '<p class="small muted">' + "".join(f'<span class="swatch" style="background:{BAR_COLOR[c]}"></span>{t}'
                                                    for c, t in (("err", "probably destabilizing"),
                                                                 ("warn", "uncertain"), ("ok", "probably neutral")))
                + "</p>")
    skipped = [x for x in scan.get("skipped") or [] if isinstance(x, dict)]
    if skipped:
        doc.add("<h3>Excluded residues</h3>", "<ul>",
                *(f"<li>{_e(x.get('resname'))} {_e(str(x.get('chain') or '').strip() or '_')}{_e(x.get('resnum'))}: "
                  f"{_e(x.get('reason'))}</li>" for x in skipped[:60]), "</ul>")
        doc.cite("kortemme")
    hot = [h for h in scan.get("hotspots") or [] if isinstance(h, dict)]
    if hot:
        doc.add("<h3>Interface hot spots</h3>", "<ul>",
                *(f"<li><b>{_e(h.get('label'))}</b> ({_e(h.get('level'))}): {_e(h.get('text'))}</li>" for h in hot),
                "</ul>")
    if scan.get("interface"):
        doc.cite("bogan_thorn", "krissinel")
    protocol = _dict(scan.get("protocol"))
    _mutation_protocol(doc, protocol, bool(protocol.get("energy")))
    doc.end()


PREDICTION_TONE = {"agree": "ok", "local divergences": "warn", "different fold": "err",
                   "inconclusive": "", "confident": "warn", "uncertain": "info", "very uncertain": "info"}


def _prediction(doc: _Doc, data: dict) -> None:
    """Confronto con una predizione esterna (F9.3): esito motivato, metriche, regioni divergenti con il pLDDT della
    predizione e le regioni del consenso, origine della predizione e limiti. Solo se il confronto è stato eseguito."""
    info = _dict(data.get("prediction"))
    plaus = _dict(info.get("plausibility"))
    if not plaus:
        return
    label = info.get("label") or plaus.get("label") or "prediction"
    doc.section("prediction", f"Comparison with a prediction ({label})")
    origin, comp, pl = _dict(info.get("origin")), _dict(info.get("comparison")), _dict(info.get("plddt"))
    if info.get("predictor") == "esmfold":
        where = (f"service {_e(origin.get('service'))}" + (" (from the cache)" if origin.get("cached") else "")
                 + (", pLDDT rescaled from 0–1 to 0–100" if origin.get("scale") == "0-1" else ""))
    else:
        where = f"AlphaFold DB, {_e(origin.get('entry') or info.get('accession'))}"
    doc.add(f'<p class="small muted">From the comparison {_e(info.get("job_id"))} of {_date(info.get("finished_at"))}: '
            f'{_e(label)} ({where}); chain {_e(info.get("chain") or "—")} of the model, '
            f'{_e((info.get("sequence") or {}).get("length"))} predicted residues.</p>')
    status = plaus.get("status")
    doc.add(_note(f"<b>{_e(status)}</b>: {_e(plaus.get('summary'))}", _lookup(PREDICTION_TONE, status, "")))
    doc.add('<div class="cards">',
            _card("TM-score (on the model)", _num(comp.get("tm_score"), 3), "from 0.5 same fold"),
            _card("lDDT", _num(comp.get("lddt"), 3), "over the confident residues "
                                                     f"{_num(plaus.get('lddt_confident'), 3)}"),
            _card("GDT-TS", _num(comp.get("gdt_ts"), 1), f"RMSD {_num(comp.get('rmsd'), 2, ' Å')}"),
            _card("pLDDT of the prediction", _num(pl.get("mean"), 1),
                  f"{_e(plaus.get('confident_residues'))} of {_e(plaus.get('pairs'))} residues ≥ 70"), "</div>")
    pairs = [r for r in plaus.get("residues") or [] if isinstance(r, dict)]
    if pairs:
        rows = [{**r, "resname": ""} for r in pairs]
        shade = [(a, b, "divergent residues where the prediction is confident")
                 for a, b in _runs([bool(r.get("divergent") and r.get("confident")) for r in pairs])]
        figs = [profile_svg(rows, [r.get("lddt") for r in pairs], title="lDDT-Cα of the model with respect to the "
                                                                        "prediction",
                            threshold=0.5, threshold_label="0.5 (below: "
                                                           "diverges)", flag_above=False, y_range=(0.0, 1.0),
                            shade=shade),
                profile_svg(rows, [r.get("plddt") for r in pairs], title=f"pLDDT of the prediction ({label})",
                            y_range=(0.0, 100.0), digits=0, guides=((90.0, "90"), (70.0, "70"), (50.0, "50")))]
        doc.add(*(f"<figure>{f}</figure>" for f in figs if f))
        if any(figs):
            doc.add('<p class="small muted">Pink background: residues that diverge where the prediction is confident '
                    '(pLDDT ≥ 70); red dots: lDDT below 0.5.</p>')
    regions = [r for r in plaus.get("regions") or [] if isinstance(r, dict)]
    if regions:
        rows = ["<tr>" + _td(f"{_e(r.get('start'))}–{_e(r.get('end'))} ({_e(r.get('chain'))})")
                + _td(f"{_e(r.get('divergent'))}/{_e(r.get('length'))}", True) + _td(_num(r.get("lddt_mean"), 2), True)
                + _td(_num(r.get("plddt_mean"), 0), True)
                + _td(f'<span class="tag {_lookup(PREDICTION_TONE, r.get("confidence"), "")}">'
                      f'{_e(r.get("confidence") or "—")}</span>')
                + _td(_e("; ".join(str(c) for c in r.get("consensus") or [])) or '<span class="muted">—</span>')
                + "</tr>" for r in regions]
        doc.add("<h3>Divergent regions</h3>",
                _table([("Region", False), ("Divergent", True), ("Mean lDDT", True), ("Mean pLDDT", True),
                        ("Prediction", False), ("Consensus", False)], rows))
    else:
        doc.add('<p class="small muted">No region of at least 3 residues with lDDT below 0.5.</p>')
    for note in plaus.get("notes") or []:
        doc.add(f'<p class="small muted">{_e(note)}</p>')
    if plaus.get("limits"):
        doc.add(_note(_e(plaus["limits"]), "warn"))
    doc.explain("prediction", "plddt")
    doc.cite("esmfold" if info.get("predictor") == "esmfold" else "alphafold", "afdb", "lddt", "tmscore", "xu_zhang")
    doc.end()


def _pocket_residues(p: dict) -> str:
    return ", ".join(_residue_label(r) for r in p.get("residues") or [] if isinstance(r, dict))


def _pockets(doc: _Doc, data: dict) -> None:
    """Tasche di fpocket (F7b) della stessa struttura: riepilogo, druggability e volume per tasca, tabella con i
    descrittori e i residui che rivestono ogni tasca."""
    info = _dict(data.get("pockets"))
    if not info:
        return
    pockets = [p for p in info.get("pockets") or [] if isinstance(p, dict)]
    s = _dict(info.get("summary"))
    best = _dict(s.get("best"))
    threshold = s.get("threshold") if _isnum(s.get("threshold")) else 0.5
    doc.section("pockets", "Pockets (fpocket)")
    doc.add(f'<p class="small muted">From the pocket detection {_e(info.get("job_id"))} of '
            f'{_date(info.get("finished_at"))} on the same structure'
            + (f" ({_e(_dict(info.get('params')).get('program'))})" if _dict(info.get("params")).get("program") else "")
            + ".</p>")
    for w in info.get("warnings") or []:
        doc.add(_note(_e(w), "warn"))
    doc.add('<div class="cards">', _card("Pockets", _e(s.get("count", len(pockets)))),
            _card("Probably druggable", _e(s.get("druggable")), f"druggability ≥ {_num(threshold, 1)}"),
            _card("Best druggability", _num(best.get("druggability"), 3),
                  f"pocket {_e(best.get('id'))} · {_e(best.get('residues'))} residues" if best else ""),
            _card("Volume of the best", _num(best.get("volume"), 0, " Å³") if best else "—"), "</div>")
    if not pockets:
        doc.add('<p class="small muted">fpocket found no pockets.</p>')
    else:
        names = [f"T{p.get('id')}" for p in pockets]
        color = ["ok" if p.get("druggable") else "muted" for p in pockets]
        for key, title, digits, extra in (
                ("druggability", "Druggability per pocket (≥ 0.5 probably druggable)", 3,
                 {"threshold": threshold, "threshold_label": _num(threshold, 1), "y_range": (0.0, 1.0)}),
                ("volume", "Volume per pocket (Å³)", 0, {}),
                ("score", "fpocket score per pocket", 3, {})):
            fig = bars_svg(list(zip(names, [p.get(key) for p in pockets], color)), title=title, digits=digits,
                           height=160, **extra)
            if fig:
                doc.add(f"<figure>{fig}</figure>")
        doc.add(f'<p class="small muted"><span class="swatch" style="background:{BAR_COLOR["ok"]}"></span>probably '
                f'druggable<span class="swatch" style="background:{BAR_COLOR["muted"]}"></span>other pockets; in order '
                'of druggability.</p>')
        rows = []
        for p in pockets:
            tag = ' <span class="tag ok">druggable</span>' if p.get("druggable") else ""
            rows.append("<tr>" + _td(_e(p.get("rank")), True) + _td(f"Pocket {_e(p.get('id'))}{tag}")
                        + _td(_num(p.get("druggability"), 3), True) + _td(_num(p.get("score"), 3), True)
                        + _td(_num(p.get("volume"), 0), True) + _td(_e(p.get("alpha_spheres")), True)
                        + _td(_num(p.get("hydrophobicity_score"), 1), True) + _td(_e(p.get("polarity_score")), True)
                        + _td(_e(p.get("charge_score")), True) + _td(_num(p.get("sasa_apolar"), 0), True)
                        + _td(_num(p.get("sasa_polar"), 0), True)
                        + _td(f'{len(p.get("residues") or [])}<div class="small muted">{_e(_pocket_residues(p))}</div>')
                        + "</tr>")
        doc.add(_table([("#", True), ("Pocket", False), ("Druggability", True), ("Score", True), ("Volume (Å³)", True),
                        ("Alpha spheres", True), ("Hydrophobicity", True), ("Polarity", True), ("Charge", True),
                        ("Apolar SASA (Å²)", True), ("Polar SASA (Å²)", True), ("Residues", False)], rows,
                       dense=True))
    doc.explain("pockets")
    doc.cite("fpocket", "schmidtke")
    doc.end()


ES_PARAMS = (("pdie", "Protein dielectric", ""), ("sdie", "Solvent dielectric", ""),
             ("ionic_strength", "Ionic strength", " M"), ("ion_radius", "Ion radius", " Å"),
             ("temperature", "Temperature", " K"), ("srad", "Probe radius", " Å"))


def _electrostatics(doc: _Doc, data: dict) -> None:
    """Potenziale elettrostatico di superficie (F7b, PDB2PQR + APBS): riepilogo, profilo per residuo, residui
    marcati, cariche, parametri del calcolo e la tabella completa."""
    info = _dict(data.get("electrostatics"))
    if not info:
        return
    s, charges, scale = _dict(info.get("summary")), _dict(info.get("charges")), _dict(info.get("scale"))
    residues = [r for r in info.get("residues") or [] if isinstance(r, dict)]
    threshold = s.get("threshold") if _isnum(s.get("threshold")) else None
    mv = scale.get("mv_per_unit") if _isnum(scale.get("mv_per_unit")) else None
    doc.section("electrostatics", "Electrostatic potential (APBS)")
    doc.add(f'<p class="small muted">From the computation {_e(info.get("job_id"))} of {_date(info.get("finished_at"))} '
            f'on the same structure: force field {_e(info.get("forcefield"))}, pH {_num(info.get("ph"), 1)}.</p>')
    for w in info.get("warnings") or []:
        doc.add(_note(_e(w), "warn"))
    doc.add('<div class="cards">',
            _card("Net charge", _signed(info.get("net_charge"), 2),
                  f"{_e(charges.get('positive'))} positive residues, {_e(charges.get('negative'))} negative"),
            _card("Surface potential", f"{_num(s.get('min'), 1)} … {_num(s.get('max'), 1)}",
                  f"kT/e · mean {_num(s.get('mean'), 2)} · {_e(s.get('residues'))} exposed residues"),
            _card("Marked residues", f"{_e(s.get('positive'))} + / {_e(s.get('negative'))} −",
                  f"|potential| &gt; {_num(threshold, 0)} kT/e"), "</div>")
    if residues:
        bound = max([abs(float(v)) for v in (s.get("min"), s.get("max"), threshold) if _isnum(v)] or [1.0])
        guides = [(0.0, "0")] + ([(float(threshold), f"+{_num(threshold, 0)}"), (-float(threshold), _num(-threshold, 0))]
                                 if threshold else [])
        fig = profile_svg(residues, [r.get("potential") for r in residues],
                          title="Surface potential per residue (kT/e)", y_range=(-bound * 1.05, bound * 1.05),
                          guides=guides, digits=1)
        if fig:
            doc.add(f"<figure>{fig}<figcaption>Mean over the exposed atoms; the line breaks on the buried residues. "
                    f"Gray lines: ±{_num(threshold, 0)} kT/e (marked residues beyond).</figcaption></figure>")
        marked = sorted((r for r in residues if _isnum(r.get("potential")) and threshold
                         and abs(r["potential"]) > threshold), key=lambda r: r["potential"])
        head = [("Residue", False), ("Charge", True), ("Potential (kT/e)", True), ("mV", True),
                ("Exposed atoms", True)]

        def row(r: dict) -> str:
            pot = r.get("potential")
            return ("<tr>" + _td(_e(_residue_label(r))) + _td(_signed(r.get("charge"), 2), True)
                    + _td(_num(pot, 2), True) + _td(_num(pot * mv, 0) if _isnum(pot) and mv else "—", True)
                    + _td(_e(r.get("exposed_atoms")), True) + "</tr>")

        if marked:
            table = _table(head, [row(r) for r in marked], dense=True)
            doc.add(f"<h3>Marked residues ({len(marked)})</h3>",
                    table if len(marked) <= 20 else _details(f"Show the {len(marked)} marked residues", table))
        doc.add(_details(f"All the residues ({len(residues)})", _table(head, [row(r) for r in residues], dense=True)))
    by_type = _dict(charges.get("by_type"))
    if by_type:
        doc.add('<p class="small">Charged residues by type: '
                + _e(", ".join(f"{k} {v}" for k, v in by_type.items())) + ".</p>")
    params = _dict(info.get("parameters"))
    grid, sampling = _dict(info.get("grid")), _dict(info.get("sampling"))
    rows = [(label, f"{_e(params.get(key))}{unit}") for key, label, unit in ES_PARAMS if params.get(key) is not None]
    if grid.get("dime"):
        rows.append(("APBS grid", f"{_e(' × '.join(str(v) for v in grid.get('dime') or []))}, spacing "
                                        f"{_e(' / '.join(_num(v, 2) for v in grid.get('spacing') or []))} Å"
                     + (" (reduced for memory)" if grid.get("coarsened") else "")))
    if sampling:
        rows.append(("Sampling", f"{_e(sampling.get('surface'))}, probe {_num(sampling.get('probe'), 1)} Å, "
                                      f"{_e(sampling.get('points_per_atom'))} points per atom"))
    if mv:
        rows.append(("Conversion", f"1 kT/e = {_num(mv, 2)} mV"))
    if rows:
        doc.add("<h3>Computation parameters</h3>", "<table><tbody>",
                *(f"<tr><th>{_e(k)}</th><td>{v}</td></tr>" for k, v in rows), "</tbody></table>")
    doc.explain("electrostatics")
    doc.cite("apbs", "pdb2pqr", "propka", "sasa")
    if info.get("forcefield") == "PARSE":
        doc.cite("sitkoff")
    doc.end()


def _residue_data(doc: _Doc, data: dict) -> None:
    """Appendice: tutti i dati per residuo del rapporto di qualità e del consenso, in un blocco richiudibile."""
    quality = _dict(data.get("quality"))
    residues = [r for r in quality.get("residues") or [] if isinstance(r, dict)]
    if not residues:
        return
    n = len(residues)
    cons = _dict(data.get("consensus"))
    per = _dict(cons.get("per_residue"))
    flags = per.get("flags") if len(per.get("flags") or []) == n else None
    values = _dict(per.get("values"))
    qmean = values.get("qmean") if len(values.get("qmean") or []) == n else None
    prosa = values.get("prosa") if len(values.get("prosa") or []) == n else None
    dis = _dict(cons.get("disorder"))
    disorder = dis.get("flags") if len(dis.get("flags") or []) == n else None
    pred = _dict(cons.get("predictor"))
    lddt = pred.get("lddt") if len(pred.get("lddt") or []) == n else None
    plddt_kind = _dict(quality.get("structure")).get("bfactor_kind") == "plddt"
    labels = {k: label for k, label, _r in consensus_mod.SIGNALS}
    head = [("Residue", False), ("DSSP", False), ("φ", True), ("ψ", True), ("Ramachandran", False), ("Clash", True),
            ("RSA", True), ("DOPE", True), ("pLDDT" if plddt_kind else "B-factor", True)]
    head += [("Local QMEAN", True)] if qmean else []
    head += [("ProSA (10-res.)", True)] if prosa else []
    head += [("Disorder", False)] if disorder else []
    head += [("Prediction lDDT", True)] if lddt else []
    head += [("Consensus", False)] if flags else []
    rows = []
    for i, r in enumerate(residues):
        cells = [_td(_e(_residue_label(r))), _td(_e(r.get("ss") or "—")), _td(_num(r.get("phi"), 0), True),
                 _td(_num(r.get("psi"), 0), True), _td(_e(_lookup(REGION_LABEL, r.get("rama"), r.get("rama") or "—"))),
                 _td(_e(r.get("clashes") or 0), True),
                 _td(_num(100 * r["rsa"], 0, "%") if _isnum(r.get("rsa")) else "—", True),
                 _td(_num(r.get("dope"), 3), True), _td(_num(r.get("bfactor"), 1), True)]
        if qmean:
            cells.append(_td(_num(qmean[i], 2), True))
        if prosa:
            cells.append(_td(_num(prosa[i], 2), True))
        if disorder:
            cells.append(_td("yes" if disorder[i] else ""))
        if lddt:
            cells.append(_td(_num(lddt[i], 2), True))
        if flags:
            f = flags[i] or []
            cells.append(_td(_e(", ".join(str(labels.get(k, k)) for k in f)) if f else ""))
        cls = ' class="flagged"' if flags and len(flags[i] or []) >= 2 else ""
        rows.append(f"<tr{cls}>" + "".join(cells) + "</tr>")
    doc.section("residue-data", "Data per residue", page_break=True)
    doc.add(f'<p class="small muted">{n} residues of the quality report; those flagged by at least 2 methods of the '
            'consensus are highlighted.</p>',
            _details(f"Full table ({n} residues)", _table(head, rows, dense=True)))
    doc.end()


def _warnings(doc: _Doc, data: dict) -> None:
    items: list[str] = []
    for w in [*(data.get("warnings") or []), *(((data.get("quality") or {}).get("warnings")) or [])]:
        if w and str(w) not in items:
            items.append(str(w))
    doc.section("warnings", "Warnings")
    if items:
        doc.add("<ul>", *(f"<li>{_e(w)}</li>" for w in items), "</ul>")
    else:
        doc.add('<p class="small muted">No warnings.</p>')
    doc.end()


def _legend_and_refs(doc: _Doc) -> None:
    doc.section("legend", "Legend of the metrics", page_break=True)
    doc.add('<dl class="legend">', *(f"<dt>{_e(LEGEND[k][0])}</dt><dd>{_e(LEGEND[k][1])}</dd>"
                                     for k in LEGEND if k in doc.legend), "</dl>")
    doc.end()
    doc.section("references", "References")
    doc.add('<ol class="refs">', *(f"<li>{_e(REFERENCES[k])}</li>" for k in REFERENCES if k in doc.refs), "</ol>")
    doc.end()


def render(data: dict) -> str:
    """Documento HTML completo del report.

    `data` (raccolto da services/reports.py; ogni testo è trattato come non fidato): kind ("model" | "loop" |
    "pipeline" | "quality" | "refine"), title, job_id, project, created_at, finished_at, generated_at, tools [(nome, versione)],
    model (file scelto), target {name, sequence (catene separate da '/'), chains}, structure (solo quality:
    report.structure), source (descrizione della struttura analizzata), templates [{id, code, chains, first, last,
    source, title, method, resolution, identity, coverage, predicted, plddt_mean, trim, trim_off}], search (pipeline:
    engine, identity, coverage, evalue, twilight), alignment (testo PIR), options (ModelOptions come dizionario), loop
    (source, start, end, models, level), pipeline (parametri della pipeline), models [{file, kind, dope, zdope, ga341,
    molpdf, grade, grade_score, best, chosen, failure}], quality (rapporto di engines/quality), consensus
    (domain/consensus.compute), warnings [testo], image_png (byte di un PNG già verificato con `decode_png`) o None,
    ligands (verifica di domain/ligands per il modello senza rapporto di qualità; altrimenti quella del rapporto).
    analysis (services/analysis.report_summary: job_id, finished_at, summary, hbonds, salt_bridges, disulfides,
    aromatic, interfaces, conservation) o None. pockets (services/structure_tools.pockets_summary) ed electrostatics
    (services/structure_tools.electrostatics_summary) o None: sezioni "Tasche" ed "Elettrostatica".
    complex (modelli a più catene, F5.3: chains, symmetry, template, assessment di domain/complexes.assess) o None.
    refine (solo kind "refine", F9.1: dal risultato del job di services/refine.py: label, protocol, openmm, added, input,
    energy, rmsd, quality {before, after}, comparison); con "refine" niente template, allineamento, parametri di
    MODELLER e tabella dei modelli.
    mutation (kind "mutate", F9.2: risultato del job di services/mutations.py: notation, assessment, sites, dope,
    energy, comparison, rmsd, protocol, caveat) e scan (kind "alascan": rows, skipped, summary, hotspots, selection,
    protocol, caveat, interface): sezioni "Mutagenesi in silico" e "Scansione di alanina"; la scansione non ha la
    sezione della qualità.
    prediction (F9.3, services/predict.prediction_summary: job_id, finished_at, predictor, label, origin, plddt, chain,
    sequence, accession, comparison, plausibility di domain/prediction.assess) o None.
    """
    doc = _Doc()
    kind = data.get("kind")
    _summary(doc, data)
    _target(doc, data)
    if kind == "refine":
        _refinement(doc, data)
        if (data.get("quality") or {}).get("dope"):
            doc.cite("modeller", "dope")
    elif kind in MUTATION_KINDS:  # mutagenesi e scansione di alanina (F9.2): niente template né allineamento
        _mutagenesis(doc, data)
        _scan(doc, data)
    elif kind != "quality":
        _templates(doc, data)
        _alignment(doc, data)
        _options(doc, data)
        _models(doc, data)
        doc.cite("modeller")
    elif (data.get("quality") or {}).get("dope"):
        doc.cite("modeller", "dope")
    if kind != "alascan":  # la scansione non ha un modello analizzato
        _quality(doc, data)
    _ligands(doc, data)
    _complex(doc, data)
    _structural(doc, data)
    _pockets(doc, data)
    _electrostatics(doc, data)
    _prediction(doc, data)
    _warnings(doc, data)
    _residue_data(doc, data)
    _legend_and_refs(doc)
    subject = data.get("title") or data.get("model") or ""
    title = ({"quality": "Quality report", "refine": "Refinement report", "mutate": "Mutagenesis report",
              "alascan": "Alanine scan report"}.get(str(kind), "Model report")
             + (f" · {subject}" if subject else ""))
    version = dict(data.get("tools") or []).get("MakPhi", "")
    footer = (f"<footer>Generated by MakPhi {_e(version)} on {_date(data.get('generated_at'))} from the files of job "
              f"{_e(data.get('job_id'))}. The Ramachandran regions and the clashscore are approximations: for a formal "
              "validation of the final model also use MolProbity, PROCHECK or QMEAN.</footer>")
    return ("<!DOCTYPE html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta "
            f"http-equiv=\"Content-Security-Policy\" content=\"{CSP}\"><meta name=\"viewport\" "
            "content=\"width=device-width, initial-scale=1\"><meta name=\"generator\" "
            f"content=\"MakPhi\"><title>{_e(title)}</title><style>{CSS}</style></head><body>"
            + _header(data, doc.toc) + "<main>" + doc.html() + "</main>" + footer + "</body></html>\n")
