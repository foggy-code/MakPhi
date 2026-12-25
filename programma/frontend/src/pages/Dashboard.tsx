import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { Example, JobSummary, Sequence, SystemInfo, SystemStats } from "../api/types";
import { Icon } from "../components/Icon";
import { LabelEditor } from "../components/Labels";
import { Badge, Card, Disclosure, Empty, Progress, Stat, StatusBadge } from "../components/ui";
import { useProject, useToast } from "../lib/context";
import { fmtBytes, fmtEta, isActive, KIND_LABEL, relTime } from "../lib/format";
import { useAsync, useLiveJobList, useVisibleInterval } from "../lib/hooks";
import { flowProgress, greeting, jobCounts, kindBreakdown, nextFlowStep, plural, type JobCounts, type JobGroup } from "../lib/shellView";
import { itemLabels } from "../lib/tags";
import { DASHBOARD as T } from "../text/pages/dashboard";

const FLOW = [
  { to: "/sequences", icon: "dna", title: T.sequence, text: T.importTheTargetProteinFrom },
  { to: "/search", icon: "search", title: "Template", text: T.searchForHomologousStructuresIn, viaPipeline: T.completedPipelinesTheySearchFor },
  { to: "/alignment", icon: "align", title: T.alignment, text: T.compareSequencesAndStructuresRefine },
  { to: "/modeling", icon: "cube", title: T.model, text: T.buildThe3dModelsWith },
  { to: "/quality", icon: "shield", title: T.quality, text: T.validateWithRamachandranClashesDope, viaPipeline: T.completedPipelinesTheyAnalyzeThe },
];

/** job letti per gli indicatori (i più recenti del progetto); i job recenti mostrati sono i primi */
const JOB_LIMIT = 200;
const RECENT = 8;

