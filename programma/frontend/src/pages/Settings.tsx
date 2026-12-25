import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { Settings, SystemInfo } from "../api/types";
import { Icon } from "../components/Icon";
import { NotifyCard } from "../components/NotifyCard";
import { DatabasesPanel, LicensesPanel, StoragePanel, ToolsPanel } from "../components/SettingsPanels";
import { Alert, Badge, Card, Disclosure, Field, PageHead, Spinner, Tabs } from "../components/ui";
import { useToast } from "../lib/context";
import { notifySystemChanged } from "../lib/hooks";
import { ESMFOLD_MAX_LENGTH, ESMFOLD_PUBLIC_URL } from "../lib/predict";
import { SETTINGS as T } from "../text/pages/settings";

type Tab = "general" | "licenses" | "databases" | "tools" | "storage";
const TABS: { value: Tab; label: string }[] = [
  { value: "general", label: T.general },
  { value: "licenses", label: T.licenses },
  { value: "databases", label: T.databases },
  { value: "tools", label: T.tools },
  { value: "storage", label: T.spaceAndTemporaryFiles },
];

/** Lunghezza massima della sequenza: limiti e predefinito di max_sequence_length nel server (config.SEQUENCE_MAX_*). */
const SEQUENCE_MAX = { min: 100, max: 9999, default: 5000 };
const SEQUENCE_MAX_HINT = T.fromToThePdbFormat(SEQUENCE_MAX.min, SEQUENCE_MAX.max, SEQUENCE_MAX.default)
  + T.appliesToModelingSearchAlignment;

