// «Riesegui da pacchetto» (F9.4): caricamento e verifica di un pacchetto di riproducibilità, anteprima del manifest,
// controlli preventivi, avvio e rapporto del confronto. Logica pura in lib/rerun.ts.
import { Fragment, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { JobSummary, PackageSummary, RerunResult } from "../api/types";
import { Icon } from "../components/Icon";
import { JobPanel } from "../components/JobPanel";
import { LaunchButton, PreflightPanel, usePreflight } from "../components/Preflight";
import { Alert, Badge, Card, Disclosure, DropZone, Empty, PageHead, Spinner, StatusBadge } from "../components/ui";
import { useProject, useToast } from "../lib/context";
import { fmtBytes, fmtDate, relTime } from "../lib/format";
import { useAsync, useJob } from "../lib/hooks";
import {
  contentText, FILE_STATUS_LABEL, FILE_STATUS_TONE, fileDetail, fmtDelta, fmtValue, paramRows, rerunPreflight, ROLE_LABEL,
  scientificLine, sortFiles, toleranceText, VERDICT_HELP, VERDICT_LABEL, VERDICT_TONE, versionRows,
} from "../lib/rerun";
import { RERUN as T } from "../text/pages/rerun";

function ManifestPreview({ summary }: { summary: PackageSummary }) {
  const versions = versionRows(summary, summary.current);
  const params = paramRows(summary.params);
  const seeds = Object.entries(summary.seeds ?? {}).filter(([k]) => k !== "note");
  return (
    <div className="stack">
      <dl className="kv">
        <dt>{T.computation}</dt><dd>{summary.kind_label} · <b>{summary.job.title || summary.job.id}</b></dd>
        <dt>{T.originalJob}</dt><dd className="mono">{summary.job.id}</dd>
        <dt>{T.finished}</dt><dd>{fmtDate(summary.job.finished_at ?? null)}{summary.job.duration_seconds != null ? T.sOfComputation(fmtValue(summary.job.duration_seconds)) : ""}</dd>
        <dt>{T.package}</dt><dd>{T.created(fmtDate(summary.created_at), contentText(summary.files.by_role), fmtBytes(summary.files.bytes))}</dd>
        {seeds.length > 0 && <><dt>{T.randomSeeds}</dt><dd className="mono">{seeds.map(([k, v]) => `${k} ${fmtValue(v)}`).join(" · ")}</dd></>}
        {summary.cache?.result_from_cache && <><dt>Cache</dt><dd>{T.theOriginalResultCameFrom(fmtDate(summary.cache.cached_at))}</dd></>}
        <dt>{T.fingerprint}</dt><dd className="mono tiny" title={T.sha256OfTheManifest}>{summary.manifest_sha256.slice(0, 16)}…</dd>
      </dl>
      {typeof summary.seeds?.note === "string" && <p className="small text-2">{summary.seeds.note}</p>}
      <div>
        <h4 style={{ marginBottom: 6 }}>{T.versions}</h4>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{T.component}</th><th>{T.inThePackage}</th><th>{T.here}</th></tr></thead>
            <tbody>
              {versions.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td className="mono small">{r.packaged}</td>
                  <td className="mono small">{r.same ? r.current : <Badge tone="warn" title={T.differentVersionAWarningNot}>{r.current}</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {params.length > 0 && (
        <Disclosure title={T.jobParameters} extra={T.entries(Object.keys(summary.params ?? {}).length)}>
          <dl className="kv shell-kv-params">
            {params.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}
          </dl>
        </Disclosure>
      )}
      {summary.remote.length > 0 && (
        <div className="stack-sm">
          <h4 style={{ margin: 0 }}>{T.inputsFromRemoteServices}</h4>
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            {summary.remote.map((r, i) => <li key={i}>{r.service}: {r.what} ({r.date ? fmtDate(r.date) : T.unknownDate})</li>)}
          </ul>
        </div>
      )}
      <Disclosure title={T.packageFiles} extra={`${summary.files.count} · ${fmtBytes(summary.files.bytes)}`}>
        <div className="table-wrap" style={{ maxHeight: 260, overflowY: "auto" }}>
          <table className="table">
            <tbody>
              {summary.files.list.map((f) => (
                <tr key={f.path}><td className="mono small">{f.path}</td><td className="shell-sub">{ROLE_LABEL[f.role] ?? f.role}</td><td className="num small">{fmtBytes(f.size)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Disclosure>
    </div>
  );
}

/** Il job originale del pacchetto è in questa installazione? null mentre si verifica; un 404 (pacchetto di un altro
 *  computer, job eliminato) dà false: l'id resta come testo, senza un link a una pagina vuota. */
function useLocalJob(id: string | null | undefined): boolean | null {
  const { data, error } = useAsync<boolean>(async () => (id ? !!(await api.jobStatus(id)) : false), [id]);
  return error ? false : data;
}

function RerunReport({ jobId, result }: { jobId: string; result: RerunResult }) {
  const local = useLocalJob(result.original.job_id);
  const files = sortFiles(result.files);
  const c = result.counts;
  return (
    <Card
      icon="compare"
      title={T.comparisonWithThePackage}
      right={
        <>
          <a className="btn btn-sm" href={api.jobFileUrl(jobId, result.report_file, true)} title={T.readableReportSavedInThe}><Icon name="file" size={13} /> {T.report}</a>
          <a className="btn btn-sm" href={api.archiveUrl(jobId)}><Icon name="download" size={13} /> {T.archive}</a>
        </>
      }
    >
      <div className="stack">
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Badge tone={VERDICT_TONE[result.verdict]} title={VERDICT_HELP[result.verdict]}>{VERDICT_LABEL[result.verdict]}</Badge>
          <span style={{ flex: 1 }}>{result.summary}</span>
        </div>
        <p className="small text-2" style={{ margin: 0 }}>
          {T.jobPackage} {local ? <Link to={`/jobs?id=${result.original.job_id}`} className="mono">{result.original.job_id}</Link> : <span className="mono" title={local === false ? T.jobNotPresentInThis : undefined}>{result.original.job_id}</span>}{T.finishedWithMakPhiRerunWith(local === false ? T.notInThisInstallation : "", result.original.title, fmtDate(result.original.finished_at), result.original.makphi ?? "?", result.makphi, fmtValue(result.duration_seconds))} <span className="mono">{result.folder}/</span>.
        </p>
        {result.warnings.length > 0 && (
          <Alert tone="warn">
            <ul style={{ margin: 0, paddingLeft: 18 }}>{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
          </Alert>
        )}
        {result.scientific && (
          <Alert tone={result.scientific.within ? "info" : "err"}>
            <div className="stack-sm">
              <span>{result.scientific.text}</span>
              <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{result.scientific.checks.map((x, i) => <li key={i}>{scientificLine(x)}</li>)}</ul>
            </div>
          </Alert>
        )}
        {result.structures.length > 0 && (
          <div>
            <h4 style={{ marginBottom: 6 }}>{T.structuresCoordinatesWithoutSuperposition}</h4>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{T.file}</th><th className="num">{T.commonAtoms}</th><th className="num">RMSD (Å)</th><th className="num">{T.backbone}</th><th className="num">{T.maximumDeviation}</th><th /></tr></thead>
                <tbody>
                  {result.structures.map((s) => (
                    <tr key={s.path}>
                      <td className="mono small">{s.path}</td>
                      <td className="num">{s.coordinates.common} / {s.coordinates.atoms}</td>
                      <td className="num">{fmtValue(s.coordinates.rmsd)}</td>
                      <td className="num">{fmtValue(s.coordinates.backbone_rmsd ?? null)}</td>
                      <td className="num" title={s.coordinates.max_atom ?? undefined}>{fmtValue(s.coordinates.max_deviation)}</td>
                      <td>{s.coordinates.within ? <Badge tone="ok">{T.withinTheTolerance}</Badge> : <Badge tone="err">{T.beyond}</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {result.metrics.map((section) => (
          <div key={section.title}>
            <h4 style={{ marginBottom: 6 }}>{section.title}</h4>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{T.metric}</th><th className="num">{T.original}</th><th className="num">{T.rerun}</th><th className="num">{T.difference}</th></tr></thead>
                <tbody>
                  {section.rows.map((r) => (
                    <tr key={r.key} style={r.within ? undefined : { background: "var(--err-soft)" }}>
                      <td>{r.label}</td>
                      <td className="num mono small">{fmtValue(r.original)}</td>
                      <td className="num mono small">{fmtValue(r.rerun)}</td>
                      <td className="num small">{r.within ? <span className="text-2">{fmtDelta(r) || T.same}</span> : <Badge tone="err">{fmtDelta(r) || T.different}</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
        <Disclosure title={T.files} extra={T.identicalEquivalentDifferentMissingExtra(c.identical, c.equivalent, c.different, c.missing, c.extra)}
          defaultOpen={c.different + c.missing + c.extra > 0}>
          {files.length > 0 ? (
            <div className="table-wrap" style={{ maxHeight: 320, overflowY: "auto" }}>
              <table className="table">
                <tbody>
                  {files.map((f) => (
                    <tr key={f.path}>
                      <td style={{ width: 110 }}><Badge tone={FILE_STATUS_TONE[f.status]}>{FILE_STATUS_LABEL[f.status]}</Badge></td>
                      <td className="mono small">{f.path}{!f.principal && <span className="shell-sub"> {T.secondary}</span>}</td>
                      <td className="small text-2">{fileDetail(f)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <span>{T.noFilesToCompare}</span>}
        </Disclosure>
        <p className="small text-2">{toleranceText(result.tolerance)}</p>
      </div>
    </Card>
  );
}

function RerunJob({ id, onStatus }: { id: string; onStatus: (status: string) => void }) {
  const { job, summary, log, cancel } = useJob<RerunResult>(id, { withLog: true });
  const status = summary?.status ?? "";
  useEffect(() => {
    if (status) onStatus(status); // l'elenco delle riesecuzioni recenti si aggiorna a fine job
  }, [status, onStatus]);
  if (!summary) return <Card><div className="row"><Spinner /> {T.loadingTheRerun}</div></Card>;
  return (
    <div className="stack">
      <JobPanel summary={summary} log={log} onCancel={cancel} />
      {summary.kind !== "rerun" && <Alert tone="warn">{T.jobIsNotARerun(id)}</Alert>}
      {summary.status === "completed" && job?.result && summary.kind === "rerun" && <RerunReport jobId={id} result={job.result} />}
    </div>
  );
}

export default function Rerun() {
  const { projectId } = useProject();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const jobId = params.get("job");
  const [summary, setSummary] = useState<PackageSummary | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const preflight = usePreflight(rerunPreflight(summary), 200);
  const [jobStatus, setJobStatus] = useState("");
  const { data: recent } = useAsync<JobSummary[]>(() => api.jobs({ kind: "rerun", limit: 10 }), [jobId, jobStatus]);

  const load = async (file: File) => {
    setLoading(true);
    setError(null);
    setSummary(null);
    setFileName(file.name);
    try {
      setSummary(await api.inspectPackage(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };
  const launch = async () => {
    if (!summary) return;
    const job = await api.rerunPackage({ packageId: summary.package_id, projectId });
    setParams({ job: job.id });
    toast.push(T.rerunStartedAtTheEnd);
  };

  return (
    <div className="page">
      <PageHead title={T.rerunFromPackage}
        lead={T.uploadAReproducibilityPackageJobs} />
      <div className="split">
        <div className="stack">
          <Card icon="upload" title={T.package}>
            <div className="stack">
              <DropZone accept=".zip,application/zip" onFile={load}
                label={loading ? <span className="row" style={{ gap: 6, justifyContent: "center" }}><Spinner /> {T.verifying(fileName)}</span>
                  : fileName && summary ? <>{T.package} <b>{fileName}</b> {T.verifiedChooseAnotherOneOr}</> : <>{T.chooseTheZipPackageOr}</>} />
              {error && <Alert tone="err">{T.packageRejected(error)}</Alert>}
              {summary && <ManifestPreview summary={summary} />}
              {summary && !summary.rerun.supported && <Alert tone="err">{summary.rerun.reason}</Alert>}
              {summary?.rerun.supported && (
                <>
                  <PreflightPanel state={preflight} />
                  <LaunchButton preflight={preflight} onLaunch={launch}>{T.rerunAndCompare}</LaunchButton>
                </>
              )}
              <p className="small text-2">
                {T.theModellerScriptsOfThe} <span className="mono">{T.pythonProgrammaMakphiPyRerun}</span> {T.fromTheMakPhiFolder}
              </p>
            </div>
          </Card>
          <Card icon="activity" title={T.recentReruns}>
            {!recent?.length ? <p className="small text-2">{T.noReruns}</p> : (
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
          {jobId ? <RerunJob key={jobId} id={jobId} onStatus={setJobStatus} />  : <Card><Empty icon="refresh" title={T.uploadAPackageToRerun}>{T.atTheEndOfThe}</Empty></Card>}
        </div>
      </div>
    </div>
  );
}
