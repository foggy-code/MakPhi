"""Controlli preventivi (F8a): prima di avviare un calcolo, che cosa lo farebbe fallire o renderebbe il risultato poco
affidabile, senza avviare nulla.

`PreflightService.run(kind, params, context)` riceve il tipo di calcolo e lo stesso corpo della rotta di avvio (già
validato con lo stesso modello Pydantic in api/compute.py) e restituisce gli esiti ordinati (errori, avvisi,
informazioni), la stima del tempo e, per la modellazione, la verifica di copertura di services/coverage.py (che
l'interfaccia mostra con CoverageAlerts). Le regole e le soglie stanno in domain/preflight.py; qui si raccolgono i
fatti: licenze e strumenti, libreria dei template, spazio libero, stato del servizio QMEAN, job attivi.

- **Stessa validazione dell'avvio:** i controlli che la rotta di avvio o l'handler fanno subito (opzioni di MODELLER,
  sequenza, template, PIR, sequenze della pipeline, sorgente della struttura, allineamento dell'analisi) sono le stesse
  funzioni, e un loro errore diventa un esito `error` con lo stesso codice e messaggio.
- **Nessun effetto:** niente job, niente download (un template assente e scaricabile è un'informazione), niente
  richieste remote salvo UniProt e InterPro per i domini (solo con l'accessione, in cache 7 giorni, come
  `/api/bio/coverage`) e lo stato del servizio QMEAN locale (rete interna, in cache 15 s).
- **Robustezza:** un fatto che non si riesce a leggere (file illeggibile, servizio che non risponde) diventa
  un'informazione "controllo non eseguito", mai un errore del server.
"""

from __future__ import annotations

import copy
import os
import shutil
from pathlib import Path
from typing import TYPE_CHECKING, Callable, Optional

from ..core.errors import AppError
from ..domain import complexes, disorder, mutations, plddt, report, sequences, structure
from ..domain import preflight as rules
from ..domain import reproducibility as repro
from ..engines import modeller, qmean_local, remote, search, tools
from ..engines import refine as refine_engine
from .analysis import AnalysisService
from .mutations import MutationService
from .compute import _apply_ligand_options, _record, _template_specs, complex_templates
from .coverage import CoverageService
from .pipeline import effective_parallel, is_cross
from .templates import normalize_id

if TYPE_CHECKING:
    from ..core.container import Core

KINDS = ("model", "loop", "align2d", "pipeline", "quality", "qmean", "search", "analysis",
         "rerun")  # rerun: riesecuzione da pacchetto (F9.4)
KINDS += ("mutate", "alascan")  # mutagenesi e scansione di alanina (F9.2)
KINDS += ("predict",)  # confronto con un predittore esterno (F9.3)


def disk_free(path: Path) -> Optional[int]:
    """Byte liberi sul disco di `path` (None se non si può leggere)."""
    try:
        return shutil.disk_usage(path).free
    except OSError:
        return None


def same_disk(a: Path, b: Path) -> bool:
    try:
        return os.stat(a).st_dev == os.stat(b).st_dev
    except OSError:
        return False


def _downloadable(template_id: str) -> Optional[str]:
    """Da dove il job scaricherebbe un template assente dalla libreria (come ComputeService._prepare_templates)."""
    tid = template_id.strip()
    if len(tid) == 4 and tid[0].isdigit():
        return "RCSB"
    if remote.parse_alphafold_id(tid):
        return "AlphaFold DB (EBI)"
    return None


