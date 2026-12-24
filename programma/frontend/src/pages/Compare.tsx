import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { AlignResult, StructureSource, SystemInfo } from "../api/types";
import { CachedBadge, RecomputeOption } from "../components/CacheOption";
import { Icon } from "../components/Icon";
import { JobPanel } from "../components/JobPanel";
import { MetricGuide } from "../components/MetricNotes";
import { StructurePicker } from "../components/Pickers";
import { StructuralComparison } from "../components/StructuralComparison";
import { Alert, Card, Disclosure, Empty, Field, PageHead } from "../components/ui";
import { compareJobView, compareParams, jobSources, linkedSources } from "../lib/compare";
import { useProject, useToast } from "../lib/context";
import { useAsync, useJob } from "../lib/hooks";
import { COMPARE as T } from "../text/pages/compare";

/** Scelta automatica e programma integrato (i programmi esterni prendono il nome dalle informazioni di sistema). */
const TOOL_LABEL: Record<string, string> = { auto: T.automatic, builtin: T.builtInKabschTmScore };

/** La catena resta nel suo campo: il selettore della struttura non la mostra. */
const withoutChain = (s: StructureSource | null): StructureSource | null => {
  if (!s) return null;
  const rest = { ...s };
  delete rest.chain;
  return rest;
};

/**
 * Confronto di due strutture: B sovrapposta su A (riferimento) con TM-align/US-align o Kabsch integrato, metriche
 * globali (TM-score, RMSD, GDT, lDDT) e deviazione per residuo. Le strutture arrivano anche dai link
 * (?a=template:1UBQ&ca=A&b=job:<id>:<file>), un allineamento già calcolato da ?job=.
 */
