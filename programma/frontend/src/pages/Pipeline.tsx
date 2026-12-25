import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { FixedCombination, JobItemsEvent, JobSummary, PipelineExportResult, PipelineItem, PipelinePage, PipelineRequest, PipelineResult, ResumeScope, SearchEngine, Sequence, TemplateItem, TemplateMode, TemplateRef } from "../api/types";
import { LaunchButton, PreflightPanel, usePreflight } from "../components/Preflight";
import { pipelinePreflight } from "../lib/preflight";
import { RecomputeOption } from "../components/CacheOption";
import { SequenceFileButton } from "../components/FileLoad";
import { Icon } from "../components/Icon";
import { JobPanel } from "../components/JobPanel";
import { AutoQmeanNotice } from "../components/AutoQmeanNotice";
import { NotifyOption } from "../components/NotifyOption";
import { PipelineItemActions, PipelineModelView } from "../components/PipelineItemActions";
import { PipelineMatrix } from "../components/PipelineMatrix";
import { TemplatePicker } from "../components/Pickers";
import { FormSection } from "../components/WorkflowParts";
import { PlddtOption } from "../components/PlddtOption";
import { StackBar } from "../components/charts";
import { Alert, Badge, BarCell, Card, DetailGrid, Disclosure, Empty, ExpandAll, ExpandButton, Field, Grade, PageHead, Segmented, StatusBadge, useExpanded } from "../components/ui";
import { hasPredictedTemplate, pipelineFastaName, PLDDT_DEFAULT } from "../lib/alphafold";
import { useProject, useToast } from "../lib/context";
import { fmtBytes, fmtDate, fmtDuration, fmtEvalue, fmtNum, isActive, relTime, searchCacheHitsLabel, STATUS_LABEL } from "../lib/format";
import { recordsToFasta } from "../lib/files";
import { isEmail } from "../lib/notify";
import { useAsync, useInterval, useJob, useJobsFeed, useLiveJobList, useThrottled } from "../lib/hooks";
import { pipelineStatusParts, plural } from "../lib/shellView";
import { ENGINE_LABEL, remoteSearchNotice } from "../lib/workflowView";
import { clampMaxTemplates, itemTemplates, itemTemplatesTooltip, MAX_TEMPLATES_DEFAULT, MAX_TEMPLATES_MAX, MAX_TEMPLATES_MIN } from "../lib/templateRank";
import { PIPELINE as T } from "../text/pages/pipeline";

const SORTS: { key: string; label: string }[] = [
  { key: "idx", label: "#" },
  { key: "name", label: T.sequence },
  { key: "status", label: T.status },
  { key: "template", label: "Template" },
  { key: "identity", label: T.identity },
  { key: "coverage", label: T.coverage },
  { key: "dope", label: "DOPE" },
  { key: "grade_score", label: T.grade },
  { key: "rama_favored", label: T.favPercent },
  { key: "clashscore", label: T.clash },
];

/** ZIP dei modelli: si prepara in background (job `pipeline_export`, con avanzamento) e si scarica quando è pronto.
 *  Per una pipeline di 139.296 coppie l'archivio, generato dentro la richiesta, faceva aspettare il browser per giorni. */
function PipelineZip({ jobId, running }: { jobId: string; running: boolean }) {
  const toast = useToast();
  const [exportId, setExportId] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setExportId(null);
    api.pipelineExportLatest(jobId).then((j) => alive && setExportId(j?.id ?? null)).catch(() => undefined);
    return () => { alive = false; };
  }, [jobId]);
  const { job, summary } = useJob<PipelineExportResult>(exportId);
  const start = async () => {
    try {
      const j = await api.pipelineExport(jobId);
      setExportId(j.id);
      toast.push(T.zipBeingPreparedItContinues);
    } catch (e) {
      toast.error(e);
    }
  };
  const state = summary?.status;
  if (state && isActive(state)) {
    const pct = Math.round((summary?.progress ?? 0) * 100);
    return (
      <span className="btn btn-sm" aria-live="polite" title={summary?.stage || T.zipBeingPrepared}>
        <Icon name="download" size={13} /> {T.zipBeingPreparedPercent(pct)}
      </span>
    );
  }
  const ready = state === "completed" && job?.result ? job.result : null;
  return (
    <>
      {ready && (
        <a className="btn btn-sm btn-primary" href={api.jobFileUrl(exportId!, ready.file, true)}
          title={T.prepared(fmtDate(job?.finished_at), plural(ready.models, T.model, T.models), plural(ready.reports, T.report, T.reports))}>
          <Icon name="download" size={13} /> {T.downloadZip(fmtBytes(ready.size))}
        </a>
      )}
      <button type="button" className={`btn btn-sm ${ready ? "" : "btn-primary"}`} disabled={running} onClick={start}
        title={running ? T.theZipCanBePrepared : state === "failed" ? T.lastAttemptFailed(summary?.error ?? "") : T.preparesTheArchiveWithModels}>
        <Icon name="download" size={13} /> {ready ? T.recreateZip : T.prepareZipOfTheModels}
      </button>
    </>
  );
}

