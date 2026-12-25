// Schede delle Impostazioni: licenze, database, strumenti, spazio, file temporanei e pulizia dei job.
import { useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import type { DatabaseStatus, JobSummary, LicenseStatus, SelfTestResult, Settings, SystemInfo, UniclustDatabase } from "../api/types";
import { useProject, useToast } from "../lib/context";
import { fmtBytes } from "../lib/format";
import { extractModellerKey } from "../lib/files";
import { notifySystemChanged, useAsync, useJob } from "../lib/hooks";
import { fmtSeconds, licenseWarnings, qmeanMemoryNote } from "../lib/status";
import { TextFileButton } from "./FileLoad";
import { Icon } from "./Icon";
import { JobCleanupDialog } from "./JobCleanupDialog";
import { StackBar } from "./charts";
import { JobPanel } from "./JobPanel";
import { Alert, Badge, Card, Disclosure, DropZone, Field, Spinner, Stat } from "./ui";
import { SETTINGS_PANELS as T } from "../text/components/settingsPanels";

/** Avvia un job di servizio (database, verifica) e ne mostra l'avanzamento. */
function useServiceJob<R>(onDone?: (r: R | null) => void) {
  const toast = useToast();
  const [jobId, setJobId] = useState<string | null>(null);
  const { job, summary, cancel } = useJob<R>(jobId);
  const notified = useRef<string | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    if (!job || job.id === notified.current || !["completed", "failed", "cancelled"].includes(job.status)) return;
    notified.current = job.id;
    if (job.status === "completed") done.current?.(job.result);
    else if (job.error) toast.error(new Error(job.error));
  }, [job, toast]);
  const start = (fn: () => Promise<JobSummary>) => fn().then((j) => setJobId(j.id)).catch(toast.error);
  const running = !!summary && ["queued", "running", "cancelling"].includes(summary.status);
  return { start, job, summary, cancel, running, jobId };
}