export default function Compare() {
  const { projectId } = useProject();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const jobId = params.get("job");
  const [a, setA] = useState<StructureSource | null>(null);
  const [b, setB] = useState<StructureSource | null>(null);
  const [chainA, setChainA] = useState("");
  const [chainB, setChainB] = useState("");
  const [tool, setTool] = useState("auto");
  const [recompute, setRecompute] = useState(false);
  const { data: info } = useAsync<SystemInfo>(() => api.systemInfo(), []);
  const { job, summary, log, cancel, error } = useJob<AlignResult>(jobId, { withLog: true });
  // job del link eliminato o inesistente: errore e invito a rilanciare, invece di una colonna vuota
  const view = compareJobView(jobId, !!summary, error);

  // strutture dal link (Modellazione, Qualità, Allineamenti): precompilate, il confronto parte con «Confronta»
  const linkKey = ["a", "ca", "b", "cb"].map((k) => params.get(k) ?? "").join("|");
  useEffect(() => {
    const linked = linkedSources(params);
    if (linked.a) {
      setA(withoutChain(linked.a));
      setChainA(linked.a.chain ?? "");
    }
    if (linked.b) {
      setB(withoutChain(linked.b));
      setChainB(linked.b.chain ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- linkKey riassume i parametri del link
  }, [linkKey]);

  // un job aperto senza strutture nel link (elenco dei job): le sue strutture diventano la scelta corrente
  const fromJob = jobSources(job?.params);
  useEffect(() => {
    if (!fromJob || params.get("a") || params.get("b")) return;
    setA(withoutChain(fromJob[0]));
    setChainA(fromJob[0].chain ?? "");
    setB(withoutChain(fromJob[1]));
    setChainB(fromJob[1].chain ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una volta per job aperto: fromJob deriva dai suoi parametri
  }, [job?.id]);

  const notStructural = job && job.kind === "align" && job.params?.mode !== "structural";
  const submit = async () => {
    if (!a || !b) return;
    try {
      const sa: StructureSource = { ...a, chain: chainA || undefined };
      const sb: StructureSource = { ...b, chain: chainB || undefined };
      const j = await api.structuralAlign({ project_id: projectId ?? undefined, structures: [sa, sb], tool, use_cache: !recompute });
      setParams(compareParams(sa, sb, j.id));
    } catch (e) {
      toast.error(e);
    }
  };
  const swap = () => {
    setA(b);
    setB(a);
    setChainA(chainB);
    setChainB(chainA);
  };
  const toolAvailable = (key: string) => info?.tools[key]?.available;
  const toolLabel = TOOL_LABEL[tool] ?? info?.tools[tool]?.label ?? tool;
  const r = job?.status === "completed" && job.kind === "align" ? job.result : null;

  return (
    <div className="page">
      <PageHead
        title={T.structuralComparison}
        lead={T.superpositionOfTwoStructuresModel}
      />
      <div className="split">
        <div className="stack">
          <Card title={T.structures} icon="layers" sub={T.aIsTheReferenceB}>
            <div className="stack">
              <div className="cmp-slot">
                <StructurePicker label={T.aReferenceEGTemplate} value={a} onChange={setA} />
                <Field label={T.chainOfA} hint={T.emptyFirstChain}><input className="input" maxLength={2} value={chainA} onChange={(e) => setChainA(e.target.value.trim())} /></Field>
              </div>
              <div className="row" style={{ justifyContent: "center" }}>
                <button type="button" className="btn btn-sm btn-ghost" onClick={swap} disabled={!a && !b} title={T.swapAAndB}><Icon name="compare" size={14} /> {T.swapAAndB}</button>
              </div>
              <div className="cmp-slot">
                <StructurePicker label={T.bToBeSuperposedE} value={b} onChange={setB} />
                <Field label={T.chainOfB} hint={T.emptyFirstChain}><input className="input" maxLength={2} value={chainB} onChange={(e) => setChainB(e.target.value.trim())} /></Field>
              </div>
              {/* riepilogo da chiusa: programma e ricalcolo senza cache, se attivo (vale per ogni confronto successivo) */}
              <Disclosure title={T.methodAndOptions} extra={[toolLabel, recompute && T.recomputationWithoutCache].filter(Boolean).join(" · ")}>
                <div className="stack-sm">
                  <Field label={T.program} hint={T.tmAlignUsAlignAlign}>
                    <select className="input" value={tool} onChange={(e) => setTool(e.target.value)}>
                      <option value="auto">{TOOL_LABEL.auto}</option>
                      <option value="builtin">{TOOL_LABEL.builtin}</option>
                      {["usalign", "tmalign"].map((t) => (
                        <option key={t} value={t} disabled={!toolAvailable(t)}>{info?.tools[t]?.label ?? t}{toolAvailable(t) ? "" : T.notInstalled}</option>
                      ))}
                    </select>
                  </Field>
                  <RecomputeOption checked={recompute} onChange={setRecompute} />
                </div>
              </Disclosure>
              <button type="button" className="btn btn-primary" disabled={!a || !b} onClick={submit}><Icon name="play" size={14} /> {T.compare}</button>
            </div>
          </Card>
          <Card title={T.howToReadTheMetrics} icon="info" collapsible storageKey="compare.guide">
            <div className="stack-sm">
              <MetricGuide metrics={["tm", "rmsd", "gdt", "lddt"]} open="tm" />
              <p className="tiny text-2">{T.eachStatisticOfTheResult}</p>
            </div>
          </Card>
        </div>
        <div className="stack">
          {view === "missing" && <Alert tone="err">{T.comparisonNotAvailable} {error}</Alert>}
          {view === "job" ? (
            <JobPanel summary={summary} log={log} onCancel={cancel} />
          ) : view === "missing" ? (
            <Card>
              <Empty icon="layers" title={T.startTheComparisonAgain}>
                {T.theJobOfTheLink(a || b ? T.theStructuresOfTheLink : T.chooseTheTwoStructuresAnd)}
              </Empty>
            </Card>
          ) : (
            <Card><Empty icon="layers" title={T.chooseTheTwoStructuresAndStart}>{T.fromModelingTableOfThe}</Empty></Card>
          )}
          {notStructural && <Alert tone="warn">{T.theGivenJobIsNot} <Link to={`/alignment?job=${job!.id}`}>{T.openItInAlignments}</Link>.</Alert>}
          {r && r.mode === "structural" && (
            <>
              {r.cached && <div className="row"><CachedBadge result={r} /></div>}
              <StructuralComparison key={job!.id} jobId={job!.id} result={r} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