export default function SettingsPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.value === params.get("tab")) ? params.get("tab") : "general") as Tab;
  const [form, setForm] = useState<Settings | null>(null);
  // ultima versione salvata: le modifiche non salvate si segnalano accanto a «Salva»
  const [saved, setSaved] = useState<Settings | null>(null);
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    api.settings().then((s) => {
      setForm(s);
      setSaved(s);
    }).catch(toast.error);
    api.systemInfo().then(setInfo).catch(toast.error);
  }, [toast]);
  if (!form) return <div className="empty"><Spinner label={T.loadingTheSettings} /></div>;
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setForm({ ...form, [k]: v });
  const dirty = !!saved && JSON.stringify(form) !== JSON.stringify(saved);
  const save = async () => {
    try {
      const next = await api.saveSettings(form);
      setForm(next);
      setSaved(next);
      toast.push(T.settingsSaved);
      setInfo(await api.systemInfo(true));
      notifySystemChanged();
    } catch (e) {
      toast.error(e);
    }
  };
  const verify = async () => {
    setChecking(true);
    try {
      await api.saveSettings({ modeller_python: form.modeller_python });
      setSaved((s) => s && { ...s, modeller_python: form.modeller_python });
      setInfo(await api.systemInfo(true));
      notifySystemChanged();
    } catch (e) {
      toast.error(e);
    } finally {
      setChecking(false);
    }
  };
  const container = !!info?.runtime?.container;
  const saves = tab === "general" || tab === "storage";
  return (
    <div className="page">
      <PageHead
        title={T.settings}
        lead={T.licensesDatabasesToolsAndBehavior}
        actions={saves ? (
          <>
            {dirty && <Badge tone="warn">{T.unsavedChanges}</Badge>}
            <button type="button" className="btn btn-primary" onClick={save} disabled={!dirty}><Icon name="save" /> {T.save}</button>
          </>
        ) : undefined}
      />
      <Tabs value={tab} tabs={TABS} onChange={(t) => setParams(t === "general" ? {} : { tab: t }, { replace: true })} />
      <div>
        {tab === "licenses" && <LicensesPanel />}
        {tab === "databases" && <DatabasesPanel />}
        {tab === "tools" && <ToolsPanel info={info} onRefresh={() => api.systemInfo(true).then(setInfo).catch(toast.error)} />}
        {tab === "storage" && <StoragePanel form={form} set={set} info={info} />}
        {tab === "general" && (
          <div className="shell-settings-grid">
            <div className="stack">
              <Card icon="cube" title="MODELLER" collapsible storageKey="settings.modeller"
                right={info && <Badge tone={info.modeller.available ? "ok" : "err"}>{info.modeller.available ? T.ready(info.modeller.version) : T.notUsable}</Badge>}>
                <div className="stack">
                  {info && (info.modeller.available ? (
                    <Alert tone="ok">MODELLER {info.modeller.version} {T.readyPython} {info.modeller.python_version}).</Alert>
                  ) : (
                    <Alert tone="err">
                      {T.modellerIsNotUsable(container ? T.enterTheLicenseKeyIn : T.attempts)}
                      {!container && (
                        <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                          {info.modeller.attempts.map((a, i) => <li key={i} className="small"><span className="mono">{a.python}</span>: {a.error}</li>)}
                        </ul>
                      )}
                    </Alert>
                  ))}
                  <button type="button" className="btn btn-sm" style={{ alignSelf: "start" }} onClick={() => setParams({ tab: "licenses" })}>
                    <Icon name="shield" size={13} /> {T.manageTheLicenses}
                  </button>
                  {!container && (
                    // in modalità server come l'indirizzo di ESMFold: lo sceglie l'amministratore sul server, il server rifiuta una
                    // modifica. Il campo c'è solo in esecuzione nativa, dove server.env non conta (lo leggono gli avviatori dei
                    // container): la nota nomina la variabile d'ambiente, come il messaggio del backend (MODELLER_PYTHON_LOCKED)
                    <Field label={T.pythonInterpreterWithModellerNative} hint={info?.runtime?.auth
                      ? T.inServerModeTheAdministrator
                      : T.leaveEmptyToUseThe}>
                      <div className="row">
                        <input className="input mono" style={{ flex: 1 }} value={form.modeller_python} onChange={(e) => set("modeller_python", e.target.value)} placeholder="(automatic)"
                          readOnly={!!info?.runtime?.auth} />
                        <button type="button" className="btn" onClick={verify} disabled={checking}>{checking ? <Spinner /> : <Icon name="refresh" size={14} />} {T.check}</button>
                      </div>
                    </Field>
                  )}
                </div>
              </Card>
              <Card icon="activity" title={T.execution} collapsible storageKey="settings.execution">
                <div className="stack">
                  <div className="grid grid-2">
                    <Field label={T.parallelComputingJobs} hint={T.n0Automatic(info?.workers ?? T.cores1)}>
                      <input className="input" type="number" min={0} max={256} value={form.max_workers} onChange={(e) => set("max_workers", Number(e.target.value))} />
                    </Field>
                    <Field label={T.timeoutPerProcessMinutes} hint={T.modellerAndExternalTools}>
                      <input className="input" type="number" min={1} max={1440} value={form.job_timeout_minutes} onChange={(e) => set("job_timeout_minutes", Number(e.target.value))} />
                    </Field>
                    <Field label={T.maximumSequenceLengthResidues} hint={SEQUENCE_MAX_HINT}>
                      <input className="input" type="number" min={SEQUENCE_MAX.min} max={SEQUENCE_MAX.max} value={form.max_sequence_length}
                        onChange={(e) => set("max_sequence_length", Number(e.target.value))} />
                    </Field>
                    <Field label={T.defaultSearchEngine}>
                      <select className="input" value={form.default_search_engine} onChange={(e) => set("default_search_engine", e.target.value as Settings["default_search_engine"])}>
                        <option value="rcsb">{T.rcsbFastOnline}</option>
                        <option value="ncbi">NCBI BLAST (online)</option>
                        <option value="local">{T.localBlastPdbaa}</option>
                        <option value="mmseqs">{T.localMMseqs2Pdbaa}</option>
                      </select>
                    </Field>
                    <Field label={T.procheckPostScriptPlots} hint={T.theProcheckMetricsAllRemain}>
                      <select className="input" value={form.procheck_plots} onChange={(e) => set("procheck_plots", e.target.value as Settings["procheck_plots"])}>
                        <option value="all">{T.allAbout37Mb}</option>
                        <option value="ramachandran">{T.ramachandranOnlyAbout01}</option>
                        <option value="none">{T.none}</option>
                      </select>
                    </Field>
                  </div>
                  <Disclosure title={T.howTheComputationsAreShared}>
                    {T.theNumberOfParallelJobs}
                  </Disclosure>
                </div>
              </Card>
              <NotifyCard contactEmail={saved?.contact_email ?? form.contact_email} />
            </div>
            <div className="stack">
              <Card icon="shield" title={T.qmeanAndRemoteServices} collapsible storageKey="settings.qmean"
                right={<Badge tone={form.qmean_mode === "local" ? "info" : "warn"}>{form.qmean_mode === "local" ? T.local : "SWISS-MODEL"}</Badge>}>
                <div className="stack">
                  <Field label={T.whereToComputeQmean} hint={T.locallyItNeedsTheDisk}>
                    <select className="input" value={form.qmean_mode} onChange={(e) => set("qmean_mode", e.target.value as Settings["qmean_mode"])}>
                      <option value="local">{T.locallyUniClust30UniRef30OnThe}</option>
                      <option value="remote">{T.onSwissModel}</option>
                    </select>
                  </Field>
                  {form.qmean_mode === "local" && (
                    <label className="check">
                      <input type="checkbox" checked={form.qmean_fallback_remote} onChange={(e) => set("qmean_fallback_remote", e.target.checked)} />
                      {T.fallbackToSwissModelIf}
                    </label>
                  )}
                  {form.qmean_fallback_remote && form.qmean_mode === "local" && !(form.qmean_remote && form.contact_email) && (
                    <Alert tone="warn">{T.theFallbackWorksOnlyWith}</Alert>
                  )}
                  <Field label={T.maximumTimeForALocal} hint={T.hHblitsOnUniClust30FromAn}>
                    <input className="input" type="number" min={5} max={1440} value={form.qmean_timeout_minutes} onChange={(e) => set("qmean_timeout_minutes", Number(e.target.value))} />
                  </Field>
                  <Field label={T.contactEmail} hint={T.sentToNcbiGoodUsage}>
                    <input className="input" type="email" value={form.contact_email} onChange={(e) => set("contact_email", e.target.value)} placeholder={T.nameUniversityEdu} />
                  </Field>
                  <label className="check">
                    <input type="checkbox" checked={form.qmean_remote} onChange={(e) => set("qmean_remote", e.target.checked)} />
                    {T.allowSendingTheModelsTo}
                  </label>
                  {/* cosa lascia il computer: sempre visibile accanto al consenso */}
                  <p className="small text-2">
                    {T.theCoordinatesLeaveTheComputer}
                  </p>
                </div>
              </Card>
              {/* F9.3: predizione esterna come controllo di plausibilità */}
              <Card icon="compare" title={T.structurePredictionESMFold} collapsible storageKey="settings.esmfold"
                right={<Badge tone={form.esmfold_remote ? "ok" : undefined}>{form.esmfold_remote ? T.allowed : T.disabled}</Badge>}>
                <div className="stack">
                  <label className="check">
                    <input type="checkbox" checked={form.esmfold_remote} onChange={(e) => set("esmfold_remote", e.target.checked)} />
                    {T.allowSendingTheSequencesTo}
                  </label>
                  <p className="small text-2">
                    {T.withTheConsentCompareWith(ESMFOLD_MAX_LENGTH)}
                  </p>
                  <Field label={T.addressOfTheESMFoldService} hint={info?.runtime?.auth
                    ? T.inServerModeTheAdministratorSets
                    : T.emptyPublicApiOfThe(ESMFOLD_PUBLIC_URL)}>
                    <input className="input mono" value={form.esmfold_url} maxLength={300} onChange={(e) => set("esmfold_url", e.target.value)} placeholder={ESMFOLD_PUBLIC_URL} readOnly={!!info?.runtime?.auth} />
                  </Field>
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