// ---------------------------------------------------------------------------------------------- licenze
export function LicensesPanel() {
  const toast = useToast();
  const { data, setData, loading } = useAsync<LicenseStatus>(() => api.licenses(), []);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <div className="empty"><Spinner label={T.loadingTheLicenses} /></div>;
  if (!data) return null;
  const update = (s: LicenseStatus) => {
    setData(s);
    notifySystemChanged();
  };
  const saveKey = async () => {
    setBusy(true);
    try {
      update(await api.setModellerKey(key));
      setKey("");
      toast.push(T.modellerKeyVerifiedAndSaved);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const m = data.modeller;
  const p = data.prosa;
  return (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <div className="stack">
        {licenseWarnings(data).map((w, i) => <Alert key={i} tone="warn">{w}</Alert>)}
        <Card icon="cube" title="MODELLER" sub={T.freeAcademicLicense}>
          <div className="stack">
            {m.available ? (
              <Alert tone="ok">
                {T.modellerReady(m.version)}{" "}
                {m.source === "file" && <>{T.keySavedInTheData}<span className="mono">{m.masked}</span>).</>}
                {m.source === "env" && <>{T.keyProvidedByTheServer}</>}
                {!m.source && <>{T.keyAlreadyPresentInThe}</>}
              </Alert>
            ) : (
              <Alert tone="err">{m.configured ? T.theCurrentKeyIsNot(m.message ?? "") : T.noLicenseKeyModelingCannot}</Alert>
            )}
            <Field label={m.configured ? T.replaceTheKey : T.modellerLicenseKey} hint={<>{T.itIsFreeForAcademic} <a href="https://salilab.org/modeller/registration.html" target="_blank" rel="noreferrer">salilab.org/modeller</a>{T.makPhiTestsItWithModeller}</>}>
              <div className="row">
                <input className="input mono" style={{ flex: 1 }} value={key} onChange={(e) => setKey(e.target.value)} placeholder="MODELXXXX" autoComplete="off" spellCheck={false} />
                <button className="btn btn-primary" onClick={saveKey} disabled={busy || key.trim().length < 4}>{busy ? <Spinner /> : <Icon name="check" size={14} />} {T.verifyAndSave}</button>
              </div>
            </Field>
            <div className="row">
              <TextFileButton
                accept=".txt,.key,.py,.env,.eml,.msg,text/plain"
                onText={(text) => {
                  const found = extractModellerKey(text);
                  if (found) { setKey(found); toast.push(T.keyReadFromTheFile, "info"); }
                  else toast.push(T.thereIsNoRecognizableModeller, "warn");
                }}
              >
                {T.readTheKeyFromA}
              </TextFileButton>
              <span className="small text-2">{T.textFileSavedRegistrationEmail}</span>
            </div>
            {m.source === "file" && (
              <button className="btn btn-sm btn-ghost" style={{ alignSelf: "start" }} onClick={() => api.removeModellerKey().then(update).catch(toast.error)}>
                <Icon name="trash" size={13} /> {T.removeTheSavedKey}
              </button>
            )}
          </div>
        </Card>
        <Card icon="shield" title="PROCHECK">
          {data.procheck.installed
            ? <Alert tone="ok">{T.procheckIsInstalledNoKey}</Alert>
            : <Alert tone="info">{T.procheckIsNotIncludedIn}</Alert>}
        </Card>
      </div>
      <Card icon="activity" title="ProSA II 2003" sub={T.licenseBoundToTheMac}>
        <div className="stack">
          {!p.installed && <Alert tone="info">{T.proSAIsNotIncludedIn}</Alert>}
          {p.license ? (
            <>
              <dl className="kv">
                <dt>{T.program}</dt><dd>{p.program}</dd>
                <dt>{T.expiration}</dt><dd>{p.expires}</dd>
                <dt>{T.macOfTheLicense}</dt><dd className="mono">{p.mac_required}</dd>
                <dt>{T.macOfTheContainer}</dt><dd className="mono">{p.mac_current ?? "—"} {p.mac_ok ? <Badge tone="ok">{T.matches}</Badge> : <Badge tone="warn">{T.different}</Badge>}</dd>
              </dl>
              {!p.mac_ok && <Alert tone="warn">{T.quitMakPhiAndReopenIt}</Alert>}
              <button className="btn btn-sm btn-ghost" style={{ alignSelf: "start" }} onClick={() => api.removeProsaLicense().then(update).catch(toast.error)}>
                <Icon name="trash" size={13} /> {T.removeTheLicense}
              </button>
            </>
          ) : (
            <p className="small text-2">{T.uploadThe} <span className="mono">{T.licenseDBFile}</span> {T.receivedByEmailFromProSA}</p>
          )}
          {p.error && <Alert tone="err">{p.error}</Alert>}
          <DropZone accept="*" label={p.license ? T.replaceTheLicenseDBFile : T.dragTheLicenseDBFileHere} onFile={(f) => api.uploadProsaLicense(f).then((s) => { update(s); toast.push(T.proSALicenseSaved); }).catch(toast.error)} />
          <p className="small text-2">{T.theLicensesStayInThe}</p>
        </div>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- database
export function DatabasesPanel() {
  const { data, reload } = useAsync<DatabaseStatus>(() => api.databases(), []);
  const svc = useServiceJob(() => reload());
  if (!data) return <div className="empty"><Spinner label={T.loadingTheDatabases} /></div>;
  const q = data.qmean;
  return (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <div className="stack">
        {svc.summary && <JobPanel summary={svc.summary} onCancel={svc.cancel} compact />}
        <Card icon="library" title="pdbaa (BLAST+)" sub={T.pdbSequencesForTheLocal} right={<Badge tone={data.pdbaa.usable ? "ok" : "info"}>{data.pdbaa.usable ? T.present : T.missing}</Badge>}>
          <div className="stack">
            {data.pdbaa.usable
              ? <Alert tone="ok">{T.databasePresent(fmtBytes(data.pdbaa.size), data.pdbaa.updated ? T.updatedOn(data.pdbaa.updated) : "")}</Alert>
              : <Alert tone="info">{T.databaseMissingTheLocalSearch}</Alert>}
            <button type="button" className="btn" style={{ alignSelf: "start" }} disabled={svc.running} onClick={() => svc.start(api.updatePdbaa)}>
              <Icon name="download" size={14} /> {data.pdbaa.usable ? T.updateFromNcbi : T.downloadFromNcbi}
            </button>
            <p className="small text-2">{T.about05GbIn}</p>
          </div>
        </Card>
        <Card icon="search" title="MMseqs2" sub={T.fastLocalSearch} right={<Badge tone={data.mmseqs.usable ? (data.mmseqs.indexed_here ? "ok" : "info") : "warn"}>{data.mmseqs.usable ? (data.mmseqs.indexed_here ? T.readyWithIndex : T.ready) : T.toBePrepared}</Badge>}>
          <div className="stack">
            {data.mmseqs.usable ? (
              <Alert tone={data.mmseqs.indexed_here ? "ok" : "info"}>
                {T.databaseReady(fmtBytes(data.mmseqs.size), data.mmseqs.indexed_here ? T.fastIndexPresentOnThis(fmtBytes(data.mmseqs.index_size)) : T.theFastIndexIsMissing)}
              </Alert>
            ) : <Alert tone="info">{T.mMseqs2DatabaseNotPreparedYet}</Alert>}
            <div className="row">
              <button type="button" className="btn" disabled={svc.running || !data.pdbaa.usable} onClick={() => svc.start(api.buildMmseqs)}>
                <Icon name="refresh" size={14} /> {data.mmseqs.usable ? T.recreateFromPdbaa : T.prepareMMseqs2}
              </button>
              {data.mmseqs.usable && !data.mmseqs.indexed_here && (
                <button type="button" className="btn btn-primary" disabled={svc.running} onClick={() => svc.start(api.indexMmseqs)}>
                  <Icon name="play" size={12} /> {T.createFastIndex}
                </button>
              )}
            </div>
            <p className="small text-2">{T.theDatabase140MbIs}</p>
          </div>
        </Card>
      </div>
      <UniclustCard status={q} running={svc.running} onConvert={(id) => svc.start(() => api.convertUniclust(id))}
        onLocal={(id, action) => svc.start(() => api.uniclustLocal(id, action))} onChanged={reload} />
    </div>
  );
}

/** Stato della copia locale degli indici (solo quando serve o esiste). */
function LocalCopyNote({ db }: { db: UniclustDatabase }) {
  const local = db.local;
  if (!local) return null;
  if (local.state === "copying") {
    return <div className="tiny">{T.copyingTheIndexesPercent(Math.round((local.progress ?? 0) * 100))}</div>;
  }
  if (local.state === "ready") {
    return <div className="tiny" style={{ color: "var(--ok)" }}>{T.indexesOnThisComputer(fmtBytes(local.used))}</div>;
  }
  if (local.state === "stale") {
    return <div className="tiny" style={{ color: "var(--warn)" }}>{T.localCopyToBeUpdated}</div>;
  }
  if (db.shared && db.state !== "incomplete") {
    return <div className="tiny" style={{ color: "var(--warn)" }}>{T.sharedDiskHHblitsIsSlow(fmtBytes(local.size))}</div>;
  }
  return null;
}

const UNICLUST_STATE: Record<UniclustDatabase["state"], { label: string; tone: "ok" | "warn" | "err" | "info" }> = {
  ready: { label: T.ready, tone: "ok" },
  needs_conversion: { label: T.toBeConverted, tone: "warn" },
  converting: { label: T.conversionRunning, tone: "info" },
  incomplete: { label: T.incomplete, tone: "err" },
};

/** UniClust30/UniRef30: versioni trovate sul disco esterno, scelta della versione, conversione dei formati vecchi. */
function UniclustCard({ status: q, running, onConvert, onLocal, onChanged }: {
  status: DatabaseStatus["qmean"];
  running: boolean;
  onConvert: (id: string) => void;
  onLocal: (id: string, action: "copy" | "remove") => void;
  onChanged: () => void;
}) {
  const toast = useToast();
  const { data: settings, setData: setSettings } = useAsync<Settings>(() => api.settings(), []);
  const choose = (value: string) =>
    api.saveSettings({ qmean_uniclust: value })
      .then((s) => { setSettings(s); onChanged(); toast.push(value ? T.uniClust30VersionSet : T.theMostRecentReadyVersion); })
      .catch(toast.error);
  const dbs = q.databases ?? [];
  const ready = dbs.filter((d) => d.state === "ready");
  return (
    <Card icon="layers" title={T.uniClust30UniRef30ForLocalQmean} sub={T.anyVersionFromTheExternal}
      right={<Badge tone={q.available ? "ok" : "warn"}>{q.available ? T.localQmeanReady : T.notAvailable}</Badge>}>
      <div className="stack">
        {q.available ? (
          <Alert tone="ok">
            {T.localQmeanUses} <b>{q.uniclust?.prefix}</b>{q.uniclust?.version ? ` (${q.uniclust.version})` : ""}.{" "}
            {q.uniclust?.hhm === false && T.theDatabaseHasNoHmm}
            {q.qmtl?.present ? T.qmtlQMEANDisCoIsUsed(q.qmtl.version) : T.qmtlMissingTheQmeanMethod}
          </Alert>
        ) : (
          <Alert tone="warn">{q.message ?? T.localQmeanNotAvailable}</Alert>
        )}
        {qmeanMemoryNote(q) && <div className="small text-2">{qmeanMemoryNote(q)}</div>}
        {q.uniclust?.memory_message && (
          <Alert tone={q.uniclust.memory === "insufficient" ? "err" : "warn"}>
            {q.uniclust.memory === "swap" && <>{q.uniclust.memory_message}<br /></>}
            <span className="small">
              {T.windowsInTheFile} <span className="mono">%UserProfile%\.wslconfig</span> {T.write} <span className="mono">[wsl2]</span> e
              {" "}<span className="mono">memory=…GB</span> {T.theValueGivenIfThe} <span className="mono">wsl --shutdown</span> {T.andRestartDockerDesktopMacOS}
            </span>
          </Alert>
        )}
        {dbs.length > 0 && (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{T.version}</th><th>{T.format}</th><th className="num">{T.size}</th><th>{T.status}</th></tr></thead>
                <tbody>
                  {dbs.map((d) => (
                    <tr key={d.id} className={d.id === q.selected ? "selected" : ""}>
                      <td>
                        <b>{d.name}</b> {d.id === q.selected && <Badge tone="accent">{T.inUse}</Badge>}
                        <div className="shell-sub">{d.family}{d.version ? ` · ${d.version}` : ""}{d.hhm ? "" : T.withoutHmm}{d.cs219_source === "converted" ? T.cs219Recreated : ""}</div>
                        {d.problems.map((p, i) => <div key={i} className="tiny" style={{ color: "var(--err)" }}>{p}</div>)}
                        <LocalCopyNote db={d} />
                        <div className="row" style={{ gap: 6, marginTop: 6 }}>
                          {d.state === "needs_conversion" && (
                            <button type="button" className="btn btn-sm" disabled={running} onClick={() => onConvert(d.id)} title={T.recreatesTheCs219FileFor}>
                              <Icon name="refresh" size={12} /> {T.convert}
                            </button>
                          )}
                          {d.state !== "incomplete" && d.local && d.local.state !== "copying" && d.local.state !== "ready" && (d.shared || d.local.state === "stale") && (
                            <button type="button" className={`btn btn-sm${d.id === q.selected && d.state === "ready" ? " btn-primary" : ""}`} disabled={running}
                              onClick={() => onLocal(d.id, "copy")}
                              title={T.copiesTheIndexesAndCs219(fmtBytes(d.local.size))}>
                              <Icon name="download" size={12} /> {T.copyTheIndexes(fmtBytes(d.local.size))}
                            </button>
                          )}
                          {d.local && (d.local.state === "ready" || d.local.state === "stale") && (
                            <button type="button" className="btn btn-sm btn-ghost" disabled={running} onClick={() => onLocal(d.id, "remove")} title={T.deletesTheLocalCopyAnd}
                              aria-label={T.deleteTheLocalCopyOf(d.name)}>
                              <Icon name="trash" size={12} />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="small">{d.format}</td>
                      <td className="num small">{fmtBytes(d.size)}</td>
                      <td><Badge tone={UNICLUST_STATE[d.state].tone}>{UNICLUST_STATE[d.state].label}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Field label={T.versionToUse} hint={T.automaticTheMostRecentReady}>
              <select className="input" value={settings?.qmean_uniclust ?? ""} onChange={(e) => choose(e.target.value)} disabled={!settings}>
                <option value="">{T.automaticTheMostRecentReadyOne}</option>
                {ready.map((d) => <option key={d.id} value={d.id}>{d.name}{d.version ? ` · ${d.version}` : ""}</option>)}
              </select>
            </Field>
            {dbs.some((d) => d.shared) && (
              <Disclosure title={T.sharedDiskAndCopyOf}>
                {T.theDiskReachesTheContainer} <b>{T.copyTheIndexes2}</b> {T.bringsOnlyTheIndexesAnd}
              </Disclosure>
            )}
            {dbs.some((d) => d.state === "needs_conversion") && (
              <Disclosure title={T.conversionOfTheOldFormats}>
                {T.theVersionsInHhSuite}
              </Disclosure>
            )}
          </>
        )}
        {(q.archives ?? []).map((a) => (
          <Alert key={a.file} tone="warn">{T.foundTheArchive} <span className="mono">{a.file}</span> {T.butItIsNotExtracted(fmtBytes(a.size))} <span className="mono">tar -xzf</span>{T.andRestartMakPhi}</Alert>
        ))}
        {(q.unsupported ?? []).map((u) => <Alert key={u.file} tone="warn"><span className="mono">{u.file}</span>: {u.reason}</Alert>)}
        {(q.local_orphans ?? []).map((o) => (
          <Alert key={o.id} tone="info">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>{T.localCopyOf} <span className="mono">{o.id}</span> {T.theDatabaseIsNotConnected(fmtBytes(o.size))}</span>
              <button type="button" className="btn btn-sm btn-ghost" disabled={running} onClick={() => onLocal(o.id, "remove")}><Icon name="trash" size={12} /> {T.delete}</button>
            </div>
          </Alert>
        ))}
        <Disclosure title={T.howToConnectTheDatabase} defaultOpen={!q.available && !dbs.length}>
          <div className="step-list">
            <div className="step"><span className="n">1</span><div className="small">{T.connectTheDiskWithUniClust30}</div></div>
            <div className="step"><span className="n">2</span><div className="small">{T.startOrRestartMakPhiWith}</div></div>
            <div className="step"><span className="n">3</span><div className="small">{T.optionalAFolderWithThe}</div></div>
          </div>
        </Disclosure>
        <Disclosure title={T.calibrationOfQmeanAndUse}>
          {T.qmeanIsCalibratedByIts}
        </Disclosure>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------- strumenti
const STATUS_ICON = { ok: "check", missing: "info", error: "alert" } as const;
const STATUS_COLOR = { ok: "var(--ok)", missing: "var(--muted)", error: "var(--err)" } as const;

export function ToolsPanel({ info, onRefresh }: { info: SystemInfo | null; onRefresh: () => void }) {
  const [result, setResult] = useState<SelfTestResult | null>(null);
  const svc = useServiceJob<SelfTestResult>((r) => setResult(r));
  const tools = info ? Object.entries(info.tools) : [];
  return (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <Card icon="check" title={T.installationCheck} sub={T.everyToolTestedOnUbiquitin} right={<button type="button" className="btn btn-primary btn-sm" disabled={svc.running} onClick={() => svc.start(api.selftest)}>{svc.running ? <Spinner /> : <Icon name="play" size={12} />} {T.start}</button>}>
        <div className="stack">
          {svc.running && svc.summary && <JobPanel summary={svc.summary} onCancel={svc.cancel} compact />}
          {result ? (
            <>
              <div className="check-list">
                {result.checks.map((c) => (
                  <div key={c.tool} className="check-row">
                    <span style={{ color: STATUS_COLOR[c.status] }}><Icon name={STATUS_ICON[c.status]} size={15} /></span>
                    <b>{c.tool}</b>
                    <span className="small text-2">{c.detail}</span>
                    <span className="shell-sub">{fmtSeconds(c.seconds)}</span>
                  </div>
                ))}
              </div>
              <p className="small">{T.workingNotAvailableWithErrors(result.counts.ok, result.counts.missing, result.counts.error)}</p>
            </>
          ) : !svc.running && <p className="small text-2">{T.testsModellerDsspBlastMMseqs2}</p>}
        </div>
      </Card>
      <Card icon="settings" title={T.detectedTools} sub={info ? T.ofInstalled(tools.filter(([, t]) => t.available).length, tools.length) : undefined}
        right={<button type="button" className="btn btn-sm" onClick={onRefresh}><Icon name="refresh" size={13} /> {T.detect}</button>}>
        {info && (
          <div className="table-wrap">
            <table className="table">
              <tbody>
                {tools.map(([k, t]) => (
                  <tr key={k}>
                    <td>
                      <span className="row" style={{ gap: 6 }}><span className="dot" style={{ color: t.available ? "var(--ok)" : "var(--muted)" }} /><b>{t.label}</b></span>
                      <div className="shell-sub">{t.use}</div>
                    </td>
                    <td className="small">{t.available ? <span className="mono tiny">{t.path}</span> : <span className="shell-sub">{T.notInstalledTheBuiltIn}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------- spazio
/** Spazio massimo della cache dei calcoli (MB): limiti e predefinito di compute_cache_max_mb nel server. */
const COMPUTE_CACHE_MB = { min: 100, max: 102400, default: 2048 };

/**
 * Voci dell'occupazione: chiave del server, nome, dove si trova, colore nella barra della composizione (niente colori di
 * errore per voci normali; tutti almeno 3:1 sul pannello in entrambi i temi).
 */
const STORAGE_LABELS: [string, string, string, string][] = [
  ["jobs", T.jobResults, T.dataFolder, "var(--accent)"],
  ["templates", T.templateLibrary, T.dataFolder, "var(--info)"],
  ["databases", T.localDatabases, T.dataFolder, "var(--accent-2)"],
  ["uploads", T.uploadedFiles, T.dataFolderAutomaticCleanup, "var(--ok)"],
  ["cache", T.remoteServiceCache, T.dataFolderAutomaticCleanup, "var(--warn)"],
  ["compute_cache", T.computationCache, T.searchesAndAlignmentsAutomaticCleanup, "var(--strand)"],
  ["database_file", T.projectDatabase, T.dataFolder, "var(--helix)"],
  ["backups", T.databaseBackups, T.dataFolderCreatedAtEach, "color-mix(in srgb, var(--info) 50%, var(--muted))"],
  ["scratch", T.temporaryWorkArea, T.dockerVolumeEmptiedAtEach, "var(--muted)"],
  ["local_cache", T.localIndexes, T.dockerVolumeOfThisComputer, "color-mix(in srgb, var(--accent-2) 50%, var(--helix))"],
];

export function StoragePanel({ form, set, info }: { form: Settings; set: <K extends keyof Settings>(k: K, v: Settings[K]) => void; info: SystemInfo | null }) {
  const toast = useToast();
  const { reload: reloadProjects } = useProject();
  const { data: storage, reload } = useAsync<Record<string, number>>(() => api.storage(), []);
  const [cleaning, setCleaning] = useState(false);
  const [jobCleanup, setJobCleanup] = useState(false);
  const entries = storage ? STORAGE_LABELS.filter(([k]) => k in storage) : [];
  const total = entries.reduce((sum, [k]) => sum + (storage?.[k] ?? 0), 0);
  const parts = entries.filter(([k]) => (storage?.[k] ?? 0) > 0)
    .map(([k, label, , color]) => ({ label: `${label} (${fmtBytes(storage?.[k])})`, value: ((storage?.[k] ?? 0) / total) * 100, color }));
  const clean = async () => {
    setCleaning(true);
    try {
      const r = await api.cleanup();
      const rest = r.jobs ? T.removedTheLeftoversOf(r.jobs, r.jobs === 1 ? T.deletedJob : T.deletedJobs) : "";
      toast.push(T.cleanupCompletedFreed(fmtBytes(r.freed_bytes), rest));
      reload();
    } catch (e) {
      toast.error(e);
    } finally {
      setCleaning(false);
    }
  };
  return (
    <div className="grid grid-2" style={{ alignItems: "start" }}>
      <div className="stack">
        <Card icon="folder" title={T.diskUsage} sub={storage ? T.inAll(fmtBytes(total)) : undefined}
          right={<button type="button" className="btn btn-sm" onClick={clean} disabled={cleaning} title={T.deletesExpiredUploadedFilesExpired}>{cleaning ? <Spinner /> : <Icon name="trash" size={13} />} {T.cleanTemporaryFiles}</button>}>
          {storage ? (
            <div className="stack">
              {total > 0 && <StackBar parts={parts} title={T.compositionOfTheSpace} titleHidden subtitle={T.dataFolderAndDockerVolumes} filename="makphi_space" />}
              <div className="grid grid-2">
                {entries.map(([k, label, note]) => (
                  <Stat key={k} label={label} value={<span style={{ fontSize: 16 }}>{fmtBytes(storage[k])}</span>} note={note} />
                ))}
              </div>
            </div>
          ) : <div className="empty"><Spinner label={T.readingTheDiskUsage} /></div>}
        </Card>
        <Card icon="trash" title={T.jobsAndProjects}>
          <div className="stack">
            <Stat label={T.jobResults} value={<span style={{ fontSize: 16 }}>{storage ? fmtBytes(storage.jobs) : "—"}</span>} />
            <p className="small text-2">
              {T.jobResultsAreDeletedOnly}
            </p>
            <button type="button" className="btn" style={{ justifySelf: "start" }} onClick={() => setJobCleanup(true)}>
              <Icon name="trash" size={14} /> {T.deleteJobs}
            </button>
          </div>
        </Card>
      </div>
      <div className="stack">
        <Card icon="save" title={T.temporaryFilesAndResults}>
          <div className="stack">
            <p className="small text-2">
              {T.computationsRunInTheTemporary}
            </p>
            <label className="check">
              <input type="checkbox" checked={form.keep_intermediates} onChange={(e) => set("keep_intermediates", e.target.checked)} />
              {T.alsoKeepTheIntermediateModeller}
            </label>
            <label className="check">
              <input type="checkbox" checked={form.compute_cache} onChange={(e) => set("compute_cache", e.target.checked)} />
              {T.reuseTheResultsAlreadyComputed}
            </label>
            {/* quando un risultato viene riusato e come ricalcolare: sempre visibile accanto alla scelta */}
            <p className="small text-2">
              {T.anIdenticalComputationSameSequence}
            </p>
            <Field label={T.maximumSizeOfTheComputation} hint={T.fromToMb100Gb(COMPUTE_CACHE_MB.min, COMPUTE_CACHE_MB.max, COMPUTE_CACHE_MB.default)}>
              <input className="input" type="number" min={COMPUTE_CACHE_MB.min} max={COMPUTE_CACHE_MB.max} value={form.compute_cache_max_mb}
                onChange={(e) => set("compute_cache_max_mb", Number(e.target.value))} />
            </Field>
            <Field label={T.retentionOfTheFilesUploaded} hint={T.n0KeepForeverJobResults}>
              <input className="input" type="number" min={0} max={3650} value={form.uploads_retention_days} onChange={(e) => set("uploads_retention_days", Number(e.target.value))} />
            </Field>
          </div>
        </Card>
        <Card icon="info" title={T.installation}>
          {info && (
            <dl className="kv">
              <dt>{T.version}</dt><dd>{T.makPhi(info.version, info.runtime?.image ? T.image(info.runtime.image) : "")}</dd>
              <dt>{T.execution}</dt><dd>{T.python(info.runtime?.container ? T.dockerContainer : T.native, info.python)} {info.runtime?.arch}</dd>
              <dt>{T.access}</dt><dd>{info.runtime?.auth ? T.protectedByAKeyServer : T.localWithoutSignIn}</dd>
              <dt>{T.dataFolder2}</dt><dd className="mono">{info.data_dir}</dd>
            </dl>
          )}
        </Card>
      </div>
      {jobCleanup && (
        <JobCleanupDialog initial={{ scope: "all" }} onClose={() => setJobCleanup(false)}
          onCleaned={() => { reload(); reloadProjects().catch(() => undefined); }} />
      )}
    </div>
  );
}
