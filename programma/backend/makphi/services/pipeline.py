"""Pipeline batch: da un multi-FASTA a modelli validati, un elemento per sequenza.

Con template fissi e `fixed_combination` "each" (pipeline M × N, `is_cross`) ogni sequenza si modella su ogni template,
uno alla volta: un elemento per coppia, `idx` = sequenza × N + template (`pair_of`), nome `<sequenza>__<template>`
(cartella `items/<idx>_<sequenza>__<template>/`). Senza colonne nuove: sequenza e template si ricavano dalla posizione.
Quando tutte le coppie di una sequenza sono concluse, il modello con lo zDOPE più basso diventa il migliore della
sequenza (`metrics.best_in_sequence`, `_close_sequences`). L'analisi di qualità, se richiesta, si fa su ogni coppia
(il modello migliore per DOPE fra quelli di MODELLER della coppia, come nella pipeline normale).

Ogni elemento è una riga di `pipeline_items` (interrogabile con paginazione e ordinamento lato
server); il job padre esegue gli elementi in parallelo con un pool dedicato e aggiorna il progresso.

Ripresa: una pipeline fallita, annullata o interrotta dal riavvio, oppure completata con elementi falliti,
si riprende (`resume`) rimettendo in attesa solo gli elementi non conclusi (o solo i falliti); quelli
completati restano come sono, con i loro file già salvati, e l'esecuzione elabora soltanto gli elementi in
attesa. Un elemento diventa 'completed' solo dopo che i suoi file sono arrivati nella cartella definitiva.

Tempo residuo (`eta`): mediana della durata degli elementi conclusi nell'esecuzione corrente × elementi
rimanenti / parallelismo effettivo (core/eta.py). Ogni cambiamento di un elemento viene pubblicato sulle
notifiche del JobManager, così la tabella dell'interfaccia si aggiorna dal flusso SSE dell'elenco dei job.
"""

from __future__ import annotations

import csv
import io
import sqlite3
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Callable, Optional

from ..core import cache
from ..core import eta as eta_estimate
from ..core.db import Database, encode_json, now_iso
from ..core.errors import AppError, Conflict, NotFound
from ..core.events import ITEM
from ..core.jobs import REQUEUABLE, JobCancelled, JobContext, JobManager, requeue_error
from ..core.storage import remove_tree, safe_join
from ..domain import fileformats, legacy, ligands, sequences, template_rank
from ..domain.report import alignment_identity
from ..domain.sequences import SeqRecord
from ..engines import quality, search
from .compute import ComputeService, PreparedTemplates, check_length, model_remarks

# Scelta dei template: "auto" = il migliore della ricerca, "fixed" = scelti dall'utente, "multi" = fino a
# `max_templates` template complementari della ricerca (domain/template_rank.select_complementary)
TEMPLATE_MODES = ("auto", "fixed", "multi")
# Uso dei template fissi: "combined" = un modello per sequenza con tutti i template insieme; "each" = un modello per
# ogni coppia sequenza × template (M × N elementi, vedi `is_cross`)
FIXED_COMBINATIONS = ("combined", "each")
PAIR_SEP = "__"  # nome dell'elemento di una coppia: <sequenza>__<template> (nomi sanificati: mai "__" al loro interno)
TERMINAL_ITEM = {"completed", "failed", "cancelled", "filtered"}
# Elementi che una ripresa rielabora, per ambito: "incomplete" = tutto ciò che non è completato o filtrato
# (falliti, annullati, interrotti, in corso o in attesa); "failed" = solo i falliti.
RESUME_WHERE = {
    "incomplete": "status NOT IN ('completed','filtered')",
    "failed": "status='failed'",
}
# Sequenze per pipeline: abbastanza per un lavoro da server (es. 50.000 sequenze × 6 template), con margine; le stesse
# che si leggono da un file
MAX_SEQUENCES = fileformats.MAX_RECORDS
# Elementi elaborati insieme da una pipeline: il tetto vero sono i job di calcolo in parallelo delle Impostazioni
MAX_PARALLEL = 256
# Output dei programmi esterni di un elemento, nella sua cartella (JobContext.sub, output_log)
ITEM_OUTPUT_LOG = "programs.log"
# Pipeline di cui si tengono in memoria i parametri (`_params`)
PARAMS_CACHE_SIZE = 32
RESUME_LABEL = {"incomplete": "unfinished items", "failed": "failed only"}
# Stati da cui si riprende una pipeline: anche completata, se ha elementi falliti da riprovare (un errore
# temporaneo di rete o di RCSB non obbliga a rilanciare tutte le sequenze).
RESUMABLE = REQUEUABLE | {"completed"}
# Un elemento rimesso in attesa torna com'era appena creato (nome e sequenza restano).
RESET_ITEM = ("status='pending', stage='', template=NULL, template_source=NULL, identity=NULL, coverage=NULL, "
              "evalue=NULL, twilight=0, best_model=NULL, dope=NULL, ga341=NULL, grade=NULL, grade_score=NULL, "
              "rama_favored=NULL, clashscore=NULL, metrics='{}', error=NULL, started_at=NULL, finished_at=NULL")
# Stati con cui un elemento conta come elaborato nel progresso (anche un fallimento è un esito).
PROCESSED_ITEM = ("completed", "filtered", "failed")
# Elementi che l'esecuzione in corso deve ancora concludere: in attesa o in lavorazione.
OPEN_ITEM = ("pending", "running", "searching", "modeling")
ETA_SAMPLES = 1000  # elementi conclusi più recenti da cui si stima la durata tipica (tempo residuo)
PAIRS_LISTED = 1000  # M × N: oltre queste sequenze le pagine degli elementi non ne elencano i nomi (filtro per nome)
FASTA_SHOWN = 20_000  # caratteri del FASTA nelle risposte dell'API sul job (`public_job`)
SORTABLE = {"idx", "name", "status", "identity", "coverage", "dope", "ga341", "grade_score", "rama_favored",
            "clashscore", "template"}
ITEM_COLUMNS = ("idx, name, length(sequence) AS length, status, stage, template, template_source, identity, "
                "coverage, evalue, twilight, best_model, dope, ga341, grade, grade_score, rama_favored, clashscore, "
                "metrics, error, started_at, finished_at")