class PreflightService:
    def __init__(self, core: "Core") -> None:
        self.core = core
        self.library = core.library
        self.settings = core.settings.get()

    # ------------------------------------------------------------------------------ ingresso
    def run(self, kind: str, params: dict, context: Optional[dict] = None) -> dict:
        if kind not in KINDS:
            raise AppError(f"Unknown computation type for the checks: {kind}.", code="preflight_kind")
        context = context or {}
        out: dict = {"checks": [], "estimate": None, "coverage": None}
        handler: Callable[[dict, dict, dict], None] = getattr(self, f"_{kind}")
        handler(params, context, out)
        checks = rules.ordered(out["checks"])
        counts = rules.counts(checks)
        return {"kind": kind, "ok": counts["error"] == 0, "counts": counts, "checks": checks,
                "estimate": out["estimate"], "coverage": out["coverage"]}

    @staticmethod
    def _guard(out: dict, what: str, fn: Callable[[], None]) -> None:
        """Esegue un controllo; un fatto illeggibile diventa un'informazione, non un errore del server."""
        try:
            fn()
        except (AppError, OSError, ValueError, KeyError) as exc:
            message = exc.message if isinstance(exc, AppError) else str(exc)
            out["checks"].append(rules.check("info", "check_skipped", f"Check not performed ({what}): {message}"))

    # ------------------------------------------------------------------------------ fatti comuni
    def _modeller(self, out: dict, *, required: bool = True, purpose: str = "the modeling") -> None:
        status = self.core.licenses.status()["modeller"]
        out["checks"] += rules.modeller_checks(status, required=required, purpose=purpose)

    def _optional_tools(self, out: dict, *, procheck: bool, prosa: bool) -> None:
        if not (procheck or prosa):
            return
        usable: dict[str, Optional[str]] = {"procheck": None, "prosa": None}
        if procheck and tools.find("procheck") is None:
            usable["procheck"] = "is not installed in this image."
        if prosa:
            st = self.core.licenses.prosa_status()
            if not st["installed"]:
                usable["prosa"] = "is not installed in this image."
            elif st.get("error"):
                usable["prosa"] = f"invalid license file ({st['error']})."
            elif not st["license"]:
                usable["prosa"] = "the license is missing (LicenseDB file)."
            elif not st["mac_ok"]:
                usable["prosa"] = (f"the license is for the network card {st['mac_required']}, the container has "
                                   f"{st['mac_current'] or 'an unknown MAC'} (start MakPhi with the launcher).")
        out["checks"] += rules.optional_tool_checks({"procheck": procheck, "prosa": prosa}, usable)

    def _queue(self, out: dict) -> None:
        out["checks"] += rules.queue_checks(self.core.jobs.count_active(), self.settings.effective_workers())

    def _disk(self, out: dict, data_need: int, scratch_need: int) -> None:
        paths = self.core.paths
        out["checks"] += rules.disk_checks(data_free=disk_free(paths.data), data_need=data_need,
                                           scratch_free=disk_free(paths.scratch), scratch_need=scratch_need,
                                           same_disk=same_disk(paths.data, paths.scratch))

    def _templates(self, out: dict, raw: list[dict]) -> tuple[list, list]:
        """Template scelti: validazione come la modellazione, presenza nella libreria e catene. Restituisce tutte le
        specifiche e quelle dei template presenti nella libreria con catene valide."""
        try:
            specs = _template_specs(raw)
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
            return [], []
        valid = []
        for spec in specs:
            try:
                in_library = self.library.exists(spec.id)
            except AppError:
                in_library = False
            out["checks"] += rules.template_availability(spec.id, in_library=in_library,
                                                         downloadable=_downloadable(spec.id))
            if not in_library:
                continue
            try:
                analysis = self.library.analyze(spec.id)
            except (AppError, OSError, ValueError) as exc:  # file illeggibile: la preparazione fallirebbe allo stesso modo
                out["checks"].append(rules.check("error", "template_unreadable",
                                                 f"The template {normalize_id(spec.id)} cannot be read: "
                                                 f"{getattr(exc, 'message', exc)}", template=normalize_id(spec.id)))
                continue
            available = [c["chain"] for c in analysis.get("chains") or []]
            missing = [c for c in spec.chains if c not in available]
            if missing:
                out["checks"].append(rules.check(
                    "error", "template_chain_missing",
                    f"The template {normalize_id(spec.id)} does not have the chain {', '.join(missing)} (available: "
                    f"{', '.join(available) or 'none'}).", template=normalize_id(spec.id)))
                continue
            valid.append(spec)
        return specs, valid

    def _trims(self, out: dict, specs: list, opts: modeller.ModelOptions) -> None:
        """Ritaglio pLDDT dei template predetti scelti (AlphaFold, ESMFold), calcolato come nella modellazione
        (`plddt.low_confidence`)."""
        trims = []
        for spec in specs:
            if not self.library.is_predicted(spec.id):
                continue
            tid = normalize_id(spec.id)
            model = structure.first_model(structure.load_structure(self.library.path(tid), tid))
            chains = spec.chains or [c["chain"] for c in structure.chain_summaries(model)][:1]
            if opts.plddt_trim:
                trim = plddt.low_confidence(model, chains, float(opts.plddt_min))
                rows = trim["rows"]
                kept = sum(1 for r in rows if r[5])
                empty = [c for c in chains if not any(r[0] == c and r[5] for r in rows)]
                ranges = ", ".join(f"{a}–{b}:{c}" if a != b else f"{a}:{c}" for a, b, c in plddt.removed_ranges(rows))
                trims.append({"template": tid, "chains": chains, "threshold": float(opts.plddt_min),
                              "total": len(rows), "kept": kept, "empty": empty, "ranges": ranges,
                              "predictor": self.library.predictor(tid)})
            else:
                values = [v for _c, _r, v in plddt.residues(model, chains)]
                trims.append({"template": tid, "chains": chains, "threshold": None, "total": len(values),
                              "low": sum(1 for v in values if v < plddt.DEFAULT_THRESHOLD),
                              "predictor": self.library.predictor(tid)})
        out["checks"] += rules.plddt_checks(trims)

    def _search_facts(self, engine: str, accession: str = "") -> dict:
        databases = self.core.compute.databases_dir
        facts = {"email": bool(self.settings.contact_email), "accession": accession}
        if engine == "local":
            facts.update(blastp=tools.find("blastp") is not None, pdbaa=search.local_database(databases) is not None)
        elif engine == "mmseqs":
            facts.update(mmseqs=tools.find("mmseqs") is not None,
                         mmseqs_db=search.mmseqs_database(databases) is not None,
                         mmseqs_index=search.mmseqs_local_index(databases) is not None)
        return facts

    # ------------------------------------------------------------------------------ modellazione
    def _model(self, p: dict, context: dict, out: dict) -> None:
        checks = out["checks"]
        opts: Optional[modeller.ModelOptions] = None
        try:
            opts = modeller.parse_options(p.get("options") or {})
        except (AppError, TypeError, ValueError) as exc:
            checks.append(rules.invalid(getattr(exc, "code", "invalid_options"), getattr(exc, "message", str(exc))))
        alignment = p.get("alignment") or None
        target = p.get("target") or {}
        residues, target_seq = 0, ""
        if p.get("complex"):
            # modalità Complesso (F5.3): stessa validazione della rotta di avvio (api/compute._complex); i tempi e lo
            # spazio contano tutte le catene, gli avvisi di copertura per catena non si calcolano
            try:
                parsed = complexes.parse_target(p["complex"])
                complex_templates(parsed, p.get("templates") or [])
                residues = sum(len(c.sequence) for c in parsed["chains"])
            except AppError as exc:
                checks.append(rules.invalid(exc.code, exc.message))
        elif alignment:
            residues, target_seq = self._pir(out, alignment, len(p.get("templates") or []))
        elif target.get("sequence"):
            try:
                record = _record(target, self.settings.max_sequence_length)
                residues, target_seq = len(record.sequence), record.sequence
            except AppError as exc:
                checks.append(rules.invalid(exc.code, exc.message))
        else:
            # come la rotta di avvio (api/compute.submit_model)
            checks.append(rules.invalid("bad_request", "Specify a target sequence or a PIR alignment."))
        chosen, specs = self._templates(out, p.get("templates") or [])
        if opts is not None and chosen:
            try:
                _apply_ligand_options(copy.deepcopy(chosen), opts)
            except AppError as exc:
                checks.append(rules.invalid(exc.code, exc.message))
        self._modeller(out)
        if opts is not None and specs:
            self._guard(out, "pLDDT trimming", lambda: self._trims(out, specs, opts))
        if residues and specs and target_seq:
            self._guard(out, "coverage and identity", lambda: self._coverage(
                out, target_seq=target_seq, alignment=alignment, specs=specs, context=context,
                plddt_min=opts.plddt_min if opts is not None and opts.plddt_trim else None))
        if context.get("search_job") and specs:
            self._guard(out, "template score", lambda: self._rank(out, str(context["search_job"]), specs,
                                                                           target_seq))
        quality_mode = p.get("quality") or "best"
        if quality_mode != "none" and p.get("extended_quality"):
            self._optional_tools(out, procheck=True, prosa=True)
        if opts is not None and residues:
            workers = self.settings.effective_workers()
            lanes = rules.modeling_lanes(opts.models, workers, opts.parallel)
            est = rules.modeling_seconds(residues, opts.models, opts.refinement, quality_mode,
                                         bool(p.get("extended_quality")), workers, lanes)
            detail = (f"{residues} residues, {opts.models} {'model' if opts.models == 1 else 'models'}"
                      + (f" built by {lanes} processes in parallel" if lanes > 1 else "")
                      + f", refinement {rules.REFINEMENT_LABEL.get(opts.refinement, opts.refinement)}, quality "
                      + {"best": "on the best one", "all": "on all models", "none": "not computed"}[quality_mode])
            out["estimate"] = rules.estimate(est, detail=detail)
            checks += rules.runtime_checks(out["estimate"], what="The modeling",
                                           process_seconds=rules.building_seconds(residues, opts.models,
                                                                                  opts.refinement, lanes),
                                           timeout_seconds=self.settings.job_timeout_minutes * 60)
            analysed = 0 if quality_mode == "none" else opts.models if quality_mode == "all" else 1
            self._disk(out, *rules.modeling_bytes(residues, opts.models, analysed))
            checks += rules.single_model_checks(opts.models)
            checks += rules.identical_models_checks(opts.models, opts.refinement)
        if p.get("qmean"):
            self._auto_qmean(out, None)
        self._queue(out)

    def _pir(self, out: dict, text: str, n_templates: int) -> tuple[int, str]:
        """PIR dell'utente: stessa validazione della modellazione (`validate_pir`, numero dei template)."""
        rep = sequences.validate_pir(text)
        if not rep["valid"]:
            out["checks"].append(rules.invalid("invalid_pir", "Invalid PIR alignment: " + " ".join(rep["errors"])))
            return 0, ""
        entries = sequences.parse_pir(text)
        found = sum(1 for e in entries if e.is_template)
        if n_templates and found != n_templates:
            out["checks"].append(rules.invalid("invalid_pir", f"The PIR contains {found} templates but {n_templates} "
                                                              "were selected."))
        target = next((e for e in entries if e.kind == "sequence"), None)
        letters = "".join(c for c in (target.sequence if target else "") if c.isalpha())
        if len(letters) > self.settings.max_sequence_length:
            out["checks"].append(rules.invalid("sequence_too_long", f"Sequence too long ({len(letters)} residues, "
                                                                    f"maximum {self.settings.max_sequence_length})."))
        return len(letters), target.sequence if target else ""

    def _coverage(self, out: dict, *, target_seq: str, alignment: Optional[str], specs: list, context: dict,
                  plddt_min: Optional[float]) -> None:
        """Copertura del bersaglio (disordine, domini) e identità dei template, con services/coverage.py."""
        accession = (context.get("accession") or "").strip() or None
        if accession:
            try:
                accession = remote.validate_uniprot_accession(accession)
            except AppError as exc:
                out["checks"].append(rules.check("info", "invalid_accession", f"Domains not evaluated: {exc.message}"))
                accession = None
        service = CoverageService(self.library)
        result = service.check(sequence="" if alignment else target_seq, accession=accession,
                               templates=[] if alignment else [{"id": s.id, "chains": s.chains} for s in specs],
                               alignment=alignment, plddt_min=plddt_min,
                               max_length=self.settings.max_sequence_length)
        out["coverage"] = result
        combined = result.get("combined")
        out["checks"] += rules.coverage_checks(combined)
        entries = [t for t in result.get("templates") or [] if not t.get("error")]
        if alignment and result.get("note"):  # bersaglio a più catene: identità sulle colonne del PIR
            parsed = sequences.parse_pir(alignment)
            target = next((e for e in parsed if e.kind == "sequence"), None)
            letters = sum(1 for c in target.sequence if c.isalpha()) if target else 0
            entries = []
            for e in parsed:
                if e.is_template and target is not None:
                    identity, cov = report.alignment_identity(target.sequence, e.sequence)
                    entries.append({"label": e.code, "identity": identity,
                                    "aligned": round((cov or 0) * letters / 100)})
        coverage = combined.get("coverage") if combined else None
        out["checks"] += rules.similarity_checks(
            [{"label": t["label"], "identity": t.get("identity"), "aligned": t.get("aligned")} for t in entries],
            coverage)

    def _rank(self, out: dict, job_id: str, specs: list, target_seq: str) -> None:
        """Punteggio dei template scelti nella ricerca indicata (se è una ricerca completata sulla stessa sequenza)."""
        job = self.core.jobs.get(job_id)
        result = job.get("result") if job.get("kind") == "search" and job.get("status") == "completed" else None
        if not isinstance(result, dict):
            return
        query = str((result.get("query") or {}).get("sequence") or "").upper()
        target = "".join(c for c in target_seq if c.isalpha()).upper()
        if target and query and query != target:
            return  # la ricerca era per un'altra sequenza: i suoi punteggi non valgono
        wanted = {(normalize_id(s.id), c) for s in specs for c in (s.chains or [""])}
        hits = [h for h in result.get("hits") or []
                if (str(h.get("pdb_id") or "").upper(), str(h.get("chain") or "")) in wanted]
        out["checks"] += rules.rank_checks(hits)

    def _align2d(self, p: dict, context: dict, out: dict) -> None:
        try:
            _record(p.get("target") or {}, self.settings.max_sequence_length)
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
        self._templates(out, p.get("templates") or [])  # align2d li scarica come la modellazione
        self._modeller(out, purpose="the alignment with MODELLER")
        self._queue(out)

    def _loop(self, p: dict, context: dict, out: dict) -> None:
        try:
            self.core.compute.resolve_structure(p.get("source") or {})
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
        length = int(p.get("end", 0)) - int(p.get("start", 0))
        if length < 1 or length > 30:  # come ComputeService.handle_loop
            out["checks"].append(rules.invalid("invalid_loop", "The loop must contain 2 to 31 residues."))
        self._modeller(out, purpose="the loop refinement")
        self._queue(out)

    # ------------------------------------------------------------------------------ pipeline
    def _pipeline(self, p: dict, context: dict, out: dict) -> None:
        checks = out["checks"]
        try:
            records = self.core.pipeline.validate(p)
        except (AppError, TypeError, ValueError) as exc:
            checks.append(rules.invalid(getattr(exc, "code", "invalid_options"), getattr(exc, "message", str(exc))))
            self._modeller(out, purpose="the pipeline")
            return
        opts = modeller.parse_options(p.get("options") or {})
        self._modeller(out, purpose="the pipeline")
        mode = p.get("template_mode") or "auto"
        engine = p.get("engine") or "rcsb"
        items = len(records)
        limit = self.settings.max_sequence_length
        too_long = [r.name for r in records if len(r.sequence) > limit]
        if too_long:
            checks.append(rules.check(
                "warning", "pipeline_too_long",
                f"{len(too_long)} {'sequence exceeds' if len(too_long) == 1 else 'sequences exceed'} {limit} residues "
                f"and will fail: {', '.join(too_long[:5])}"
                + ("…" if len(too_long) > 5 else "") + ".", "Split them into domains or remove them from the "
                                                            "multi-FASTA."))
        search_time = None
        parallel = effective_parallel(p, self.settings.effective_workers())
        if mode == "fixed":
            _all, specs = self._templates(out, p.get("templates") or [])
            if specs:
                self._guard(out, "pLDDT trimming", lambda: self._trims(out, specs, opts))
        elif engine == "alphafold":
            # accessione dall'intestazione FASTA di UniProt (sp|ACC|NOME), come l'esecuzione della pipeline
            without = sum(1 for r in records if not search.uniprot_from_name(r.name))
            checks += rules.pipeline_alphafold_checks(items, without)
            search_time = rules.mixed_search_time(
                [rules.SEARCH_SECONDS["alphafold_blast"]] * without + [rules.SEARCH_SECONDS["alphafold"]] *
                (items - without))
            checks += rules.pipeline_remote_checks(engine=engine, items=items, ncbi_searches=without, parallel=parallel)
        else:
            facts = self._search_facts(engine)
            checks += rules.search_checks(engine, facts)
            search_time = rules.search_time(engine, facts)
            checks += rules.pipeline_remote_checks(engine=engine, items=items,
                                                   ncbi_searches=items if engine == "ncbi" else 0, parallel=parallel)
        quality = bool(p.get("quality", True))
        extended = quality and bool(p.get("extended_quality"))
        if extended:
            self._optional_tools(out, procheck=True, prosa=True)
        mean = round(sum(len(r.sequence) for r in records) / max(1, items))
        # pipeline M × N: un modello per coppia sequenza × template (nessun limite sul numero di template)
        pairs = len(p.get("templates") or []) if is_cross(p) else 0
        if pairs:
            checks.append(rules.check(
                "info", "pipeline_pairs",
                f"{items} {'sequence' if items == 1 else 'sequences'} × {pairs} "
                f"{'template' if pairs == 1 else 'templates'} = {items * pairs} "
                f"{'model' if items * pairs == 1 else 'models'} to build, one per pair"
                + (", each with its own quality analysis" if quality else "")
                + "; the best of each sequence is the one with the lowest zDOPE."))
        out["estimate"] = rules.pipeline_estimate(items, residues=mean, models=opts.models,
                                                  refinement=opts.refinement, quality=quality, extended=extended,
                                                  search=search_time, parallel=parallel, templates=pairs)
        checks += rules.runtime_checks(out["estimate"], what="The pipeline",
                                       process_seconds=rules.building_seconds(max(len(r.sequence) for r in records),
                                                                              opts.models, opts.refinement),
                                       timeout_seconds=self.settings.job_timeout_minutes * 60)
        per_item = [rules.modeling_bytes(len(r.sequence), opts.models, 1 if quality else 0) for r in records]
        if pairs:  # un elemento per coppia: N per sequenza
            per_item = [item for item in per_item for _k in range(pairs)]
        largest = sorted((s for _r, s in per_item), reverse=True)[:parallel]
        self._disk(out, sum(r for r, _s in per_item), sum(largest))
        checks += rules.identical_models_checks(opts.models, opts.refinement)
        self._guard(out, "disorder of the sequences", lambda: self._pipeline_disorder(out, records))
        if p.get("qmean"):
            # M × N: il migliore di ogni sequenza, come senza coppie, oppure tutte le coppie
            self._auto_qmean(out, items, items * pairs if pairs and p.get("qmean_scope") == "all" else None)
        self._queue(out)

    def _auto_qmean(self, out: dict, sequences: Optional[int], every: Optional[int] = None) -> None:
        """QMEAN automatico (services/autoqmean.py): un job `qmean` per modello migliore (o per ogni coppia, `every`
        modelli), accodato a calcolo finito. `sequences`: sequenze della pipeline, None per la modellazione."""
        if every:
            what = (f"When the pipeline is completed, QMEAN will start on its own on all models (up to {every} "
                    f"{'computation' if every == 1 else 'computations'}, the best of each sequence first)")
        elif sequences is None:
            what = "When the modeling is completed, QMEAN will start on its own on the best model"
        else:
            what = ("When the pipeline is completed, QMEAN will start on its own on the best model of each sequence "
                    f"(up to {sequences} {'computation' if sequences == 1 else 'computations'})")
        out["checks"].append(rules.check(
            "info", "qmean_auto", what + ": local computations run one at a time, after the main computation."))
        self._guard(out, "QMEAN", lambda: self._qmean_route(out, {}))

    @staticmethod
    def _pipeline_disorder(out: dict, records: list) -> None:
        names, analysed, residues = [], 0, 0
        for r in records:
            if residues + len(r.sequence) > rules.PIPELINE_DISORDER_MAX_RESIDUES:
                break
            residues += len(r.sequence)
            analysed += 1
            _scores, mask = disorder.residue_mask(r.sequence)
            if any(mask):
                names.append(r.name)
        out["checks"] += rules.pipeline_disorder_checks(names, analysed, len(records))

    # ------------------------------------------------------------------------------ qualità e QMEAN
    def _quality(self, p: dict, context: dict, out: dict) -> None:
        try:
            self.core.compute.resolve_structure(p.get("source") or {})
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
        if p.get("dope", True):
            self._modeller(out, required=False)
        self._optional_tools(out, procheck=bool(p.get("procheck", True)), prosa=bool(p.get("prosa", True)))
        self._queue(out)

    def _qmean(self, p: dict, context: dict, out: dict) -> None:
        try:
            self.core.compute.resolve_structure(p.get("source") or {})
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
        self._qmean_route(out, p)

    def _qmean_route(self, out: dict, p: dict) -> None:
        """Dove calcolare QMEAN (locale o SWISS-MODEL, con il fallback); anche per il QMEAN automatico di modellazione
        e pipeline, con `p` vuoto: valgono le Impostazioni."""
        settings = self.settings
        mode = p.get("mode") or settings.qmean_mode
        mode = "local" if mode == "auto" else mode  # richieste della versione precedente, come handle_qmean
        fallback = settings.qmean_fallback_remote if p.get("fallback") is None else bool(p.get("fallback"))
        status, problem = None, None
        if mode == "local":
            status = qmean_local.status(p.get("database") or settings.qmean_uniclust)
            uniclust = status.get("uniclust") or {}
            if uniclust.get("valid"):
                problem = qmean_local.memory_problem(uniclust, status.get("memory"))
        out["checks"] += rules.qmean_checks(mode=mode, status=status, memory_problem=problem, fallback=fallback,
                                            remote_consent=settings.qmean_remote, email=bool(settings.contact_email))

    # ------------------------------------------------------------------------------ ricerca e analisi
    def _search(self, p: dict, context: dict, out: dict) -> None:
        try:
            _record(p.get("query") or {}, self.settings.max_sequence_length)
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
        engine = p.get("engine") or "rcsb"
        accession = str(p.get("uniprot") or "").strip() if engine == "alphafold" else ""
        if accession:
            try:
                accession = remote.validate_uniprot_accession(accession)
            except AppError as exc:
                out["checks"].append(rules.invalid(exc.code, exc.message))
                accession = ""
        facts = self._search_facts(engine, accession)
        out["checks"] += rules.search_checks(engine, facts)
        low, high = rules.search_time(engine, facts)
        out["estimate"] = rules.estimate((low + high) / 2, low, high, detail=search.ENGINES.get(engine, engine),
                                         basis=rules.SEARCH_BASIS)

    def _analysis(self, p: dict, context: dict, out: dict) -> None:
        try:
            AnalysisService(self.core.jobs, self.core.compute).validate(p)
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))

    # ------------------------------------------------------------------------------ riesecuzione (F9.4)
    def _rerun(self, p: dict, context: dict, out: dict) -> None:
        """Riesecuzione di un pacchetto caricato (services/reproducibility.py): esiti del pacchetto (tipo non
        rieseguibile, parametri non validi, versioni diverse, input remoti), licenze e strumenti del calcolo, durata del
        calcolo originale, spazio, coda."""
        try:
            facts = self.core.repro.preflight_facts(str(p.get("package_id") or ""))
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message, "Upload the package again."))
            return
        out["checks"] += [rules.check(c["level"], c["code"], c["message"]) for c in facts["checks"]]
        needs = facts["needs"]
        if needs["modeller"]:
            self._modeller(out, required=needs["modeller_required"], purpose=f"the rerun ({facts['label']})")
        self._optional_tools(out, procheck=needs["procheck"], prosa=needs["prosa"])
        missing = tools.missing_message(needs["tools"], f"The rerun ({facts['label']})")
        if missing:
            out["checks"].append(rules.check("error", "rerun_tool_unavailable", missing))
        if facts["duration"] is not None:  # date al secondo: un calcolo breve può durare "0 s"
            seconds = float(facts["duration"])
            out["estimate"] = rules.estimate(max(1.0, seconds), detail="like the original computation",
                                             basis=repro.RERUN_BASIS)
            out["checks"] += rules.runtime_checks(
                out["estimate"], what="The rerun",
                process_seconds=seconds if facts["kind"] in ("model", "loop") else None,
                timeout_seconds=self.settings.job_timeout_minutes * 60)
        self._disk(out, facts["data_bytes"], facts["scratch_bytes"])
        self._queue(out)

    # ------------------------------------------------------------------------------ mutagenesi (F9.2)
    def _mutation_context(self, out: dict, p: dict, sites: list[tuple[str, str]]) -> Optional[int]:
        """Residui della struttura, ligandi e interruzioni vicino ai siti (come gli avvisi del job)."""
        service = MutationService(self.core.jobs, self.core.compute)
        _path, _label, model, _n = service._structure(p.get("source") or {})
        _text, info = mutations.modeller_input(model)
        near = set(mutations.neighbourhood(model, sites, mutations.RADIUS))
        breaks = [f"{mutations.chain_name(b['chain'])}{b['after']}/{b['before']}" for b in info["breaks"]
                  if (b["chain"], b["after"]) in near or (b["chain"], b["before"]) in near]
        out["checks"] += rules.mutation_context_checks(
            mutations.neighbourhood_hetero(model, sites, mutations.LOCAL_RADIUS), breaks)
        return info["residues_count"]

    def _sites_context(self, out: dict, p: dict, muts: list) -> Optional[int]:
        """Contesto dei siti validati (nessuno: None); un fatto illeggibile è un'informazione, come gli altri."""
        if not muts:
            return None
        holder: dict = {}
        self._guard(out, "context of the residues", lambda: holder.update(
            residues=self._mutation_context(out, p, [(m.chain, m.resnum) for m in muts])))
        return holder.get("residues")

    def _mutation_common(self, out: dict, p: dict, process: Optional[float]) -> None:
        energy = bool(p.get("energy"))
        self._modeller(out, purpose="the mutagenesis")
        out["checks"] += rules.mutation_energy_checks(energy, refine_engine.missing() if energy else None)
        if out["estimate"] is not None:
            out["checks"] += rules.runtime_checks(out["estimate"], what="The computation", process_seconds=process,
                                                  timeout_seconds=self.settings.job_timeout_minutes * 60)
        self._queue(out)

    def _mutate(self, p: dict, context: dict, out: dict) -> None:
        try:
            muts = MutationService(self.core.jobs, self.core.compute).validate_mutate(p)
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
            muts = []
        energy = bool(p.get("energy"))
        residues = self._sites_context(out, p, muts)
        process = None
        if residues:
            out["estimate"] = rules.mutation_estimate(residues, energy=energy, mutations=len(muts))
            process = rules.mutation_site_seconds(residues) - rules.T_MUTATION_INDICATORS_RESIDUE * residues
            self._disk(out, *rules.mutation_bytes(residues, energy=energy))
        self._mutation_common(out, p, process)

    def _alascan(self, p: dict, context: dict, out: dict) -> None:
        muts: list = []
        try:
            muts, skipped, _selection = MutationService(self.core.jobs, self.core.compute).validate_scan(p)
            out["checks"] += rules.scan_skipped_checks(skipped)
        except AppError as exc:
            out["checks"].append(rules.invalid(exc.code, exc.message))
        energy = bool(p.get("energy"))
        residues = self._sites_context(out, p, muts)
        process = None
        if residues:
            out["estimate"] = rules.scan_estimate(residues, len(muts), energy=energy,
                                                  lanes=self.settings.effective_workers())
            process = rules.mutation_site_seconds(residues) - rules.T_MUTATION_INDICATORS_RESIDUE * residues
            self._disk(out, *rules.mutation_bytes(residues, sites=len(muts), energy=energy, quality=False))
        self._mutation_common(out, p, process)

    # ------------------------------------------------------------------------------ predizione esterna (F9.3)
    def _predict(self, p: dict, context: dict, out: dict) -> None:
        """Consenso all'invio (con la stessa validazione della rotta, salvo il consenso, che è un esito proprio),
        lunghezza e alfabeto per ESMFold, accessione per AlphaFold DB, rete o cache, tempo e spazio. Nessuna richiesta
        remota: la cache delle predizioni si legge dal disco."""
        from .predict import PredictService  # services/predict importa services/compute come questo modulo

        checks = out["checks"]
        settings = self.settings
        predictor = p.get("predictor") or "esmfold"
        try:
            req = PredictService(self.core.jobs, self.core.compute).request(p, settings, require_consent=False)
        except AppError as exc:
            checks.append(rules.invalid(exc.code, exc.message))
            req = None
        length = len((req or {}).get("sequence") or "")
        cached = None
        if req and predictor == "esmfold":
            hit = remote.esmfold_cached(req["sequence"], req["service"])
            cached = str(hit.get("received") or "?") if hit else None
        in_library = False
        if req and req.get("accession"):
            try:
                in_library = self.library.exists(req["accession"] if req["accession"].startswith("AF-")
                                                 else f"AF-{req['accession']}-F1")
            except AppError:
                in_library = False
        checks += rules.predict_checks(predictor=predictor, consent=settings.esmfold_remote,
                                       service=(req or {}).get("service"), length=length, cached=cached,
                                       compare=bool(p.get("source")), accession=(req or {}).get("accession"),
                                       in_library=in_library)
        if req and predictor == "esmfold":
            checks += rules.predict_sequence_checks(origin=req.get("sequence_origin"), warning=req.get("sequence_warning"),
                                                    gaps=len(req.get("gaps") or []), length=length)
        if req:
            out["estimate"] = rules.predict_estimate(predictor, cached=bool(cached or in_library),
                                                     compare=bool(p.get("source")), length=length)
            checks += rules.runtime_checks(out["estimate"], what="The comparison with the prediction"
                                           if p.get("source") else "The prediction")
            need = rules.predict_bytes(length)
            self._disk(out, need, need)
        self._queue(out)