/** Dettaglio di un elemento (riga espansa): esito, template scelti con le motivazioni, metriche, tempi. */
function ItemDetail({ item: it }: { item: PipelineItem }) {
  const chosen = itemTemplates(it);
  const m = it.metrics ?? {};
  const items: { label: string; value: ReactNode }[] = [
    ...(it.pair ? [
      { label: T.sequence, value: it.pair.sequence },
      { label: "Template", value: <span className="mono">{it.pair.template}</span> },
      { label: T.bestOfTheSequence, value: it.best_in_sequence ? T.yesLowestZDOPEAmongThe : T.no },
      { label: "zDOPE", value: fmtNum(typeof m.zdope === "number" ? m.zdope : null, 2) },
    ] : []),
    { label: T.length, value: `${it.length} aa` },
    { label: T.status, value: it.status !== "completed" && it.stage ? `${STATUS_LABEL[it.status] ?? it.status} · ${it.stage}` : STATUS_LABEL[it.status] ?? it.status },
    { label: T.identity, value: it.identity == null ? "—" : `${fmtNum(it.identity, 1)}%` },
    { label: typeof m.combined_coverage === "number" ? T.overallCoverage : T.coverage, value: it.coverage == null ? "—" : `${fmtNum(it.coverage, 1)}%` },
    { label: "E-value", value: fmtEvalue(it.evalue) },
    { label: T.originOfTheTemplate, value: m.template_predicted ? T.alphaFoldDbPredicted : ENGINE_LABEL[it.template_source as SearchEngine] ?? it.template_source ?? "—" },
    { label: "DOPE", value: fmtNum(it.dope, 0) },
    { label: "GA341", value: fmtNum(it.ga341, 2) },
    { label: T.grade, value: it.grade ? `${it.grade} · ${fmtNum(it.grade_score, 0)}/100` : "—" },
    { label: T.ramachandranFavored, value: it.rama_favored == null ? "—" : `${fmtNum(it.rama_favored)}%` },
    { label: "Clashscore", value: fmtNum(it.clashscore, 1) },
    { label: T.bestModel, value: it.best_model ? <span className="mono">{it.best_model}</span> : "—" },
    { label: T.duration, value: fmtDuration(it.started_at, it.finished_at) },
  ];
  if (it.finished_at) items.push({ label: T.finished, value: fmtDate(it.finished_at) });
  if (m.plddt_removed) items.push({ label: T.residuesRemovedLowPLDDT, value: String(m.plddt_removed) });
  if (m.search_cached_at) items.push({ label: T.searchFromTheCache, value: fmtDate(m.search_cached_at) });
  if (m.excluded_templates) items.push({ label: T.excludedCandidates, value: T.reasonsInTheLog(m.excluded_templates) });
  return (
    <div className="shell-peek">
      {it.error && <Alert tone="err"><pre className="shell-error-text">{it.error}</pre></Alert>}
      {it.twilight ? <Alert tone="warn">{T.identityOrCoverageBelowThe}</Alert> : null}
      <DetailGrid items={items} />
      {chosen.some((t) => t.role) && (
        <div className="stack-sm">
          <h4>{T.chosenTemplates}</h4>
          <ul className="shell-file-list">
            {chosen.map((t) => <li key={t.id}><b className="mono">{t.id}</b>{t.role ? ` (${t.role})` : ""}{t.reason ? `: ${t.reason}` : ""}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

const ITEM_COLUMNS = 12;
/** template al massimo in un solo modello (services/compute._template_specs) */
const MAX_COMBINED_TEMPLATES = 10;
/** oltre questi caratteri (~2 MB) il FASTA non si mostra nel campo di testo: solo il riepilogo */
const BIG_FASTA_CHARS = 2_000_000;

function Items({ jobId, running, completed, cacheHits }: { jobId: string; running: boolean; completed: boolean; cacheHits?: number }) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState({ key: "idx", dir: "asc" });
  const [q, setQ] = useState("");
  const [view, setView] = useState<{ name: string; path: string } | null>(null);
  // pipeline M × N: filtri per sequenza e per template, solo i migliori, vista a tabella o a matrice
  const [seqFilter, setSeqFilter] = useState("");
  const [tplFilter, setTplFilter] = useState("");
  const [bestOnly, setBestOnly] = useState(false);
  const [layout, setLayout] = useState<"table" | "matrix">("table");
  const open = useExpanded<number>();
  const { data, reload } = useAsync<PipelinePage>(
    () => api.pipelineItems(jobId, { page, size, status, sort: sort.key, direction: sort.dir, q, sequence: seqFilter === "" ? undefined : Number(seqFilter), template: tplFilter === "" ? undefined : Number(tplFilter), best: bestOnly || undefined }),
    [jobId, page, size, status, sort.key, sort.dir, q, seqFilter, tplFilter, bestOnly]);
  // la pagina si ricarica quando il flusso dell'elenco segnala elementi cambiati; polling solo senza flusso
  const refresh = useThrottled(reload, 1000);
  const live = useJobsFeed((type, event) => {
    if (type === "items" ? (event as JobItemsEvent | null)?.job_id === jobId : type === "ready" || type === "resync") refresh();
  });
  useInterval(reload, running && !live ? 3000 : null);
  const wasRunning = useRef(running);
  useEffect(() => {
    // stato finale degli elementi al termine; alla ripresa, subito gli elementi rimessi in attesa
    if (wasRunning.current !== running) reload();
    wasRunning.current = running;
  }, [running, reload]);
  const parts = useMemo(() => pipelineStatusParts(data?.counts ?? {}), [data?.counts]);
  if (!data) return null;
  const counts = data.counts;
  const indices = data.items.map((it) => it.idx);
  const pairs = data.pairs;
  const sequenceCount = pairs?.sequence_count ?? pairs?.sequences.length ?? 0;
  const label = (it: PipelineItem) => (it.pair ? `${it.pair.sequence} × ${it.pair.template}` : it.name);
  const totalItems = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <Card
      icon="list"
      title={pairs ? T.resultsPerSequenceAndTemplate : T.resultsPerSequence}
      sub={searchCacheHitsLabel(cacheHits) ?? undefined}
      right={
        <>
          {data.items.length > 1 && layout === "table" && (
            <ExpandAll allOpen={indices.every((i) => open.has(i))} onExpand={() => open.expandAll(indices)} onCollapse={open.collapseAll} noun={T.rowsOfThePage} />
          )}
          {/* il file del job (tutte le righe), diverso dal CSV del grafico qui sotto */}
          <a className="btn btn-sm" href={api.pipelineCsvUrl(jobId)} title={T.downloadTheFullTableOf}>
            <Icon name="download" size={13} /> {T.pipelineTableCsv}
          </a>
          <PipelineZip jobId={jobId} running={running} />
        </>
      }
    >
      <div className="stack">
        <AutoQmeanNotice jobId={jobId} completed={completed} what={T.theZip} />
        {parts.length > 0 && (
          <StackBar parts={parts} title={pairs ? T.statusOfThePairs : T.statusOfTheSequences}
            subtitle={pairs ? T.templates(plural(sequenceCount, T.sequence2, T.sequences), pairs.templates.length, plural(totalItems, T.model, T.models)) : T.ofThePipeline(plural(data.total, T.sequence2, T.sequences))}
            filename={T.pipelineStatus(jobId.slice(0, 8))} />
        )}
        {pairs && (
          <div className="row small" style={{ gap: 12, flexWrap: "wrap" }}>
            <Segmented label={T.viewOfTheResults} value={layout} onChange={setLayout} options={[{ value: "table", label: T.table }, { value: "matrix", label: T.sequencesTemplatesMatrix }]} />
            <span className="text-2">{T.theBestOfEachSequence}</span>
          </div>
        )}
        {pairs && layout === "matrix" ? (
          <PipelineMatrix jobId={jobId} running={running} onOpen={(c, seqName, tpl) => c.best_model && setView({ name: `${seqName} × ${tpl}`, path: c.best_model })} />
        ) : (
        <>
        <div className="row">
          {["all", "completed", "running", "searching", "modeling", "pending", "failed", "filtered", "cancelled"].map((s) => {
            const n = s === "all" ? Object.values(counts).reduce((a, b) => a + b, 0) : counts[s] ?? 0;
            if (s !== "all" && !n) return null;
            return (
              <button key={s} type="button" className={`btn btn-sm ${status === s ? "btn-primary" : ""}`} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>
                {s === "all" ? T.all : STATUS_LABEL[s]} · {n}
              </button>
            );
          })}
          <input className="input input-sm right" style={{ width: 220 }} placeholder={T.searchForASequenceOr} aria-label={T.searchForASequenceOr} value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
        {pairs && (
          <div className="row small" style={{ gap: 10, flexWrap: "wrap" }}>
            {/* con migliaia di sequenze il server non ne manda i nomi: si filtra con la ricerca per nome */}
            {pairs.sequences.length > 0 ? (
              <select className="input input-sm" style={{ width: 200 }} value={seqFilter} aria-label={T.filterBySequence} onChange={(e) => { setSeqFilter(e.target.value); setPage(1); }}>
                <option value="">{T.allTheSequences(pairs.sequences.length)}</option>
                {pairs.sequences.map((n, i) => <option key={n} value={i}>{n}</option>)}
              </select>
            ) : (
              <span className="text-2">{T.forASingleOneSearch(plural(sequenceCount, T.sequence2, T.sequences))}</span>
            )}
            <select className="input input-sm" style={{ width: 200 }} value={tplFilter} aria-label={T.filterByTemplate} onChange={(e) => { setTplFilter(e.target.value); setPage(1); }}>
              <option value="">{T.allTheTemplates(pairs.templates.length)}</option>
              {pairs.templates.map((t, i) => <option key={t} value={i}>{t}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={bestOnly} onChange={(e) => { setBestOnly(e.target.checked); setPage(1); }} /> {T.onlyTheBestOfEach}</label>
          </div>
        )}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 34 }} aria-label={T.details} />
                {SORTS.map((s) => (
                  <th key={s.key} className={`sortable ${["identity", "coverage", "dope", "grade_score", "rama_favored", "clashscore"].includes(s.key) ? "num" : ""}`}
                    aria-sort={sort.key === s.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}
                    onClick={() => setSort({ key: s.key, dir: sort.key === s.key && sort.dir === "asc" ? "desc" : "asc" })}>
                    {s.label} {sort.key === s.key ? (sort.dir === "asc" ? "▲" : "▼") : ""}
                  </th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((it) => {
                const isOpen = open.has(it.idx);
                return (
                  <Fragment key={it.idx}>
                    <tr className={`clickable${isOpen ? " row-open" : ""}`} onClick={() => open.toggle(it.idx)}>
                      <td><ExpandButton open={isOpen} onClick={() => open.toggle(it.idx)} label={T.detailsOf(it.name)} /></td>
                      <td className="shell-sub">{it.idx + 1}</td>
                      <td><b>{it.pair ? it.pair.sequence : it.name}</b><div className="shell-sub">{it.length} aa</div></td>
                      <td>
                        <StatusBadge status={it.status} />
                        {it.status !== "completed" && it.stage && <div className="shell-sub ellipsis" style={{ maxWidth: 180 }} title={it.error ?? it.stage}>{it.error ?? it.stage}</div>}
                      </td>
                      <td className="nowrap" title={itemTemplatesTooltip(it)}>
                        {it.pair ? <span className="mono">{it.pair.template}</span> : itemTemplates(it).length ? itemTemplates(it).map((t, i) => (
                          <span key={t.id}>{i > 0 && <br />}{t.id}{t.role === "complementary" && <span className="shell-sub"> (compl.)</span>}</span>
                        )) : "—"}{" "}
                        {it.best_in_sequence && <Badge tone="ok" title={T.modelWithTheLowestZDOPE}>{T.best}</Badge>}
                        {it.twilight ? <Badge tone="warn" title={T.identityOrCoverageBelowTheThreshold}>{T.twilight}</Badge> : null}
                        {(it.template_source === "alphafold" || it.metrics?.template_predicted) && (
                          <Badge tone="warn" title={T.modelPredictedByAlphaFoldDb(it.metrics?.plddt_removed ? T.lowPLDDTResiduesRemoved(it.metrics.plddt_removed) : "")}>AlphaFold</Badge>
                        )}
                        {it.metrics?.search_cached_at && <Badge tone="info" title={T.templateSearchReusedFromThe(fmtDate(it.metrics.search_cached_at))}>cache</Badge>}
                        {it.evalue != null && <div className="shell-sub">E {fmtEvalue(it.evalue)}</div>}
                      </td>
                      <td className="num"><BarCell value={it.identity} /></td>
                      <td className="num"><BarCell value={it.coverage} /></td>
                      <td className="num">{fmtNum(it.dope, 0)}{it.pair && typeof it.metrics?.zdope === "number" && <div className="shell-sub">z {fmtNum(it.metrics.zdope, 2)}</div>}</td>
                      <td className="num">{it.grade ? <span className="row" style={{ justifyContent: "flex-end", gap: 6 }}><Grade grade={it.grade} /> {fmtNum(it.grade_score, 0)}</span> : "—"}</td>
                      <td className="num">{fmtNum(it.rama_favored)}</td>
                      <td className="num">{fmtNum(it.clashscore, 1)}</td>
                      <td className="nowrap" onClick={(e) => e.stopPropagation()}>
                        <PipelineItemActions jobId={jobId} item={it} onView={() => it.best_model && setView({ name: label(it), path: it.best_model })} />
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="row-detail">
                        <td colSpan={ITEM_COLUMNS}><ItemDetail item={it} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!data.items.length && <tr><td colSpan={ITEM_COLUMNS} className="text-2">{T.noItemsWithThisFilter}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="row small">
          <span className="text-2">{T.itemsPageOf(data.total, data.page, data.pages)}</span>
          <div className="right row">
            <select className="input input-sm" style={{ width: 90 }} value={size} aria-label={T.itemsPerPage} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}>
              {[10, 25, 50, 100].map((s) => <option key={s} value={s}>{T.perPage(s)}</option>)}
            </select>
            <button type="button" className="btn btn-sm" disabled={data.page <= 1} aria-label={T.previousPage} onClick={() => setPage(data.page - 1)}>‹</button>
            <button type="button" className="btn btn-sm" disabled={data.page >= data.pages} aria-label={T.nextPage} onClick={() => setPage(data.page + 1)}>›</button>
          </div>
        </div>
        </>
        )}
      </div>
      {view && <PipelineModelView jobId={jobId} name={view.name} model={view.path} onClose={() => setView(null)} />}
    </Card>
  );
}

export default function Pipeline() {
  const { projectId } = useProject();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const jobId = params.get("job");
  const [name, setName] = useState("");
  const [fasta, setFasta] = useState("");
  const [mode, setMode] = useState<TemplateMode>("auto");
  const [maxTemplates, setMaxTemplates] = useState(MAX_TEMPLATES_DEFAULT);
  const [templates, setTemplates] = useState<TemplateRef[]>([]);
  const [combination, setCombination] = useState<FixedCombination>("combined");
  const [engine, setEngine] = useState<SearchEngine>("rcsb");
  const [evalue, setEvalue] = useState(0.001);
  const [twFilter, setTwFilter] = useState(false);
  const [twIdentity, setTwIdentity] = useState(25);
  const [twCoverage, setTwCoverage] = useState(40);
  const [models, setModels] = useState(3);
  const [refinement, setRefinement] = useState("fast");
  const [quality, setQuality] = useState(true);
  const [extended, setExtended] = useState(false);
  const [qmeanOn, setQmeanOn] = useState(false);
  const [qmeanScope, setQmeanScope] = useState<"best" | "all">("best");
  // avviso per email alla fine (server di posta in Impostazioni → Notifiche email)
  const { data: notifyStatus } = useAsync(() => api.notify(), []);
  const { data: settings } = useAsync(() => api.settings(), []);
  const [notify, setNotify] = useState(false);
  const [notifyEmail, setNotifyEmail] = useState("");
  useEffect(() => { if (settings?.contact_email) setNotifyEmail((e) => e || settings.contact_email); }, [settings?.contact_email]);
  const notifyOn = notify && !!notifyStatus?.configured;
  const [parallel, setParallel] = useState(2);
  const [recompute, setRecompute] = useState(false);
  const [plddtTrim, setPlddtTrim] = useState(true);
  const [plddtMin, setPlddtMin] = useState(PLDDT_DEFAULT);
  const { data: projectSeqs } = useAsync<Sequence[]>(() => (projectId ? api.sequences(projectId) : Promise.resolve([])), [projectId]);
  const { data: library } = useAsync<TemplateItem[]>(() => api.templates(), [templates.map((t) => t.id).join(",")]);
  // la soglia pLDDT serve solo se i template possono essere modelli AlphaFold
  const predictedPossible = mode !== "fixed" ? engine === "alphafold" : hasPredictedTemplate(templates, library);
  const { data: recent, reload: reloadRecent, setData: setRecent } = useAsync<JobSummary[]>(() => api.jobs({ project_id: projectId ?? undefined, kind: "pipeline", limit: 10 }), [projectId, jobId]);
  // stato delle pipeline recenti dal flusso dell'elenco (anche quelle avviate da un'altra scheda)
  useLiveJobList(recent, setRecent, reloadRecent, (j) => j.kind === "pipeline" && (!projectId || j.project_id === projectId));
  const { job, summary, log, cancel, resume } = useJob<PipelineResult>(jobId, { withLog: true });
  // con decine di MB di FASTA il conteggio non si rifà a ogni modifica degli altri campi
  const count = useMemo(() => (fasta.match(/^>/gm) ?? []).length, [fasta]);
  const cross = mode === "fixed" && combination === "each";
  // un modello con tutti i template: al massimo 10 (MODELLER); un modello per template: nessun limite
  const tooManyCombined = mode === "fixed" && !cross && templates.length > MAX_COMBINED_TEMPLATES;
  const running = summary ? isActive(summary.status) : false;
  const wasRunning = useRef(running);
  useEffect(() => {
    if (wasRunning.current !== running) reloadRecent(); // stato aggiornato anche nell'elenco delle recenti
    wasRunning.current = running;
  }, [running, reloadRecent]);

  const doResume = async (scope: ResumeScope) => {
    const retry = scope === "failed" || summary?.status === "completed"; // da completata restano solo i falliti
    try {
      await resume(scope);
      toast.push(retry ? T.newAttemptOnTheFailed : T.pipelineResumedOnlyTheUnfinished);
    } catch (e) {
      toast.error(e);
    }
  };

  // corpo della pipeline: lo stesso per l'avvio e per i controlli preventivi (F8a)
  const body = useMemo<PipelineRequest>(() => ({
    project_id: projectId ?? undefined,
    name: name || undefined,
    fasta,
    template_mode: mode,
    max_templates: clampMaxTemplates(maxTemplates),
    templates,
    fixed_combination: combination,
    engine,
    evalue,
    twilight: { filter: twFilter, identity: twIdentity, coverage: twCoverage },
    options: { models, refinement, plddt_trim: plddtTrim, plddt_min: plddtMin },
    quality,
    extended_quality: quality && extended,
    qmean: qmeanOn,
    qmean_scope: qmeanOn && cross ? qmeanScope : "best",
    parallel,
    notify_email: notifyOn ? notifyEmail.trim() : "",
    use_cache: !recompute,
  }), [projectId, name, fasta, mode, maxTemplates, templates, combination, engine, evalue, twFilter, twIdentity, twCoverage, models, refinement, plddtTrim, plddtMin, quality, extended, qmeanOn, qmeanScope, cross, parallel, notifyOn, notifyEmail, recompute]);
  const preflight = usePreflight(useMemo(() => pipelinePreflight(body, count), [body, count]), 800);

  const submit = async () => {
    try {
      const j = await api.pipeline(body);
      setParams({ job: j.id });
      toast.push(T.pipelineStartedItContinuesEven);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <div className="page">
      <PageHead title={T.batchPipeline} lead={T.fromAMultiFastaTo} />
      <div className="split">
        <div className="stack">
          <Card icon="layers" title={T.newPipeline}>
            <div className="stack">
              <FormSection title={T.sequences2} hint={plural(count, T.sequence2, T.sequences)}>
                <Field label={T.name}><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={T.eGKinasesOfFamily} /></Field>
                <Field label={T.sequencesMultiFasta}>
                  {fasta.length > BIG_FASTA_CHARS ? (
                    // decine di MB in un campo modificabile bloccherebbero la pagina: si mostra solo il riepilogo
                    <div className="row small" style={{ gap: 10, flexWrap: "wrap" }}>
                      <span><b>{plural(count, T.sequence2, T.sequences)}</b> {T.loadedTheTextIsNot(fmtBytes(fasta.length))}</span>
                      <button type="button" className="btn btn-sm" onClick={() => setFasta("")}><Icon name="x" size={13} /> {T.clear}</button>
                    </div>
                  ) : (
                    <textarea className="input" rows={8} value={fasta} onChange={(e) => setFasta(e.target.value)} placeholder={">seq1\nMKT...\n>seq2\nMAS..."} />
                  )}
                </Field>
                <div className="row">
                  {!!projectSeqs?.length && (
                    <button type="button" className="btn btn-sm" title={T.theSequencesImportedFromUniProt} onClick={() => setFasta(projectSeqs.map((s) => `>${pipelineFastaName(s)}\n${s.sequence}`).join("\n"))}>
                      <Icon name="dna" size={14} /> {T.projectSequencesAction(projectSeqs.length)}
                    </button>
                  )}
                  <SequenceFileButton onLoaded={(parsed) => setFasta(recordsToFasta(parsed.records))}>{T.loadFromAFile}</SequenceFileButton>
                  <span className="small text-2">{T.multiFastaGenBankUniProtAlso}</span>
                </div>
              </FormSection>
              <FormSection title="Template">
                <Segmented label={T.choiceOfTheTemplates} value={mode} onChange={setMode} options={[{ value: "auto", label: T.automaticSearch }, { value: "multi", label: T.severalComplementaryTemplates }, { value: "fixed", label: T.fixedTemplate }]} />
                {mode !== "fixed" ? (
                  <>
                    {mode === "multi" && (
                      <>
                        <Field label={T.maximumTemplatesPerSequence(MAX_TEMPLATES_MIN, MAX_TEMPLATES_MAX)}>
                          <input className="input" type="number" min={MAX_TEMPLATES_MIN} max={MAX_TEMPLATES_MAX} value={maxTemplates} onChange={(e) => setMaxTemplates(Number(e.target.value))} onBlur={() => setMaxTemplates(clampMaxTemplates(maxTemplates))} />
                        </Field>
                        <Disclosure title={T.howTheComplementaryTemplatesAre}>
                          <p>
                            {T.theFirstIsTheTemplate}
                          </p>
                        </Disclosure>
                      </>
                    )}
                    <div className="grid grid-2">
                      <Field label={T.engine} hint={remoteSearchNotice(engine) ?? undefined}>
                        <select className="input" value={engine} onChange={(e) => setEngine(e.target.value as SearchEngine)}>
                          <option value="rcsb">{T.rcsbFast}</option>
                          <option value="ncbi">{T.ncbiBlastSlow}</option>
                          <option value="local">{T.localBlast}</option>
                          <option value="mmseqs">{T.localMMseqs2}</option>
                          <option value="alphafold">{T.alphaFoldDbPredictedModels}</option>
                        </select>
                      </Field>
                      <Field label={T.maximumEValue}>
                        <select className="input" value={evalue} onChange={(e) => setEvalue(Number(e.target.value))}>
                          {[1e-10, 1e-5, 1e-3, 0.01, 0.1, 1].map((v) => <option key={v} value={v}>{v >= 0.01 ? v : v.toExponential(0)}</option>)}
                        </select>
                      </Field>
                    </div>
                    {engine === "alphafold" && (
                      <Alert tone="info">
                        {T.modelsPredictedByAlphaFoldDb}<span className="mono">&gt;sp|P69905|HBA_HUMAN</span>{T.addedByUseTheProject}
                      </Alert>
                    )}
                    {/* le scelte correnti restano nel riepilogo anche a sezione chiusa */}
                    <Disclosure title={T.twilightZoneAndSearchCache}
                      extra={`${twFilter ? T.skipsBelowPercentIdPercent(twIdentity, twCoverage) : T.modelsEvenBelowTheThreshold} · ${recompute ? T.recomputesTheSearches : T.reusesTheSearchesAlreadyDone}`}>
                      <div className="stack-sm">
                        <label className="check"><input type="checkbox" checked={twFilter} onChange={(e) => setTwFilter(e.target.checked)} /> {T.skipTheSequencesInThe}</label>
                        <div className="grid grid-2">
                          <Field label={T.minimumIdentityPercent}><input className="input" type="number" value={twIdentity} onChange={(e) => setTwIdentity(Number(e.target.value))} /></Field>
                          <Field label={T.minimumCoveragePercent}><input className="input" type="number" value={twCoverage} onChange={(e) => setTwCoverage(Number(e.target.value))} /></Field>
                        </div>
                        <span className="small text-2">{T.withTheFilterDisabledSequences}</span>
                        <RecomputeOption checked={recompute} onChange={setRecompute} label={T.recomputeTheSearchesIgnoringThe} />
                        <span className="small text-2">{T.whenYouRunTheSame}</span>
                      </div>
                    </Disclosure>
                  </>
                ) : (
                  <>
                    <TemplatePicker value={templates} onChange={setTemplates} max={cross ? Number.POSITIVE_INFINITY : MAX_COMBINED_TEMPLATES} />
                    <Segmented label={T.templatesUse} value={combination} onChange={setCombination} options={[
                      { value: "combined", label: T.oneModelWithAllThe },
                      { value: "each", label: T.oneModelForEachTemplate },
                    ]} />
                    {cross ? (
                      <span className="small text-2">
                        {T.eachPairHasItsOwn(count && templates.length ? T.onePerPair(plural(count, T.sequence2, T.sequences), plural(templates.length, T.template, T.templates2), plural(count * templates.length, T.model, T.models)) : T.eachSequenceIsModeledOn)}
                      </span>
                    ) : (
                      <span className="small text-2">{T.theChosenTemplatesAreUsed(MAX_COMBINED_TEMPLATES)}</span>
                    )}
                    {tooManyCombined && <Alert tone="warn">{T.oneModelWithAllTheTemplates(MAX_COMBINED_TEMPLATES)}</Alert>}
                  </>
                )}
              </FormSection>
              <FormSection title={T.modelingAndQuality}>
                <div className="grid grid-3">
                  <Field label={T.models2}><input className="input" type="number" min={1} max={50} value={models} onChange={(e) => setModels(Number(e.target.value))} /></Field>
                  <Field label={T.refinement}>
                    <select className="input" value={refinement} onChange={(e) => setRefinement(e.target.value)}>
                      <option value="very_fast">{T.veryFast}</option>
                      <option value="fast">{T.fast}</option>
                      <option value="normal">Standard</option>
                      <option value="thorough">{T.thorough}</option>
                    </select>
                  </Field>
                  <Field label={T.inParallel} hint={T.noMoreThanTheParallel}><input className="input" type="number" min={1} max={256} value={parallel} onChange={(e) => setParallel(Number(e.target.value))} /></Field>
                </div>
                {predictedPossible && <PlddtOption enabled={plddtTrim} threshold={plddtMin} onEnabled={setPlddtTrim} onThreshold={setPlddtMin} />}
                <label className="check"><input type="checkbox" checked={quality} onChange={(e) => setQuality(e.target.checked)} /> {cross ? T.qualityAnalysisOfTheModel : T.qualityAnalysisOfTheBest}</label>
                {quality && <label className="check"><input type="checkbox" checked={extended} onChange={(e) => setExtended(e.target.checked)} /> {T.includeProcheckAndProSAIi}</label>}
                <label className="check"><input type="checkbox" checked={qmeanOn} onChange={(e) => setQmeanOn(e.target.checked)} /> {T.oneJobPerModelLocally(cross && qmeanScope === "all" ? T.computeQmeanOnAllThe : T.computeQmeanOnTheBest)}</label>
                {qmeanOn && cross && (
                  <div className="stack-sm" role="radiogroup" aria-label={T.modelsOnWhichToCompute} style={{ marginLeft: 24 }}>
                    <label className="check"><input type="radio" name="qmean-scope" checked={qmeanScope === "best"} onChange={() => setQmeanScope("best")} /> {T.onlyTheBestOfEachSequence(plural(count, T.computation, T.computations))}</label>
                    <label className="check"><input type="radio" name="qmean-scope" checked={qmeanScope === "all"} onChange={() => setQmeanScope("all")} /> {T.allTheSequenceTemplatePairs(plural(count * templates.length, T.computation, T.computations))}</label>
                  </div>
                )}
                <NotifyOption status={notifyStatus ?? null} enabled={notify} email={notifyEmail} onEnabled={setNotify} onEmail={setNotifyEmail} afterQmean={qmeanOn} />
              </FormSection>
              {/* controlli preventivi: licenza, motore e database, tempi e limiti dei servizi, spazio */}
              <PreflightPanel state={preflight} />
              <LaunchButton preflight={preflight} disabled={count < 1 || (mode === "fixed" && !templates.length) || tooManyCombined || (notifyOn && !isEmail(notifyEmail))} onLaunch={submit}>{T.startPipeline}</LaunchButton>
            </div>
          </Card>
          <Card icon="activity" title={T.recentPipelines}>
            {!recent?.length ? <p className="small text-2">{T.noPipelines}</p> : (
              <div className="shell-recent">
                {recent.map((r) => (
                  <button key={r.id} type="button" className={r.id === jobId ? "on" : ""} aria-current={r.id === jobId || undefined} onClick={() => setParams({ job: r.id })}>
                    <StatusBadge status={r.status} />
                    <span className="ellipsis" title={r.title}>{r.title}</span>
                    <span className="when">{relTime(r.created_at)}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
        <div className="stack">
          {jobId ? (
            <>
              <JobPanel summary={summary} log={log} onCancel={cancel} resume={job} onResume={doResume} />
              <Items key={jobId} jobId={jobId} running={running} completed={summary?.status === "completed"} cacheHits={job?.id === jobId ? job.result?.search_cache_hits : undefined} />
            </>
          ) : <Card><Empty icon="layers" title={T.startAPipelineOrOpen}>{T.statusLiveLogAndResults}</Empty></Card>}
        </div>
      </div>
    </div>
  );
}