class PipelineService:
    def __init__(self, db: Database, jobs: JobManager, compute: ComputeService) -> None:
        self.db = db
        self.jobs = jobs
        self.compute = compute
        self._params_cache: dict[str, dict] = {}
        self._params_lock = threading.Lock()
        jobs.register("pipeline", self.handle, eta=self.eta)

    # ------------------------------------------------------------------------------ sottomissione
    def submit(self, params: dict, project_id: Optional[str]) -> dict:
        records = self.validate(params)
        from ..engines import modeller

        # modalità di MODELLER scritta nei parametri: una ripresa costruisce gli elementi rimanenti come i primi
        # anche se il predefinito cambia (`options_for_run`)
        raw = params.get("options") or {}
        options = {**raw, "parallel": modeller.parse_options(raw).parallel}
        stored = {**params, "options": options,
                  "sequences": [{"name": r.name, "length": len(r.sequence)} for r in records]}
        if is_cross(params):
            # M × N: elemento idx = sequenza × N + template (`pair_of`), in ordine di sequenza
            labels = template_labels(params.get("templates") or [])
            stored["template_labels"] = labels
            rows = [(r.name + PAIR_SEP + label, r.sequence) for r in records for label in labels]
            title = params.get("name") or f"Pipeline of {_seqs(len(records))} × {_tpls(len(labels))}"
        else:
            rows = [(r.name, r.sequence) for r in records]
            title = params.get("name") or f"Pipeline of {_seqs(len(records))}"

        def prepare(job_id: str, _workdir: Path) -> None:
            self.db.executemany(
                "INSERT INTO pipeline_items(job_id, idx, name, sequence, status) VALUES (?,?,?,?, 'pending')",
                [(job_id, i, name, seq) for i, (name, seq) in enumerate(rows)])

        return self.jobs.submit("pipeline", stored, project_id=project_id, title=title, prepare=prepare)

    def validate(self, params: dict) -> list[SeqRecord]:
        """Controlli della sottomissione, prima della coda (anche per i controlli preventivi, services/preflight.py):
        sequenze, opzioni di modellazione e modalità dei template. Restituisce le sequenze con i nomi unici."""
        records = self._records(params)
        opts = params.get("options") or {}
        from ..engines import modeller

        parsed = modeller.parse_options(opts)  # validazione anticipata
        mode = params.get("template_mode", "auto")
        if mode not in TEMPLATE_MODES:
            raise AppError(f"Unknown template mode: '{mode}' (allowed: {', '.join(TEMPLATE_MODES)}).",
                           code="unknown_template_mode")
        if mode == "fixed" and not params.get("templates"):
            raise AppError("In 'fixed template' mode select at least one template.", code="bad_request")
        combination = params.get("fixed_combination") or "combined"
        if combination not in FIXED_COMBINATIONS:
            raise AppError(f"Unknown template usage: '{combination}' (allowed: {', '.join(FIXED_COMBINATIONS)}).",
                           code="unknown_template_combination")
        if is_cross(params):
            seen: set[tuple] = set()
            for t in params.get("templates") or []:
                key = (str(t.get("id") or "").upper(), tuple(sorted(str(c) for c in t.get("chains") or [])))
                if key in seen:
                    raise AppError(f"The template {t.get('id')} is selected more than once with the same chains: each "
                                   "template gives one model per sequence, two identical ones would give the same "
                                   "model.",
                                   code="duplicate_template")
                seen.add(key)
        if mode == "multi":
            max_templates(params)  # errore subito, prima della coda
        if mode != "fixed" and parsed.ligands:
            # i template della ricerca non si conoscono prima: vale solo la scelta predefinita dei ligandi (hetatm)
            raise AppError("With the automatic template search you cannot choose individual ligands: use the "
                           "hetatm option (metals, cofactors and ligands, additives excluded) or a fixed "
                           "template.", code="invalid_ligand")
        return records

    # ------------------------------------------------------------------------------ ripresa
    def resume(self, job_id: str, scope: str = "incomplete") -> dict:
        """Riprende una pipeline terminata rielaborando solo gli elementi dell'ambito scelto.

        Si riprendono le pipeline fallite o annullate e quelle completate con elementi falliti. Nell'ambito
        rientrano anche gli elementi completati il cui modello manca nei risultati definitivi (salvataggio
        mai riuscito, con una versione che segnava l'elemento completato prima di spostarne i file).
        Gli elementi scelti tornano in attesa, azzerati, e i loro file già salvati vengono eliminati
        (dopo il passaggio atomico a 'queued', così due richieste concorrenti non si sovrappongono).
        """
        where = RESUME_WHERE.get(scope)
        if where is None:
            raise AppError(f"Unknown resume scope: '{scope}' (allowed: {', '.join(RESUME_WHERE)}).",
                           code="unknown_resume_scope")
        job = self.jobs.get(job_id, include_result=False)
        if job["kind"] != "pipeline":
            raise AppError(f"Resuming is not supported for jobs of type '{job['kind']}': only pipelines can be "
                           "resumed.", code="resume_unsupported")
        blocked = requeue_error(job, RESUMABLE)
        if blocked is not None:
            raise blocked
        # un file per elemento completato, solo qui (non a ogni lettura dello stato del job)
        lost = len(self._missing_models(job_id, self.jobs.workdir(job_id)))

        def count(current: dict) -> int:
            """Elementi da rielaborare; rifiuta la ripresa se non ce ne sono (ripetuto sotto il lock del gestore)."""
            n = lost + int(self.db.scalar(f"SELECT COUNT(*) FROM pipeline_items WHERE job_id=? AND {where}",
                                          (job_id,)))
            if n:
                return n
            if current["status"] == "completed":
                raise Conflict("The job is already completed: there are no failed sequences to retry.")
            raise Conflict("No failed items to retry." if scope == "failed" else
                           "No items to resume: all sequences are already finished.")

        todo = count(job)

        def prepare(_job_id: str, final_dir: Path) -> None:
            # rilevati di nuovo dopo il passaggio a 'queued': nessuna esecuzione li sta cambiando
            missing = self._missing_models(job_id, final_dir)
            with self.db.transaction() as conn:
                rows = [dict(r) for r in conn.execute(f"SELECT idx, name FROM pipeline_items WHERE job_id=? "
                                                      f"AND {where}", (job_id,)).fetchall()]
                conn.execute(f"UPDATE pipeline_items SET {RESET_ITEM} WHERE job_id=? AND {where}", (job_id,))
                conn.executemany(f"UPDATE pipeline_items SET {RESET_ITEM} WHERE job_id=? AND idx=? "
                                 "AND status='completed'", [(job_id, r["idx"]) for r in missing])
            self.jobs.events.publish(job_id, ITEM)  # più elementi insieme: la tabella si ricarica
            # niente file vecchi accanto a quelli nuovi: la cartella dell'elemento riparte vuota
            for row in rows + missing:
                remove_tree(safe_join(final_dir, "items", f"{row['idx']:04d}_{row['name']}"))

        detail = RESUME_LABEL[scope]
        if lost:
            detail += f"; {lost} completed but without the model file"
        return self.jobs.requeue(job_id, prepare=prepare, statuses=RESUMABLE, check=count,
                                 note=f"{(_models if is_cross(self._params(job_id)) else _seqs)(todo)} to be "
                                      f"reprocessed ({detail})")

    def _missing_models(self, job_id: str, final_dir: Path) -> list[dict]:
        """Elementi completati il cui modello non è nella cartella definitiva del job."""
        rows = self.db.query("SELECT idx, name, best_model FROM pipeline_items WHERE job_id=? AND status='completed' "
                             "ORDER BY idx", (job_id,))
        return [{"idx": r["idx"], "name": r["name"]} for r in rows if not _saved(final_dir, r["best_model"])]

    def resume_state(self, job: dict) -> dict:
        """Indicazione per l'interfaccia: la pipeline si può riprendere, e con quali elementi.

        Costa una sola query aggregata sulla chiave primaria, e solo per pipeline terminate (fallite,
        annullate o completate: queste ultime si riprendono se hanno elementi falliti).
        """
        if job.get("kind") != "pipeline" or requeue_error(job, RESUMABLE) is not None:
            return {"resumable": False, "resumable_items": None}
        row = self.db.query_one(
            f"SELECT COUNT(*) AS total, COALESCE(SUM({RESUME_WHERE['incomplete']}), 0) AS incomplete, "
            f"COALESCE(SUM({RESUME_WHERE['failed']}), 0) AS failed FROM pipeline_items WHERE job_id=?", (job["id"],))
        counts = {k: int(row[k]) for k in ("total", "incomplete", "failed")} if row else \
            {"total": 0, "incomplete": 0, "failed": 0}
        return {"resumable": counts["incomplete"] > 0, "resumable_items": counts}

    # ------------------------------------------------------------------------------ tempo residuo
    def eta(self, job: dict, now: datetime) -> Optional[int]:
        """Secondi rimanenti di una pipeline in esecuzione (core/eta.pipeline_eta); None se non stimabile.

        Contano solo gli elementi conclusi (completati, filtrati o falliti: anche un fallimento occupa una
        corsia) nell'esecuzione corrente, cioè avviati dopo il suo inizio (`started_at` del job, riscritto a
        ogni ripresa): dopo una ripresa gli elementi conclusi in precedenza, con durate di un'altra sessione,
        restano fuori. Rimanenti = in attesa o in lavorazione; per questi ultimi si toglie il tempo già speso.
        Durata tipica dagli ultimi ETA_SAMPLES elementi conclusi: con centinaia di migliaia di elementi leggerli tutti a
        ogni elenco dei job costerebbe secondi. Query sull'indice degli elementi per stato, solo per pipeline in
        esecuzione.
        """
        started = job.get("started_at")
        if not started:
            return None
        open_marks, done_marks = ",".join("?" * len(OPEN_ITEM)), ",".join("?" * len(PROCESSED_ITEM))
        remaining = int(self.db.scalar(
            f"SELECT COUNT(*) FROM pipeline_items WHERE job_id=? AND status IN ({open_marks})", (job["id"], *OPEN_ITEM)))
        running = [eta_estimate.seconds_between(r["started_at"], now) for r in self.db.query(
            f"SELECT started_at FROM pipeline_items WHERE job_id=? AND status IN ({open_marks}) AND status<>'pending'",
            (job["id"], *OPEN_ITEM))]
        durations = [eta_estimate.seconds_between(r["started_at"], r["finished_at"]) for r in self.db.query(
            f"SELECT started_at, finished_at FROM pipeline_items WHERE job_id=? AND status IN ({done_marks}) AND "
            "started_at >= ? ORDER BY finished_at DESC LIMIT ?", (job["id"], *PROCESSED_ITEM, started, ETA_SAMPLES))]
        parallel = effective_parallel(self._params(job["id"]), self.jobs.settings_provider().effective_workers())
        return eta_estimate.pipeline_eta(durations, remaining, parallel, running)

    @staticmethod
    def _records(params: dict) -> list[SeqRecord]:
        raw = params.get("fasta") or ""
        records = sequences.parse_fasta(raw) if raw.strip() else [
            SeqRecord(s.get("name", f"seq{i + 1}"), s.get("sequence", "")) for i, s in enumerate(params.get("records") or [])]
        if not records:
            raise AppError("No sequence provided to the pipeline.", code="bad_request")
        if len(records) > MAX_SEQUENCES:
            raise AppError(f"At most {MAX_SEQUENCES:,} sequences per pipeline ({len(records):,} "
                           "received).",
                           code="too_many_sequences")
        # nomi unici, anche quelli generati: "x", "x", "x_2" → "x", "x_2", "x_2_2" (nell'archivio ZIP i file di un
        # elemento prendono il suo nome)
        used: set[str] = set()
        counters: dict[str, int] = {}
        out = []
        for i, r in enumerate(records):
            seq, _ = sequences.validate_sequence(r.sequence, "protein", r.name or f"sequence {i + 1}")
            base = name = sequences.sanitize_code(r.name, default=f"seq{i + 1}")
            n = counters.get(base, 1)
            while name in used:
                n += 1
                name = f"{base}_{n}"
            counters[base] = n
            used.add(name)
            out.append(SeqRecord(name, seq))
        return out

    # ------------------------------------------------------------------------------ esecuzione
    def handle(self, ctx: JobContext, p: dict) -> dict:
        # Solo gli elementi in attesa: in una ripresa gli altri sono già conclusi (o esclusi dall'ambito
        # scelto) e restano come sono. Una pipeline nuova ha tutti gli elementi in attesa. Solo gli indici: nome e
        # sequenza si leggono quando l'elemento parte (con centinaia di migliaia di elementi, centinaia di MB).
        items = [int(r["idx"]) for r in self.db.query(
            "SELECT idx FROM pipeline_items WHERE job_id=? AND status='pending' ORDER BY idx", (ctx.job_id,))]
        total = int(self.db.scalar("SELECT COUNT(*) FROM pipeline_items WHERE job_id=?", (ctx.job_id,)))
        already = int(self.db.scalar(
            f"SELECT COUNT(*) FROM pipeline_items WHERE job_id=? AND status IN ({','.join('?' * len(PROCESSED_ITEM))})",
            (ctx.job_id, *PROCESSED_ITEM)))
        parallel = effective_parallel(p, ctx.settings.effective_workers())
        p, mode_note = options_for_run(p, resumed=already > 0)
        if mode_note:
            ctx.log(mode_note)
        cross = is_cross(p)
        unit = _models if cross else _seqs
        noun = "models" if cross else "sequences"
        done_word = "processed" if cross else "processed"
        # template preparati una volta per esecuzione e riusati dagli elementi con lo stesso template (F1.2)
        prepared = PreparedTemplates(ctx.tmp_dir / "templates")
        done_lock = threading.Lock()
        done = {"n": already}
        if cross:
            n_tpl = len(p.get("templates") or [])
            ctx.log(f"Pipeline of {_seqs(total // max(1, n_tpl))} × {_tpls(n_tpl)} = {_models(total)}, {parallel} in "
                    "parallel; best of each sequence: lowest zDOPE")
        else:
            ctx.log(f"Pipeline of {_seqs(total)}, {parallel} in parallel")
        ctx.log(f"Output of the programs of each item: items/<item>/{ITEM_OUTPUT_LOG}")
        skipped = total - already - len(items)
        if len(items) < total:
            ctx.log(f"Resuming: {unit(len(items))} to process, {already} already {done_word}"
                    + (f", {skipped} left as they are (cancelled)"
                       if skipped else ""))
        # M × N: una sequenza si chiude (migliore per zDOPE) appena le sue coppie sono concluse, una volta per
        # esecuzione
        closing = {"lock": threading.Lock(), "done": set()}

        def finished_one() -> None:
            with done_lock:
                done["n"] += 1
                ctx.progress(done["n"] / max(total, 1), f"{done['n']} of {total} {noun} {done_word}")

        def work(idx: int) -> None:
            item = self.db.query_one("SELECT idx, name, sequence FROM pipeline_items WHERE job_id=? AND idx=?",
                                     (ctx.job_id, idx))
            if item is None:  # job eliminato nel frattempo
                return
            try:
                self._process_item(ctx, p, item, prepared)
            except JobCancelled:
                self._update(ctx.job_id, idx, status="cancelled", stage="Cancelled", finished_at=now_iso())
            finally:
                finished_one()
            if cross and not ctx.cancelled:
                self._close_sequences(ctx, p, closing, [pair_of(idx, p)[0]])

        ctx.progress(already / max(total, 1), f"{already} of {total} {noun} {done_word}")
        # al più `window` elementi affidati al pool alla volta (invece di uno per elemento subito): memoria costante
        # e, all'annullamento, nessun elemento in più da avviare
        window = 2 * parallel
        slots = threading.BoundedSemaphore(window)
        errors: list[BaseException] = []

        def release(future) -> None:
            if not future.cancelled() and future.exception() is not None:
                errors.append(future.exception())
            slots.release()

        try:
            with ThreadPoolExecutor(max_workers=parallel, thread_name_prefix=f"pipeline-{ctx.job_id[:6]}") as pool:
                for idx in items:
                    slots.acquire()
                    if ctx.cancelled or errors:
                        slots.release()
                        break
                    pool.submit(work, idx).add_done_callback(release)
                for _ in range(window):  # attesa degli elementi in corso
                    slots.acquire()
                for _ in range(window):
                    slots.release()
                if errors:
                    raise errors[0]
                if ctx.cancelled:  # elementi mai avviati: annullati con un solo aggiornamento
                    self.db.execute("UPDATE pipeline_items SET status='cancelled', stage='Cancelled', finished_at=? "
                                    "WHERE job_id=? AND status='pending'", (now_iso(), ctx.job_id))
                    self.jobs.events.publish(ctx.job_id, ITEM, None)
                if cross and not ctx.cancelled:
                    # sequenze non chiuse in questa esecuzione (ripresa che non le tocca, chiusura interrotta): il
                    # migliore si ricalcola
                    pending = [s for s in range(total // max(1, len(p.get("templates") or [])))
                               if s not in closing["done"]]
                    list(pool.map(lambda s: self._close_sequences(ctx, p, closing, [s]), pending))
        finally:
            remove_tree(prepared.root)  # anche senza scratch (cartella del job) non restano copie
        ctx.check()
        counts = {row["status"]: row["n"] for row in self.db.query(
            "SELECT status, COUNT(*) AS n FROM pipeline_items WHERE job_id=? GROUP BY status", (ctx.job_id,))}
        cache_hits = int(self.db.scalar("SELECT COUNT(*) FROM pipeline_items WHERE job_id=? AND metrics LIKE ?",
                                        (ctx.job_id, '%"search_cached_at": "%')))
        if cache_hits:
            ctx.log(f"{cache_hits} " + ("template search reused" if cache_hits == 1 else
                                        "template searches reused") + " from the computation cache")
        if prepared.reused:
            ctx.log(f"Templates prepared: {prepared.prepared}, reused by other items {prepared.reused} "
                    f"{'time' if prepared.reused == 1 else 'times'}")
        # Una ripresa "solo i falliti" lascia com'erano gli annullati: la pipeline non si dichiara completata
        # (quelle sequenze non sono mai state elaborate) ma resta annullata e riprendibile per quegli elementi.
        left = sum(n for status, n in counts.items() if status not in PROCESSED_ITEM)
        if left:
            one = left == 1
            gone = ("cancelled" if one else "cancelled") if cross else ("cancelled" if one else "cancelled")
            raise JobCancelled(f"{unit(left)} still to be processed ({gone} earlier): use \"Resume\" to complete "
                               f"{'it' if one else 'them'}.")
        return {"total": total, "counts": counts, "search_cache_hits": cache_hits,
                "templates_prepared": prepared.prepared, "templates_reused": prepared.reused}

    def _params(self, job_id: str) -> dict:
        """Parametri del job (non letti da `jobs.get(include_result=False)`), in sola lettura.

        I parametri di un job non cambiano dopo la sottomissione: si leggono dal database una volta e restano in una
        piccola cache. Con decine di migliaia di sequenze il FASTA nei parametri pesa diversi MB, e il tempo residuo,
        le pagine degli elementi e la matrice li chiedono di continuo mentre la pipeline gira.
        """
        with self._params_lock:
            cached = self._params_cache.get(job_id)
        if cached is not None:
            return cached
        row = self.db.query_one("SELECT params FROM jobs WHERE id=?", (job_id,)) or {}
        params = row["params"] if isinstance(row.get("params"), dict) else {}
        if row:  # un job inesistente non entra nella cache
            with self._params_lock:
                self._params_cache[job_id] = params
                while len(self._params_cache) > PARAMS_CACHE_SIZE:
                    self._params_cache.pop(next(iter(self._params_cache)))
        return params

    def _update(self, job_id: str, idx: int, **fields) -> None:
        if "metrics" in fields:
            fields["metrics"] = encode_json(fields["metrics"])
        sets = ", ".join(f"{k}=?" for k in fields)
        self.db.execute(f"UPDATE pipeline_items SET {sets} WHERE job_id=? AND idx=?", (*fields.values(), job_id, idx))
        self.jobs.events.publish(job_id, ITEM, idx)

    def _process_item(self, ctx: JobContext, p: dict, item: dict,
                      prepared: Optional[PreparedTemplates] = None) -> None:
        job_id, idx, name = ctx.job_id, item["idx"], item["name"]
        ctx.check()
        self._update(job_id, idx, status="running", stage="Starting", started_at=now_iso())

        def on_progress(_fraction, stage):
            if stage:
                self._update(job_id, idx, stage=stage[:120])

        item_dir = ctx.workdir / "items" / f"{idx:04d}_{name}"
        # output dei programmi (MODELLER, DOPE, PROCHECK…) nella cartella dell'elemento: ~1500 righe per modello,
        # che nel log del job diventerebbero gigabyte con decine di migliaia di elementi
        sub = ctx.sub(name, item_dir, on_progress=on_progress, output_log=item_dir / ITEM_OUTPUT_LOG)
        final: Optional[dict] = None
        try:
            final = self._run_item(ctx, sub, p, item, prepared)
        finally:
            # salvataggio progressivo: i file dell'elemento passano subito dallo scratch ai risultati
            try:
                sub.commit(success=final is not None)
            except OSError as exc:
                if final:  # il modello non è arrivato tra i risultati: l'elemento non è completato
                    self._update(job_id, idx, status="failed", stage="Error", finished_at=now_iso(),
                                 error=f"Saving the item files failed: {exc}"[:2000])
                    final = None
                sub.log(f"ERROR: saving the item files failed: {exc}")
        # Completato solo con i file al sicuro: un'interruzione prima di qui lascia l'elemento non concluso,
        # quindi il riavvio lo segna interrotto e la ripresa lo rifà.
        if final:
            self._update(job_id, idx, **final)

    def _run_item(self, ctx: JobContext, sub: JobContext, p: dict, item: dict,
                  prepared: Optional[PreparedTemplates] = None) -> Optional[dict]:
        """Elabora un elemento. None se è fallito (esito già registrato); altrimenti i campi da scrivere dopo
        il salvataggio dei file: lo stato 'completed' con modello e metriche, oppure {} per un elemento
        filtrato (esito già registrato: senza modello, i suoi file non sono essenziali)."""
        job_id, idx, name = ctx.job_id, item["idx"], item["name"]
        # provenienza della ricerca (cache dei calcoli) e template scelti (modalità multi), conservati anche nelle
        # metriche finali
        search_info: dict = {}
        mode = p.get("template_mode", "auto")
        cross = is_cross(p)
        try:
            check_length(item["sequence"], ctx.settings.max_sequence_length)  # impostazione letta all'avvio dell'elemento
            if mode == "fixed":
                templates = p.get("templates") or []
                if cross:  # M × N: il template della coppia
                    templates = [templates[pair_of(idx, p)[1]]]
                self._update(job_id, idx, template=",".join(t.get("id", "") for t in templates),
                             template_source="chosen by the user")
            else:
                self._update(job_id, idx, status="searching", stage="Template search")
                engine = p.get("engine", "rcsb")
                # AlphaFold DB: con un'intestazione FASTA di UniProt (sp|ACC|NOME) l'accessione è già nota e la
                # sequenza non va a NCBI; altrimenti le proteine più simili si cercano con BLAST su Swiss-Prot.
                uniprot = search.uniprot_from_name(name) if engine == "alphafold" else ""
                result = search.search(sub, item["sequence"], engine=engine,
                                       evalue=float(p.get("evalue", 1e-3)), max_hits=25,
                                       databases_dir=self.compute.databases_dir,
                                       use_cache=bool(p.get("use_cache", True)), uniprot=uniprot)
                if result.get("cached"):
                    search_info = {"search_cached_at": result.get("cached_at")}
                    self._update(job_id, idx, metrics=search_info)
                best = search.best_template(result["hits"])
                if best is None:
                    # motore AlphaFold: le note dicono perché (proteine senza modello, EBI non disponibile)
                    error = " ".join(["No homologous template found.", *(result.get("notes") or [])])
                    self._update(job_id, idx, status="failed", stage="No template", error=error[:2000],
                                 finished_at=now_iso())
                    return None
                tw = p.get("twilight") or {}
                chosen = [best]
                coverage = best["coverage"]
                if mode == "multi":
                    # template complementari: identità del principale, copertura dell'insieme (unione)
                    selection = template_rank.select_complementary(
                        result["hits"], result.get("query_length") or len(item["sequence"]),
                        max_templates=max_templates(p))
                    by_id = {h.get("template_id"): h for h in result["hits"]}
                    chosen = [by_id[t["template_id"]] for t in selection["templates"] if t["template_id"] in by_id]
                    coverage = selection["coverage"]
                    search_info["templates"] = [
                        {k: t.get(k) for k in ("template_id", "role", "reason", "identity", "coverage", "rank_score",
                                               "predicted")} for t in selection["templates"]]
                    search_info["combined_coverage"] = selection["coverage"]
                    search_info["excluded_templates"] = len(selection["excluded"]) + selection["not_examined"]
                    for t in selection["templates"]:
                        sub.log(f"{t['role'].capitalize()} template {t['template_id']} (score {t['rank_score']}): {t['reason']}")
                    for e in selection["excluded"][:10]:
                        sub.log(f"Excluded {e['template_id']}: {e['reason']}")
                twilight = best["identity"] < float(tw.get("identity", 25)) or coverage < float(tw.get("coverage", 40))
                self._update(job_id, idx, template=",".join(h["template_id"] for h in chosen),
                             template_source=result["engine"], identity=best["identity"], coverage=coverage,
                             evalue=best["evalue"], twilight=int(twilight),
                             **({"metrics": search_info} if search_info else {}))
                sub.log(f"Chosen template {best['template_id']} (identity {best['identity']}%, coverage "
                        f"{best['coverage']}%"
                        + (f"; AlphaFold predicted model, mean pLDDT {best.get('plddt')}" if best.get("predicted")
                           else "")
                        + (f"; score {best['rank_score']}" if best.get("rank_score") is not None else "") + ")"
                        + (f" and {len(chosen) - 1} complementary, overall coverage {coverage}%"
                           if len(chosen) > 1 else ""))
                if twilight and tw.get("filter", False):
                    self._update(job_id, idx, status="filtered", stage="Twilight zone: skipped",
                                 error="Identity or coverage below the threshold (filter on).", finished_at=now_iso())
                    return {}
                templates = [{"id": h["pdb_id"], "chains": [h["chain"]]} for h in chosen]
            ctx.check()
            self._update(job_id, idx, status="modeling", stage="Modeling")
            quality_mode = "best" if p.get("quality", True) else "none"
            # bersaglio con il nome della sequenza anche per le coppie (nel PIR e nei nomi dei modelli)
            target_name = pair_names(item["name"])[0] if cross else name
            res = self.compute.run_modeling(sub, target=SeqRecord(target_name, item["sequence"]),
                                            templates_raw=templates, alignment=None,
                                            options_raw=p.get("options") or {}, quality_mode=quality_mode,
                                            extended_quality=bool(p.get("extended_quality", False)),
                                            template_cache=prepared)
            best_model = next(m for m in res["models"] if m["best"])
            q = best_model.get("quality") or {}
            rel = (sub.workdir / best_model["file"]).relative_to(ctx.workdir).as_posix()
            self._update(job_id, idx, stage="Saving the files")
            # template AlphaFold: provenienza e residui tolti per pLDDT basso nelle metriche dell'elemento
            predicted = [t for t in res.get("templates") or [] if t.get("predicted")]
            af_info = {"template_predicted": True, "plddt_removed": res.get("plddt_removed", 0)} if predicted else {}
            pair_fields = self._pair_result(sub, p, item, res, best_model) if cross else {}
            return {"status": "completed", "stage": "Completed", "best_model": rel, **pair_fields,
                    "dope": best_model.get("dope"), "ga341": best_model.get("ga341"), "grade": q.get("grade"),
                    "grade_score": q.get("grade_score"), "rama_favored": q.get("rama_favored"),
                    "clashscore": q.get("clashscore"),
                    "metrics": {"zdope": best_model.get("zdope"), "molpdf": best_model.get("molpdf"),
                                "models": len(res["models"]),
                                "modeller_parallel": bool((res.get("options") or {}).get("parallel")),
                                **q, **search_info, **af_info,
                                # M × N: lo zDOPE resta quello di MODELLER, il criterio del migliore della sequenza
                                **({"zdope": best_model.get("zdope")} if cross and best_model.get("zdope") is not None
                                   else {})},
                    "finished_at": now_iso()}
        except JobCancelled:
            raise
        except AppError as exc:
            sub.log(f"ERROR: {exc.message}")
            self._update(job_id, idx, status="failed", stage="Error", error=exc.message[:2000], finished_at=now_iso())
        except Exception as exc:  # un elemento non deve fermare l'intera pipeline
            sub.log(f"UNEXPECTED ERROR: {exc!r}")
            self._update(job_id, idx, status="failed", stage="Error", error=f"{type(exc).__name__}: {exc}",
                         finished_at=now_iso())
        return None

    # ------------------------------------------------------------------------------ coppie sequenza × template
    def _pair_result(self, sub: JobContext, p: dict, item: dict, res: dict, best_model: dict) -> dict:
        """Coppia M × N modellata: identità e copertura del template sull'allineamento (come il report), zona
        crepuscolare segnalata (mai filtrata: il template l'ha scelto l'utente) e riga di tracciabilità della coppia
        nel PDB, aggiunta alle REMARK scritte da `run_modeling` (voto compreso, se il modello è stato analizzato)."""
        sequence, label = pair_names(item["name"])
        fields: dict = {}
        entries = sequences.parse_pir(res.get("alignment") or "")
        target = next((e.sequence for e in entries if e.kind == "sequence"), "")
        template = next((e.sequence for e in entries if e.is_template), "")
        if target and template:
            identity, coverage = alignment_identity(target, template)
            if identity is not None and coverage is not None:
                tw = p.get("twilight") or {}
                fields.update(identity=round(identity, 1), coverage=round(coverage, 1),
                              twilight=int(identity < float(tw.get("identity", 25))
                                           or coverage < float(tw.get("coverage", 40))))
        lig = res.get("ligands") if isinstance(res.get("ligands"), dict) else {}
        transferred = [ligands.group_label(g["chain"], g["resnum"], g["resname"])
                       for g in lig.get("transferred") or [] if isinstance(g, dict)]
        templates = res.get("templates") or []
        path = sub.workdir / best_model["file"]
        if path.is_file() and templates:
            quality.inject_remarks(path, model_remarks(
                best_model, (res.get("target") or {}).get("code") or sequence, templates, transferred=transferred,
                extra=(pair_remark(sequence, label),)))
        return fields

    def _close_sequences(self, ctx: JobContext, p: dict, closing: dict, seq_indices: list[int]) -> None:
        """Chiude le sequenze indicate le cui coppie sono tutte concluse (nessuna in attesa o in lavorazione), una volta
        per esecuzione: il modello con lo zDOPE più basso (a parità il DOPE, poi l'ordine dei template) diventa il
        migliore della sequenza (`metrics.best_in_sequence`). Una ripresa che rifà delle coppie lo ricalcola."""
        n = len(p.get("templates") or [])
        if not n:
            return
        for s in seq_indices:
            with closing["lock"]:
                if s in closing["done"]:
                    continue
                rows = self.db.query("SELECT idx, name, status, best_model, dope, metrics FROM pipeline_items "
                                     "WHERE job_id=? AND idx>=? AND idx<? ORDER BY idx", (ctx.job_id, s * n, s * n + n))
                if not rows or any(r["status"] in OPEN_ITEM for r in rows):
                    continue
                closing["done"].add(s)
            done = [r for r in rows if r["status"] == "completed" and r.get("best_model")]
            best = min(done, key=_best_key) if done else None
            for r in done:
                metrics = r["metrics"] if isinstance(r.get("metrics"), dict) else {}
                if bool(metrics.get("best_in_sequence")) != (r is best):
                    self._update(ctx.job_id, r["idx"], metrics={**metrics, "best_in_sequence": r is best})
            if best is not None:
                sequence, label = pair_names(best["name"])
                ctx.log(f"Sequence {sequence}: best model on the template {label} (zDOPE "
                        f"{(best['metrics'] or {}).get('zdope')}, {len(done)} of {len(rows)} pairs completed)")


    # ------------------------------------------------------------------------------ consultazione
    def items(self, job_id: str, *, page: int = 1, size: int = 25, status: Optional[str] = None,
              sort: str = "idx", direction: str = "asc", search_text: str = "", sequence: Optional[int] = None,
              template: Optional[int] = None, best_only: bool = False) -> dict:
        """Una pagina di elementi. Pipeline M × N: filtri per sequenza e per template (indici, dalla posizione
        dell'elemento), solo i migliori di ogni sequenza, e in ogni riga `pair` e `best_in_sequence`; nella risposta
        `pairs` con i nomi delle sequenze e dei template."""
        self.jobs.get(job_id, include_result=False)
        params = self._params(job_id)
        cross = is_cross(params)
        n = max(1, len(params.get("templates") or []))
        where, args = ["job_id=?"], [job_id]
        if status and status != "all":
            where.append("status=?")
            args.append(status)
        if search_text:
            where.append("(name LIKE ? OR template LIKE ?)")
            args += [f"%{search_text}%", f"%{search_text}%"]
        if cross and sequence is not None:
            where.append("idx >= ? AND idx < ?")
            args += [int(sequence) * n, int(sequence) * n + n]
        if cross and template is not None:
            where.append("idx % ? = ?")
            args += [n, int(template)]
        if cross and best_only:
            where.append("metrics LIKE ?")
            args.append('%"best_in_sequence": true%')
        clause = " AND ".join(where)
        total = int(self.db.scalar(f"SELECT COUNT(*) FROM pipeline_items WHERE {clause}", tuple(args)))
        size = max(1, min(size, 500))
        pages = max(1, (total + size - 1) // size)
        page = max(1, min(page, pages))
        col = sort if sort in SORTABLE else "idx"
        order = "DESC" if direction == "desc" else "ASC"
        rows = self.db.query(
            f"SELECT {ITEM_COLUMNS} FROM pipeline_items WHERE {clause} "
            f"ORDER BY ({col} IS NULL), {col} {order}, idx LIMIT ? OFFSET ?", (*args, size, (page - 1) * size))
        counts = {r["status"]: r["n"] for r in self.db.query(
            "SELECT status, COUNT(*) AS n FROM pipeline_items WHERE job_id=? GROUP BY status", (job_id,))}
        out = {"items": rows, "total": total, "page": page, "pages": pages, "size": size, "counts": counts}
        if cross:
            names = pair_axes(params)
            for r in rows:
                _with_pair(r, params, names)
            # i nomi di tutte le sequenze (per il filtro) solo se sono poche: con decine di migliaia peserebbero MB a
            # ogni pagina, e si cerca per nome
            count = len(names["sequences"])
            out["pairs"] = {**names, "sequences": names["sequences"] if count <= PAIRS_LISTED else [],
                            "sequence_count": count}
        return out

    def item(self, job_id: str, idx: int) -> dict:
        row = self.db.query_one(f"SELECT {ITEM_COLUMNS}, sequence FROM pipeline_items WHERE job_id=? AND idx=?",
                                (job_id, idx))
        if not row:
            raise NotFound("Pipeline item not found.")
        params = self._params(job_id)
        if is_cross(params):
            _with_pair(row, params, pair_axes(params))
        return row

    MATRIX_FIELDS = ("status", "dope", "ga341", "identity", "coverage", "grade", "grade_score", "best_model")

    def matrix(self, job_id: str, *, page: Optional[int] = None, size: int = 50) -> dict:
        """Pipeline M × N: matrice sequenze × template con esito e metriche di ogni coppia (zDOPE, DOPE, GA341,
        molpdf, identità, copertura, voto) e il migliore di ogni sequenza. Errore per le altre pipeline.

        Con `page`: solo le righe (sequenze) di quella pagina, da `size`, più `page`, `pages`, `start` e
        `sequence_count`; con decine di migliaia di sequenze la matrice intera pesa decine di MB. In ogni caso
        `summary`: coppie per esito, sequenze con il migliore scelto, vittorie di ogni template, su tutta la matrice."""
        job = self.jobs.get(job_id, include_result=False)
        params = self._params(job_id)
        if job["kind"] != "pipeline" or not is_cross(params):
            raise AppError("The matrix is only available for pipelines with one model for each template (sequences × "
                           "templates).",
                           code="matrix_unsupported")
        names = pair_axes(params)
        n = len(names["templates"])
        count = len(names["sequences"])
        first, last, extra = 0, count, {}
        if page is not None:
            size = max(1, min(int(size), 500))
            pages = max(1, (count + size - 1) // size)
            page = max(1, min(int(page), pages))
            first, last = (page - 1) * size, min(count, page * size)
            names = {**names, "sequences": names["sequences"][first:last]}
            extra = {"page": page, "pages": pages, "size": size, "start": first, "sequence_count": count}
        cells: list[list[Optional[dict]]] = [[None] * n for _ in range(last - first)]
        rows = self.db.query("SELECT idx, status, dope, ga341, identity, coverage, grade, grade_score, best_model, "
                             "metrics, error FROM pipeline_items WHERE job_id=? AND idx>=? AND idx<? ORDER BY idx",
                             (job_id, first * n, last * n))
        for r in rows:
            s, t = pair_of(r["idx"], params)
            if not first <= s < last or t >= n:
                continue
            metrics = r["metrics"] if isinstance(r.get("metrics"), dict) else {}
            cells[s - first][t] = {"idx": r["idx"], **{k: r.get(k) for k in self.MATRIX_FIELDS},
                                   "zdope": metrics.get("zdope"), "molpdf": metrics.get("molpdf"),
                                   "best": bool(metrics.get("best_in_sequence")), "error": r.get("error")}
        return {**names, "cells": cells, **extra, "summary": self._matrix_summary(job_id, n)}

    def _matrix_summary(self, job_id: str, n: int) -> dict:
        """Riepilogo di tutta la matrice M × N: coppie per esito (indice per stato), sequenze con il migliore scelto e
        quante volte ogni template è il migliore."""
        counts = {r["status"]: int(r["n"]) for r in self.db.query(
            "SELECT status, COUNT(*) AS n FROM pipeline_items WHERE job_id=? GROUP BY status", (job_id,))}
        wins = [0] * n
        for r in self.db.query("SELECT idx FROM pipeline_items WHERE job_id=? AND status='completed' AND metrics LIKE ?",
                               (job_id, '%"best_in_sequence": true%')):
            wins[int(r["idx"]) % max(1, n)] += 1
        return {"pairs": sum(counts.values()), "completed": counts.get("completed", 0),
                "failed": counts.get("failed", 0), "open": sum(counts.get(s, 0) for s in OPEN_ITEM),
                "closed": sum(wins), "wins": wins}

    def export_csv(self, job_id: str, qmean: Optional[dict[str, dict]] = None) -> str:
        """Tabella di tutti gli elementi. Pipeline M × N: la tabella delle metriche (una riga per coppia, come
        `metrics.csv` dello ZIP). `qmean`: risultati QMEAN per file già verificati (ZIP), altrimenti si leggono."""
        rows = self.db.query(f"SELECT {ITEM_COLUMNS} FROM pipeline_items WHERE job_id=? ORDER BY idx", (job_id,))
        params = self._params(job_id)
        if is_cross(params):
            return _write_csv(CROSS_FIELDS, self._metric_rows(job_id, rows, params, None))
        if qmean is None:
            qmean = self._qmean_by_file(job_id)
        buf = io.StringIO()
        fields = ["idx", "name", "length", "status", "template", "template_source", "identity", "coverage", "evalue",
                  "twilight", "dope", "zdope", "ga341", "grade", "grade_score", "rama_favored", "clashscore",
                  *QMEAN_FIELDS, "best_model", "error"]
        writer = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        for r in rows:
            r = {**r, "zdope": (r.get("metrics") or {}).get("zdope"),
                 **(_qmean_columns(qmean.get(r.get("best_model") or "")) if r.get("status") == "completed" else {})}
            writer.writerow({k: _csv_safe(r.get(k)) for k in fields})
        return buf.getvalue()

    def qmean_jobs_by_file(self, job_id: str) -> dict[str, dict]:
        """QMEAN dei modelli della pipeline per file, senza verificare le impronte: {"job_id", "result"} dei job
        `qmean` completati su un file del job (QMEAN automatico o lanciato dalla pagina Qualità), il più recente per
        ogni file. Lo ZIP verifica l'impronta mentre genera ogni report (`ItemContext`)."""
        where = "FROM jobs WHERE kind='qmean' AND status='completed'"
        try:
            rows = self.db.query(f"SELECT id, json_extract(params, '$.source.file') AS file, result {where} AND "
                                 "json_extract(params, '$.source.job_id')=? ORDER BY finished_at, rowid", (job_id,))
        except sqlite3.OperationalError:  # SQLite senza funzioni JSON: parametri interi
            rows = []
            for r in self.db.query(f"SELECT id, params, result {where} ORDER BY finished_at, rowid"):
                source = (r.get("params") or {}).get("source") or {}
                if source.get("job_id") == job_id:
                    rows.append({"id": r["id"], "file": source.get("file"), "result": r.get("result")})
        found: dict[str, dict] = {}
        for r in rows:
            if r.get("file") and isinstance(r.get("result"), dict):
                found[str(r["file"])] = {"job_id": r["id"], "result": r["result"]}  # in ordine di fine: il più recente
        return found

    def _qmean_by_file(self, job_id: str) -> dict[str, dict]:
        """Risultati QMEAN dei modelli della pipeline, per file (`qmean_jobs_by_file`). Si tengono solo quelli che
        riguardano il file attuale (stessa impronta): una ripresa che rielabora un elemento scrive un modello nuovo
        con lo stesso nome, e il QMEAN di quello vecchio non vale più."""
        out: dict[str, dict] = {}
        for file, found in self.qmean_jobs_by_file(job_id).items():
            result = found["result"]
            fingerprint = result.get("source_sha256")
            if fingerprint:
                try:
                    if cache.content_hash(self.jobs.file_path(job_id, file)) != fingerprint:
                        continue
                except (AppError, OSError):
                    continue
            out[file] = result
        return out

    def export_zip(self, job_id: str, dest: Path) -> dict:
        """Scrive l'archivio su file (nello scratch), in questo processo: `GET /export.zip`, per le pipeline piccole.
        Lo stesso archivio del job `pipeline_export` (services/pipeline_export.py), che per quelle grandi lo prepara
        in background con i report in parallelo. Restituisce il riepilogo (modelli, report, dimensione)."""
        from .pipeline_export import ZipBuilder  # importa questo modulo

        return ZipBuilder(self, job_id, dest).run()

    def _consensus(self, job_id: str, row: dict) -> tuple:
        """(punteggio, fascia) del consenso dal rapporto di qualità del modello della coppia; (None, None) senza."""
        try:
            path = self.jobs.file_path(job_id, f"{row['best_model']}.quality.json")
            cons = (legacy.read_json(path) or {}).get("consensus") or {}
        except (AppError, OSError, ValueError, TypeError):
            return None, None
        return cons.get("score"), cons.get("band")

    def _metric_rows(self, job_id: str, rows: list[dict], params: dict, files: Optional[dict[int, str]]) -> list[dict]:
        return _metric_rows(rows, params, files, lambda r: self._consensus(job_id, r), self._qmean_by_file(job_id))


# tabella delle metriche di una pipeline M × N (metrics.csv e /export.csv): una riga per coppia
CROSS_FIELDS = ["idx", "sequence", "template", "template_id", "length", "status", "best_in_sequence", "file",
                "identity", "coverage", "twilight", "dope", "zdope", "ga341", "molpdf", "grade", "grade_score",
                "rama_favored", "rama_outliers", "clashscore", "helix_pct", "strand_pct", "residues",
                "consensus_score", "consensus_band", "prosa_z", "procheck_core", "procheck_g_overall",
                "qmean4_z", "qmean4", "qmean6_z", "qmean_local_mean", "qmean_interaction_z", "qmean_cbeta_z",
                "qmean_packing_z", "qmean_torsion_z", "qmean_ss_agreement_z", "qmean_acc_agreement_z", "qmean_method",
                "qmean_source", "error"]
# QMEAN (job qmean sul modello, automatico o dalla pagina Qualità): punteggi globali e componenti (Z-score)
QMEAN_FIELDS = CROSS_FIELDS[CROSS_FIELDS.index("qmean4_z"):CROSS_FIELDS.index("error")]
QMEAN_COMPONENTS = ("interaction", "cbeta", "packing", "torsion", "ss_agreement", "acc_agreement")
# metriche dell'analisi di qualità salvate nell'elemento (quality.summary_metrics, nelle metriche della riga)
QUALITY_FIELDS = ("rama_outliers", "helix_pct", "strand_pct", "residues", "prosa_z", "procheck_core",
                  "procheck_g_overall")
# best.csv: una riga per sequenza, con le stesse metriche del modello migliore
BEST_FIELDS = ["sequence", "best_template", "template_id", "completed", "templates", "file",
               *[f for f in CROSS_FIELDS if f not in ("idx", "sequence", "template", "template_id", "status",
                                                     "best_in_sequence", "file", "error")]]


def _qmean_columns(result: Optional[dict]) -> dict:
    """Colonne QMEAN di un risultato di job qmean: QMEAN4 (Z-score e punteggio 0-1), QMEAN6 Z-score, media dei punteggi
    locali (QMEANDisCo o QMEAN), Z-score delle componenti, metodo e servizio; vuote senza QMEAN."""
    if not isinstance(result, dict):
        return {}
    components = result.get("components") if isinstance(result.get("components"), dict) else {}
    source = result.get("source")
    return {"qmean4_z": result.get("qmean4_z"), "qmean4": result.get("qmean4"), "qmean6_z": result.get("qmean6_z"),
            "qmean_local_mean": result.get("qmeandisco"),
            **{f"qmean_{k}_z": components.get(f"{k}_z_score") for k in QMEAN_COMPONENTS},
            "qmean_method": result.get("method"),
            "qmean_source": {"local": "local", "swissmodel": "SWISS-MODEL"}.get(source, source)}


def _metric_rows(rows: list[dict], params: dict, files: Optional[dict[int, str]],
                 consensus_of: Callable[[dict], tuple], qmean: Optional[dict[str, dict]] = None) -> list[dict]:
    """Una riga di metriche per coppia: MODELLER, template, analisi di qualità, consenso (dal rapporto di qualità) e
    QMEAN (`qmean`: risultati per file del modello)."""
    names = pair_axes(params)
    out = []
    for r in rows:
        _with_pair(r, params, names)
        metrics = r.get("metrics") if isinstance(r.get("metrics"), dict) else {}
        score, band = consensus_of(r) if r.get("status") == "completed" else (None, None)
        scores = _qmean_columns((qmean or {}).get(r.get("best_model") or "")) if r.get("status") == "completed" else {}
        out.append({**r, **scores, "sequence": r["pair"]["sequence"], "template": r["pair"]["template"],
                    "template_id": r["pair"]["template_id"], "zdope": metrics.get("zdope"),
                    "molpdf": metrics.get("molpdf"), **{k: metrics.get(k) for k in QUALITY_FIELDS},
                    "consensus_score": score, "consensus_band": band,
                    "best_in_sequence": 1 if r["best_in_sequence"] else 0,
                    "file": (files or {}).get(int(r["idx"]), "" if files is not None else r.get("best_model") or "")})
    return out


def _write_csv(fields: list[str], rows: list[dict]) -> str:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore")
    writer.writeheader()
    for row in rows:
        writer.writerow({k: _csv_safe(row.get(k)) for k in fields})
    return buf.getvalue()


def _best_rows(metric_rows: list[dict], params: dict) -> list[dict]:
    """Una riga per sequenza: template del modello migliore (zDOPE) con tutte le sue metriche e coppie completate."""
    names = pair_axes(params)
    by_sequence: dict[int, list[dict]] = {}
    for r in metric_rows:
        by_sequence.setdefault(r["pair"]["sequence_index"], []).append(r)
    out = []
    for s, name in enumerate(names["sequences"]):
        group = by_sequence.get(s, [])
        best = next((r for r in group if r["best_in_sequence"]), None) or {}
        out.append({**best, "sequence": name, "best_template": best.get("template", ""),
                    "completed": sum(1 for r in group if r.get("status") == "completed"),
                    "templates": len(names["templates"])})
    return out


def _zip_stem(name: str, idx: int, used: set[str]) -> str:
    """Nome di un elemento nell'archivio ZIP, uguale per models/, quality/ e report/ e unico fra gli elementi.

    È il nome dell'elemento, già limitato a [A-Za-z0-9_-] da `sequences.sanitize_code` (niente `safe_filename`, che
    toglie i '-' ai bordi: "abc" e "abc-" darebbero lo stesso report). Se è già usato (job di versioni precedenti, la
    cui deduplicazione poteva ripetere un nome generato: "x", "x", "x_2" → "x", "x_2", "x_2") diventa quello della
    cartella dell'elemento, `<idx>_<nome>`, con un contatore se serve.
    """
    stem = name or f"seq{idx + 1}"
    if stem in used:
        stem = f"{idx:04d}_{stem}"
    base, n = stem, 1
    while stem in used:
        n += 1
        stem = f"{base}_{n}"
    used.add(stem)
    return stem


def _seqs(n: int) -> str:
    return f"{n} sequence" if n == 1 else f"{n} sequences"


def _tpls(n: int) -> str:
    return f"{n} template{'' if n == 1 else 's'}"


def _models(n: int) -> str:
    return f"{n} model" if n == 1 else f"{n} models"


def public_job(job: dict) -> dict:
    """Job di una pipeline per le risposte dell'API: nei parametri l'inizio del FASTA (`fasta_truncated`,
    `fasta_bytes`) e il numero di sequenze (`sequence_count`) al posto del loro elenco. Con 100.000 sequenze il FASTA
    è ~50 MB, e la pagina chiede il job di continuo. Il job nel database, lo ZIP (parameters.json) e i pacchetti di
    riproducibilità hanno i parametri interi. Restituisce il job, modificato solo se serve."""
    params = job.get("params")
    if job.get("kind") != "pipeline" or not isinstance(params, dict):
        return job
    fasta, listed = str(params.get("fasta") or ""), params.get("sequences")
    if len(fasta) <= FASTA_SHOWN and not (isinstance(listed, list) and len(listed) > PAIRS_LISTED):
        return job
    slim = {**params}
    if len(fasta) > FASTA_SHOWN:
        slim.update(fasta=fasta[:FASTA_SHOWN], fasta_truncated=True, fasta_bytes=len(fasta.encode("utf-8")))
    if isinstance(listed, list) and len(listed) > PAIRS_LISTED:
        slim.pop("sequences")
        slim["sequence_count"] = len(listed)
    return {**job, "params": slim}


def is_cross(params: dict) -> bool:
    """Pipeline M × N: template fissi, un modello per ogni coppia sequenza × template."""
    return params.get("template_mode") == "fixed" and params.get("fixed_combination") == "each"


def template_labels(templates: list[dict]) -> list[str]:
    """Nome di ogni template fisso nelle coppie M × N (cartelle dello ZIP, colonne delle matrici): id e catene
    sanificati (`1UBQ_A`), resi unici con un contatore."""
    labels: list[str] = []
    for i, t in enumerate(templates):
        chains = [str(c).strip() for c in t.get("chains") or [] if str(c).strip()]
        base = label = sequences.sanitize_code("_".join([str(t.get("id") or ""), *chains]), default=f"T{i + 1}")
        n = 1
        while label in labels:
            n += 1
            label = f"{base}_{n}"
        labels.append(label)
    return labels


def pair_of(idx: int, params: dict) -> tuple[int, int]:
    """(sequenza, template) dell'elemento `idx` di una pipeline M × N: gli elementi sono in ordine di sequenza."""
    return divmod(int(idx), max(1, len(params.get("templates") or [])))


def pair_names(name: str) -> tuple[str, str]:
    """(sequenza, template) dal nome di un elemento M × N, `<sequenza>__<template>`."""
    sequence, _sep, template = str(name).partition(PAIR_SEP)
    return sequence, template


def pair_remark(sequence: str, template: str) -> str:
    """Riga REMARK 999 MAKPHI della coppia: il PDB dice a quale sequenza e a quale template si riferisce."""
    return f"PIPELINE SEQUENCE {sequence} TEMPLATE {template}"


def pair_axes(params: dict) -> dict:
    """Nomi delle sequenze (righe) e dei template (colonne) di una pipeline M × N, con gli id dei template."""
    templates = params.get("templates") or []
    labels = params.get("template_labels") or template_labels(templates)
    return {"sequences": [str(s.get("name")) for s in params.get("sequences") or [] if isinstance(s, dict)],
            "templates": list(labels), "template_ids": [str(t.get("id") or "") for t in templates]}


def _with_pair(row: dict, params: dict, names: dict) -> None:
    """Campi della coppia in una riga M × N: indici e nomi di sequenza e template, migliore della sequenza."""
    s, t = pair_of(row["idx"], params)
    sequence, label = pair_names(row["name"])
    row["pair"] = {"sequence_index": s, "template_index": t,
                   "sequence": names["sequences"][s] if s < len(names["sequences"]) else sequence,
                   "template": names["templates"][t] if t < len(names["templates"]) else label,
                   "template_id": names["template_ids"][t] if t < len(names["template_ids"]) else ""}
    metrics = row.get("metrics") if isinstance(row.get("metrics"), dict) else {}
    row["best_in_sequence"] = bool(metrics.get("best_in_sequence"))


def _best_key(row: dict) -> tuple:
    """Ordine dei modelli di una sequenza: zDOPE più basso, poi DOPE più basso, poi l'ordine dei template."""
    metrics = row.get("metrics") if isinstance(row.get("metrics"), dict) else {}
    zdope, dope = metrics.get("zdope"), row.get("dope")
    number = (int, float)
    return (zdope if isinstance(zdope, number) and not isinstance(zdope, bool) else float("inf"),
            dope if isinstance(dope, number) and not isinstance(dope, bool) else float("inf"), row["idx"])


def max_templates(params: dict) -> int:
    """Template al massimo per sequenza nella modalità multi: da 2 a `template_rank.MAX_TEMPLATES_LIMIT`,
    predefinito `template_rank.MAX_TEMPLATES` (3)."""
    value = params.get("max_templates", template_rank.MAX_TEMPLATES)
    try:
        number = int(value)
    except (TypeError, ValueError):
        number = -1
    if isinstance(value, bool) or not 2 <= number <= template_rank.MAX_TEMPLATES_LIMIT:
        raise AppError(f"Invalid number of complementary templates: {value!r} (from 2 to "
                       f"{template_rank.MAX_TEMPLATES_LIMIT}).", code="invalid_template_count")
    return number


def options_for_run(params: dict, resumed: bool) -> tuple[dict, Optional[str]]:
    """Parametri con la modalità di MODELLER per questa esecuzione e, se serve, la nota per il log.

    Le pipeline create prima della modalità parallela (12 ottobre 2026, 4.3.0) non la hanno nelle opzioni: i loro
    elementi sono stati costruiti in serie. Riprese, senza questa correzione costruirebbero i rimanenti in parallelo
    (il predefinito di oggi), che con lo stesso seme dà modelli diversi: la pipeline mescolerebbe le due modalità.
    Si resta in serie, come la riesecuzione dei pacchetti di allora (services/reproducibility.rerun_params)."""
    options = params.get("options") if isinstance(params.get("options"), dict) else {}
    if "parallel" in options or not resumed:
        return params, None
    return ({**params, "options": {**options, "parallel": False}},
            "Pipeline created before the parallel mode of MODELLER: the remaining items are built serially like those "
            "already finished, so that with the same seed all the models stay comparable.")


def effective_parallel(params: dict, workers: int) -> int:
    """Elementi elaborati insieme: quelli chiesti (predefinito 2), non oltre i job paralleli delle Impostazioni
    (al massimo `MAX_PARALLEL`). Lo usano l'esecuzione e la stima del tempo residuo."""
    try:
        requested = int(params.get("parallel", 2))
    except (TypeError, ValueError):
        requested = 2
    return max(1, min(requested, int(workers), MAX_PARALLEL))


def _saved(final_dir: Path, rel: Optional[str]) -> bool:
    """Il file (percorso relativo del modello di un elemento) è nella cartella definitiva del job."""
    if not rel:
        return False
    try:
        return safe_join(final_dir, *rel.split("/")).is_file()
    except (AppError, OSError):
        return False


def _csv_safe(value):
    """Neutralizza le formule nei fogli di calcolo (CSV injection)."""
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@"):
        return "'" + value
    return "" if value is None else value


README_ZIP = """MakPhi - pipeline export
========================
models/             best model (lowest DOPE) for each completed sequence
quality/            full quality report (JSON) for each model
report/             HTML report of each model: a self-contained file (no external resources) to open in the
                    browser and print to PDF, with target, templates, alignment, MODELLER parameters, grade,
                    consensus, Ramachandran plots and per-residue profiles, legend and references (without the
                    3D view, which is added by generating the report from the interface); with QMEAN if the
                    model was evaluated
summary.csv         one row per sequence with template, identity, coverage and metrics
parameters.json     parameters the pipeline was run with

Legend of the main columns
- identity / coverage: identity (%) and coverage (%) of the template with respect to the sequence
- twilight: 1 if identity < threshold or coverage < threshold (twilight zone)
- dope: DOPE energy (more negative = better); zdope: normalized DOPE (< -1 good)
- ga341: GA341 score (> 0.7 reliable model)
- grade: MakPhi grade A-D (Ramachandran, clashscore, zDOPE)
- rama_favored: % of residues in the favored regions of the Ramachandran plot
- clashscore: severe steric contacts per 1000 atoms (approximate, heavy atoms)
- qmean4_z: QMEAN4 Z-score (-4 and above: quality comparable to experimental structures); qmean4: score 0-1;
  qmean6_z: QMEAN6 Z-score; qmean_local_mean: mean of the local scores (0-1)
- qmean_interaction_z, qmean_cbeta_z, qmean_packing_z, qmean_torsion_z, qmean_ss_agreement_z, qmean_acc_agreement_z:
  Z-scores of the QMEAN components (interactions, C-beta, packing, torsions, agreement with the predicted secondary
  structure and accessibility); qmean_method: QMEAN or QMEANDisCo; qmean_source: local or SWISS-MODEL
  The QMEAN columns are filled in only for the evaluated models (automatic QMEAN or from the Quality page).
"""

README_CROSS_ZIP = """MakPhi - export of a sequences x templates pipeline
===================================================
Each sequence was modeled on each template, one at a time (one model per pair).
Each file is named <sequence>__<template>: the name alone tells which pair it refers to,
even outside its folder; in the PDB the line "REMARK 999 MAKPHI PIPELINE SEQUENCE ... TEMPLATE ..."
repeats the pair.

template/<template>/<sequence>/   one folder per template and, inside it, one per sequence, with the files of the pair:
  <seq>__<tpl>.pdb       best model (lowest DOPE) of the pair
  <seq>__<tpl>.html      HTML report of the pair (self-contained, printable to PDF)
  <seq>__<tpl>.quality.json  quality report of the pair (if the analysis was requested)
metrics.csv              one row per pair with all the metrics: sequence, template, best of the
                         sequence (best_in_sequence = 1), path of the model in the archive (file),
                         identity, coverage, MODELLER scores and quality analysis; it can be filtered or
                         summarized by sequence or by template (pivot table)
best.csv                 one row per sequence: template of the best model with the same metrics
parameters.json          parameters the pipeline was run with (order of sequences and templates)

Best model of a sequence: lowest zDOPE among its templates (DOPE breaks ties). The quality
analysis (grade, Ramachandran, clashscore), if requested, is available for each pair.

Legend of the main columns
- identity / coverage: identity (%) and coverage (%) of the template on the sequence, from the alignment
- twilight: 1 if identity < threshold or coverage < threshold (twilight zone; the model is there anyway)
- dope: DOPE energy (more negative = better, comparable among templates of the same sequence)
- zdope: normalized DOPE (< -1 good); ga341: > 0.7 reliable fold; molpdf: objective function
- grade / grade_score: MakPhi grade A-D and its score (Ramachandran, clashscore, zDOPE)
- rama_favored / rama_outliers: % of residues in favored regions / Ramachandran outliers
- clashscore: severe steric contacts per 1000 atoms; helix_pct / strand_pct: secondary structure (%)
- consensus_score / consensus_band: consensus among the methods (0-100) and band (good, intermediate, poor)
- prosa_z, procheck_core, procheck_g_overall: ProSA II and PROCHECK, only with the extended analysis
- qmean4_z: QMEAN4 Z-score (-4 and above: quality comparable to experimental structures); qmean4: score 0-1;
  qmean6_z: QMEAN6 Z-score; qmean_local_mean: mean of the local scores (0-1)
- qmean_interaction_z, qmean_cbeta_z, qmean_packing_z, qmean_torsion_z, qmean_ss_agreement_z, qmean_acc_agreement_z:
  Z-scores of the QMEAN components (interactions, C-beta, packing, torsions, agreement with the predicted secondary
  structure and accessibility); qmean_method: QMEAN or QMEANDisCo; qmean_source: local or SWISS-MODEL
  The QMEAN columns are filled in only for the evaluated models (automatic QMEAN: the best of each sequence, or all
  the pairs if requested; or computed from the Quality page); empty for the others. The HTML report of an
  evaluated model contains QMEAN as well.
"""