/** Utilizzo di una risorsa: barra colorata per soglia (oltre 75% attenzione, oltre 90% critico). */
function Meter({ percent }: { percent: number }) {
  const tone = percent > 90 ? " err" : percent > 75 ? " warn" : "";
  return (
    <div className={`shell-meter${tone}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
      <div style={{ width: `${Math.max(1, Math.min(100, percent))}%` }} />
    </div>
  );
}

/** Dettaglio di un indicatore: job completati per tipo e falliti della famiglia. */
function GroupDetail({ counts, group, capped }: { counts: JobCounts; group: JobGroup; capped: boolean }) {
  const kinds = kindBreakdown(counts, group);
  return (
    <>
      {kinds.length ? kinds.map((k) => <span key={k.kind}>{k.label}: <b>{k.count}</b></span>) : <span>{T.noCompletedJobs}</span>}
      {counts.failed[group] > 0 && <span>{T.failed} <b>{counts.failed[group]}</b></span>}
      {capped && <span>{T.countOverTheLastJobs(JOB_LIMIT)}</span>}
    </>
  );
}

export default function Dashboard() {
  const { project, projectId, reload: reloadProjects } = useProject();
  const toast = useToast();
  const navigate = useNavigate();
  const { data: info } = useAsync<SystemInfo>(() => api.systemInfo(), []);
  const { data: examples } = useAsync<Example[]>(() => api.examples(), []);
  const { data: jobs, reload: reloadJobs, setData: setJobs } = useAsync<JobSummary[]>(() => api.jobs({ project_id: projectId ?? undefined, limit: JOB_LIMIT }), [projectId]);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // job del progetto dal flusso dell'elenco; CPU, memoria e disco restano periodici (fermi con la scheda nascosta)
  const live = useLiveJobList(jobs, setJobs, reloadJobs, (j) => !projectId || j.project_id === projectId);
  useVisibleInterval(() => {
    api.stats().then(setStats).catch(() => undefined);
    if (!live) reloadJobs();
  }, 5000);
  const counts = useMemo(() => (jobs ? jobCounts(jobs) : null), [jobs]);
  const progress = counts ? flowProgress(project, counts) : null;
  const next = progress ? nextFlowStep(progress) : -1;
  const capped = (jobs?.length ?? 0) >= JOB_LIMIT;
  const activeJobs = jobs?.filter((j) => isActive(j.status)) ?? [];

  const addExample = async (ex: Example) => {
    if (!projectId) return;
    setBusy(ex.name);
    try {
      let added: Sequence | null = null;
      if (ex.sequence) {
        added = await api.addSequence(projectId, ex.name, ex.sequence, T.example);
      } else if (ex.accession) {
        const entry = await api.uniprot(ex.accession);
        added = await api.addSequence(projectId, entry.entry_name || ex.name, entry.sequence, "uniprot", { accession: entry.accession, reviewed: entry.reviewed, protein: entry.protein_name });
      }
      reloadProjects();
      if (ex.template && added) {
        // esempio con template: scaricato nella libreria e preselezionato, con il trasferimento dei ligandi attivo
        await api.fetchTemplate(ex.template.id);
        toast.push(T.addedToTheProjectTemplate(ex.title, ex.template.id));
        navigate(`/modeling?seq=${encodeURIComponent(added.id)}&t=${encodeURIComponent(`${ex.template.id}:${ex.template.chains.join("")}`)}&lig=1`);
        return;
      }
      toast.push(T.addedToTheProject(ex.title));
      navigate("/sequences");
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(null);
    }
  };

  const tools = info ? Object.entries(info.tools) : [];
  const slots = stats?.cpu_slots?.total ? stats.cpu_slots : null;
  const toolsReady = tools.filter(([, t]) => t.available).length;
  return (
    <div className="page">
      <section className="shell-hero" aria-label={T.welcome}>
        <div>
          <span className="shell-eyebrow">{T.projectOverview(greeting(new Date().getHours()))}</span>
          <h1>{project ? project.name : "MakPhi"}</h1>
          <p className="lead">
            {T.homologyModelingOfProteinsFrom}
          </p>
          {/* stella ed etichette del progetto attivo (F8b) */}
          {projectId && <LabelEditor key={projectId} type="project" id={projectId} initial={itemLabels(project)} onChange={() => reloadProjects().catch(() => undefined)} />}
        </div>
        <div className="actions">
          <Link className="btn btn-primary" to="/wizard" title={T.guidedProcedureSequenceTemplateAlignment}>
            <Icon name="wand" /> {T.guidedNewModel}
          </Link>
          <Link className="btn" to="/modeling">
            <Icon name="cube" /> {T.newModel}
          </Link>
          <Link className="btn btn-ghost" to="/pipeline">
            <Icon name="layers" /> Pipeline
          </Link>
        </div>
      </section>

      <div className="grid grid-4">
        <Stat label={T.activeJobs} tone={activeJobs.length ? "accent" : undefined}
          value={counts ? activeJobs.length : "—"}
          note={stats ? T.inAllProjects(plural(stats.active_jobs, T.active, T.active)) : T.inTheProject}
          detail={activeJobs.length ? (
            <>
              {activeJobs.slice(0, 5).map((j) => (
                <span key={j.id}><Link to={`/jobs?id=${j.id}`}>{j.title || KIND_LABEL[j.kind]}</Link>{j.stage ? ` · ${j.stage}` : ""}</span>
              ))}
              {activeJobs.length > 5 && <span>{T.andMoreSeeJobs(activeJobs.length - 5)}</span>}
            </>
          ) : undefined} />
        <Stat label={T.modelingJobs} tone={counts?.done.model ? "ok" : undefined} value={counts ? counts.done.model : "—"}
          note={counts?.failed.model ? plural(counts.failed.model, T.failed2, T.failed2) : T.completedInTheProject}
          detail={counts ? <GroupDetail counts={counts} group="model" capped={capped} /> : undefined} />
        <Stat label={T.analyses} tone={counts?.done.analysis ? "info" : undefined} value={counts ? counts.done.analysis : "—"}
          note={T.qualityPocketsElectrostaticsPredictions}
          detail={counts ? <GroupDetail counts={counts} group="analysis" capped={capped} /> : undefined} />
        <Stat label={T.sequences} value={project?.sequences ?? "—"}
          note={project ? `${plural(project.documents ?? 0, T.document, T.documents)} · ${plural(project.jobs ?? 0, T.job, T.jobs2)}` : T.inTheProject} />
      </div>

      <div className="grid grid-5">
        {FLOW.map((f, i) => {
          const step = progress?.[i];
          const state = step && step.count > 0 ? " done" : i === next ? " next" : "";
          return (
            <Link key={f.to} to={f.to} className={`card shell-step${state}`}>
              <div className="shell-step-head">
                <span className="n">{step && step.count > 0 ? <Icon name="check" size={14} /> : i + 1}</span>
                <Icon name={f.icon} />
                <b>{f.title}</b>
              </div>
              <p>{f.text}</p>
              {step && (
                <div className="shell-step-foot">
                  {step.count > 0 ? <Badge tone="ok">{step.label}</Badge> : i === next ? <Badge tone="accent">{T.nextStep}</Badge> : <Badge>{T.toDo}</Badge>}
                  {step.pipelines > 0 && <Badge title={f.viaPipeline}>{plural(step.pipelines, T.pipeline, T.pipelines)}</Badge>}
                </div>
              )}
            </Link>
          );
        })}
      </div>

      <div className="grid grid-2">
        <Card icon="activity" title={T.recentJobsOfTheProject} right={<Link className="btn btn-sm btn-ghost" to="/jobs">{T.allJobs} <Icon name="chevron" size={13} /></Link>}>
          {!jobs?.length ? (
            <Empty icon="activity" title={T.noJobsYet}>{T.startATemplateSearchOr}</Empty>
          ) : (
            <div className="shell-job-list">
              {jobs.slice(0, RECENT).map((j) => (
                <Link key={j.id} to={`/jobs?id=${j.id}`} className="shell-job-row">
                  <StatusBadge status={j.status} />
                  <span className="title" title={j.title}>{j.title ? <>{j.title}<small>{KIND_LABEL[j.kind]}</small></> : KIND_LABEL[j.kind]}</span>
                  <span className="when" title={isActive(j.status) ? fmtEta(j.eta_seconds) ?? undefined : undefined}>{relTime(j.created_at)}</span>
                  {isActive(j.status) && <Progress value={j.progress} indeterminate={j.progress < 0.03} />}
                </Link>
              ))}
            </div>
          )}
        </Card>

        <Card icon="flask" title={T.startFromAnExample} sub={T.addsTheSequenceToThe}>
          <div className="stack-sm">
            {examples?.map((ex) => (
              <div key={ex.name} className="row card flat" style={{ padding: "10px 12px" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{ex.title}</b> {ex.accession && <Badge>{ex.accession}</Badge>} {ex.template && <Badge tone="info" title={ex.template.note}>template {ex.template.id}</Badge>}
                  <div className="small text-2">{ex.note}</div>
                  {ex.template && <div className="small text-2">Template: {ex.template.note}.</div>}
                </div>
                <button type="button" className="btn btn-sm" disabled={busy !== null} onClick={() => addExample(ex)} aria-label={T.exampleAction(ex.title)}>
                  {busy === ex.name ? "…" : T.verbUse}
                </button>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-2">
        <Card icon="settings" title={T.availableEngines} right={<Link className="btn btn-sm btn-ghost" to="/settings?tab=tools">{T.configure}</Link>}>
          {!info ? (
            <Progress value={0} indeterminate />
          ) : (
            <div className="stack">
              <div className="row">
                <span className={`grade ${info.modeller.available ? "grade-ok" : "grade-err"}`}>
                  <Icon name={info.modeller.available ? "check" : "x"} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <b>MODELLER {info.modeller.version ?? ""}</b>
                  <div className="small text-2">
                    {info.modeller.available ? T.interpreter(info.modeller.python) : T.notFoundModelingAndDope}
                  </div>
                </div>
              </div>
              <Disclosure title={T.externalTools} extra={T.ofInstalled(toolsReady, tools.length)}>
                <div className="stack-sm">
                  <div className="shell-tools">
                    {tools.map(([key, t]) => (
                      <div key={key} className={`row${t.available ? "" : " off"}`} title={t.path ?? T.notInstalled}>
                        <span className="dot" style={{ color: t.available ? "var(--ok)" : "var(--muted)" }} />
                        <span>{t.label}</span>
                      </div>
                    ))}
                  </div>
                  <p className="small text-2">
                    {T.withoutExternalToolsMakPhiUses}
                  </p>
                </div>
              </Disclosure>
            </div>
          )}
        </Card>
        <Card icon="monitor" title={T.computerResources} sub={T.updatedEvery5Seconds}>
          {!stats ? (
            <Progress value={0} indeterminate />
          ) : (
            <div className="grid grid-2">
              <Stat label="CPU" value={<>{stats.cpu_percent.toFixed(0)}<small>%</small></>}
                note={<><Meter percent={stats.cpu_percent} />{T.coresParallelJobs(stats.cpu_count, info?.workers ?? "?")}</>} />
              <Stat label={T.memory} value={<>{stats.memory.percent.toFixed(0)}<small>%</small></>}
                note={<><Meter percent={stats.memory.percent} />{T.of(fmtBytes(stats.memory.used), fmtBytes(stats.memory.total))}</>}
                detail={<span>{T.makPhiServer} <b>{fmtBytes(stats.process_memory)}</b></span>} />
              <Stat label={T.dataDisk} value={<>{stats.disk.percent.toFixed(0)}<small>%</small></>}
                note={<><Meter percent={stats.disk.percent} />{T.freeOf(fmtBytes(stats.disk.free), fmtBytes(stats.disk.total))}</>}
                detail={<span>{T.temporaryFilesAndCachesAre} <Link to="/settings?tab=storage">{T.settingsSpace}</Link>.</span>} />
              <Stat label={T.computeSlots} value={slots ? <>{Math.min(slots.used, slots.total)}<small> {T.of2(slots.total)}</small></> : "—"}
                note={slots ? <><Meter percent={(Math.min(slots.used, slots.total) / slots.total) * 100} />{slots.waiting ? plural(slots.waiting, T.processWaiting, T.processesWaiting) : T.noProcessWaiting}</> : T.notReportedByTheServer}
                detail={<span>{T.theComputingProgramsOfAll} <Link to="/settings">{T.settings}</Link>.</span>} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
