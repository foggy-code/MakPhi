// Rifinitura energetica con OpenMM (F9.1): finestra di avvio (dalla tabella dei modelli o da una struttura qualunque)
// e risultati di un job `refine` nella pagina Modellazione, con il confronto prima/dopo, i termini dell'energia, i link a
// Qualità e Confronto e il report HTML del modello rifinito (services/reports.py).
// La logica è in lib/refine.ts, il protocollo nel backend (domain/refinement.py).
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { RefineEnergyComponents, RefineResult, StructureSource, SystemInfo } from "../api/types";
import { useProject, useToast } from "../lib/context";
import { fmtNum, fmtSigned } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { comparisonSummary, energyText, fmtDelta, fmtRefineValue, MD_DEFAULT_PS, MD_MAX_PS, refineCompareLink, refinedQualityLink, refineRequest, verdictTone } from "../lib/refine";
import { missingTools, missingToolsText } from "../lib/toolJobs";
import { Icon } from "./Icon";
import { ReportButton } from "./ReportButton";
import { Viewer3D } from "./Viewer3D";
import { Alert, Badge, Card, DetailGrid, Disclosure, Field, Grade, Modal, Stat } from "./ui";
import "../styles/tools.css";
import { REFINEMENT as T } from "../text/components/refinement";

const PROTOCOL_TEXT = T.pDBFixerCompletesTheHeavyAtoms;

/** Termini dell'energia del campo di forza, nell'ordine della tabella. */
const ENERGY_TERMS: { key: keyof RefineEnergyComponents; label: string }[] = [
  { key: "bonds", label: T.bonds },
  { key: "angles", label: T.angles },
  { key: "torsions", label: T.torsions },
  { key: "nonbonded", label: T.nonbonded },
  { key: "solvation", label: T.solvationObc2 },
  { key: "total", label: T.total },
];

/** Finestra di avvio: dinamica facoltativa e idrogeni nel PDB; dopo l'avvio apre il job nella pagina Modellazione. */
export function RefineDialog({ source, label, onClose }: { source: StructureSource; label: string; onClose: () => void }) {
  const { projectId } = useProject();
  const toast = useToast();
  const navigate = useNavigate();
  const [md, setMd] = useState(false);
  const [ps, setPs] = useState(MD_DEFAULT_PS);
  const [hydrogens, setHydrogens] = useState(false);
  const { data: info } = useAsync<SystemInfo>(() => api.systemInfo(), []);
  const missing = missingToolsText(missingTools(info, ["openmm", "pdbfixer"]), T.energyRefinement);
  const req = refineRequest(md, ps, hydrogens);
  const submit = async () => {
    if (!req.body) return;
    try {
      const j = await api.refine({ project_id: projectId ?? undefined, source, ...req.body });
      toast.push(T.energyRefinementStarted);
      onClose();
      navigate(`/modeling?job=${j.id}`);
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Modal title={T.energyRefinementOf(label)} onClose={onClose}
      footer={<><button type="button" className="btn" onClick={onClose}>{T.cancel}</button><button type="button" className="btn btn-primary" disabled={!!missing || !req.body} onClick={submit}><Icon name="play" size={13} /> {T.start}</button></>}>
      <div className="stack">
        {missing && <Alert tone="warn">{missing}</Alert>}
        <p className="small text-2">{T.atTheEndMakPhiCompares(PROTOCOL_TEXT)}</p>
        <label className="check"><input type="checkbox" checked={md} onChange={(e) => setMd(e.target.checked)} /> {T.shortMolecularDynamicsAt300}</label>
        {md && (
          <Field label={T.durationOfTheDynamicsPs} hint={T.from05ToPs(MD_MAX_PS)}>
            <input className="input" style={{ width: 110 }} type="number" min={0.5} max={MD_MAX_PS} step={0.5} value={ps} onChange={(e) => setPs(Number(e.target.value))} />
          </Field>
        )}
        <label className="check"><input type="checkbox" checked={hydrogens} onChange={(e) => setHydrogens(e.target.checked)} /> {T.keepTheHydrogensInThe}</label>
        {req.error && <span className="small" style={{ color: "var(--warn)" }}>{req.error}</span>}
      </div>
    </Modal>
  );
}

/** Termini dell'energia prima, dopo ogni fase e alla fine (kJ/mol), con la differenza finale. */
function EnergyTerms({ components }: { components: RefineResult["energy"]["components"] }) {
  const stages: { label: string; values: RefineEnergyComponents }[] = [
    { label: T.before, values: components.before },
    { label: T.afterTheMinimization, values: components.after_minimization },
    ...(components.after_md ? [{ label: T.afterTheDynamics, values: components.after_md }] : []),
    { label: T.final, values: components.final },
  ];
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr><th>{T.term}</th>{stages.map((s) => <th key={s.label} className="num">{s.label}</th>)}<th className="num">{T.difference}</th></tr>
        </thead>
        <tbody>
          {ENERGY_TERMS.map((t) => {
            const delta = components.final[t.key] - components.before[t.key];
            return (
              <tr key={t.key} className={t.key === "total" ? "row-open" : undefined}>
                <td>{t.key === "total" ? <b>{t.label}</b> : t.label}</td>
                {stages.map((s) => <td key={s.label} className="num">{fmtNum(s.values[t.key], 1)}</td>)}
                {/* solo il totale ha un verso "migliore": l'energia che scende */}
                <td className="num" style={t.key === "total" ? { color: delta < 0 ? "var(--ok)" : delta > 0 ? "var(--err)" : undefined, fontWeight: 650 } : undefined}>{fmtSigned(delta, 1)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Risultati di un job `refine`: energia, spostamento della catena principale, confronto prima/dopo, termini
 *  dell'energia, 3D, link. */
export function RefineResults({ jobId, result }: { jobId: string; result: RefineResult }) {
  const counts = comparisonSummary(result.comparison);
  const after = result.quality.after;
  const before = result.quality.before;
  const md = result.protocol.md;
  const e = result.energy;
  const input = result.input;
  return (
    <div className="stack">
      {result.warnings.map((w, i) => <Alert key={i} tone="warn">{w}</Alert>)}
      <div className="grid grid-4">
        <Stat label={T.gradeAfterTheRefinement} value={<span className="row"><Grade grade={after.grade} large /> <span>{fmtNum(after.grade_score, 1)}<small>/100</small></span></span>} note={T.before2(before.grade, fmtNum(before.grade_score, 1))} />
        <Stat label={T.energyForceField} value={<span style={{ fontSize: 16 }}>{energyText(e)}</span>} note={e.decreased ? T.decreasedWithoutTheRestraintTerm : T.notDecreased}
          tone={e.decreased ? "ok" : "warn"}
          detail={
            <DetailGrid items={[
              { label: T.beforeAfter, value: `${fmtNum(e.before, 1)} → ${fmtNum(e.after, 1)} ${e.unit}` },
              { label: T.restraintsAtTheEnd, value: `${fmtNum(e.restraint_final, 2)} ${e.unit}` },
            ]} />
          } />
        <Stat label={T.backboneRmsd} value={<>{fmtNum(result.rmsd.rmsd, 2)}<small> Å</small></>} note={T.nCaCOAtoms(result.rmsd.atoms, fmtNum(result.rmsd.max_displacement, 2), result.rmsd.max_atom ?? "—")}
          detail={<span>{T.withoutSuperpositionTheRestraintsHold(fmtNum(result.rmsd.rmsd_no_fit, 2))}</span>} />
        <Stat label="Clashscore" value={<>{fmtNum(before.clashscore, 2)} → {fmtNum(after.clashscore, 2)}</>} note={T.metricsBetterWorseUnchanged(counts.better, counts.worse, counts.same)}
          tone={counts.worse > counts.better ? "warn" : counts.better ? "ok" : undefined} />
      </div>
      <Card icon="compare" title={T.beforeAfterComparison} sub={T.beforeCleanCopyGivenTo}
        right={
          <>
            <Link className="btn btn-sm" to={refinedQualityLink(jobId, result)}><Icon name="shield" size={13} /> {T.qualityOfTheRefinedStructure}</Link>
            <Link className="btn btn-sm" to={refineCompareLink(jobId, result)} title={T.superpositionAndDeviationPerResidue}><Icon name="compare" size={13} /> {T.compareWithTheOriginal}</Link>
            <a className="btn btn-sm" href={api.jobFileUrl(jobId, result.refined_file, true)}><Icon name="download" size={13} /> {T.refinedPdb}</a>
            <ReportButton jobId={jobId} model={result.refined_file} />
          </>
        }>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{T.metric}</th><th className="num">{T.before}</th><th className="num">{T.after}</th><th className="num">{T.difference}</th><th>{T.outcome}</th></tr></thead>
            <tbody>
              {result.comparison.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}<div className="tiny text-2">{row.higher_is_better ? T.higherIsBetter : T.lowerIsBetter}</div></td>
                  <td className="num">{fmtRefineValue(row, row.before)}</td>
                  <td className="num">{fmtRefineValue(row, row.after)}</td>
                  <td className="num">{fmtDelta(row)}</td>
                  <td>{row.verdict ? <Badge tone={verdictTone(row.verdict)}>{row.verdict}</Badge> : <span className="tiny text-2">{T.notAvailable}</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Disclosure title={T.energyTermsKJMol} extra={md ? T.minimizationDynamicsMinimization : T.minimization}>
        <div className="stack-sm">
          <EnergyTerms components={e.components} />
          <span className="small text-2">{T.theyAreMeantForComparing}</span>
        </div>
      </Disclosure>
      <Card icon="cube" title={T.refinedStructure(result.refined_file)}>
        <Viewer3D url={api.jobFileUrl(jobId, result.refined_file)} height={380} />
      </Card>
      <Disclosure title={T.protocolPreparationAndSources}>
        <ul className="tools-list">
          <li><b>{T.preparation}</b>{T.residues(input.residues, input.excluded.length ? T.excluded(input.excluded.join(", ")) : "", input.modified.length ? T.modifiedResidues(input.modified.join(", ")) : "", input.breaks.length ? T.chainBreaks(input.breaks.map((b) => `${b.chain} ${b.after}–${b.before}`).join(", ")) : "", input.hydrogens_removed ? T.hydrogensOfTheFileRemoved(input.hydrogens_removed) : "")}</li>
          <li><b>PDBFixer</b> {T.eastmanEtAl2017Heavy(result.added.heavy_atoms, result.added.terminal_atoms, result.added.hydrogens, fmtNum(result.protocol.ph, 0), result.added.nonstandard.length ? T.replaced(result.added.nonstandard.join(", ")) : "")}</li>
          <li><b>OpenMM {result.openmm.openmm}</b> {T.eastmanEtAl2017Platform(result.openmm.platform, result.openmm.threads, result.protocol.forcefield, result.protocol.solvent, result.openmm.nonbonded, result.openmm.atoms)}</li>
          <li><b>{T.restraints}</b>{T.onAtomsKKcalMol(result.protocol.restraint.form, result.openmm.restrained_atoms, result.protocol.restraint.atoms.join(", "), fmtNum(result.protocol.restraint.k_kcal_mol_A2, 0), fmtNum(e.restraint_final, 2))}</li>
          <li><b>{T.minimization2}</b> {T.lBfgsDownToKJ(fmtNum(result.protocol.minimization.tolerance_kj_mol_nm, 0), result.protocol.minimization.max_iterations, md ? T.langevinDynamicsOfPsAt(fmtNum(md.ps, 1), md.temperature_k, md.timestep_fs, md.friction_ps, md.seed) : T.noDynamics)}</li>
          <li>{T.times(Object.entries(result.openmm.timings).map(([k, v]) => `${k} ${fmtNum(v, 1)} s`).join(", "))}</li>
        </ul>
      </Disclosure>
    </div>
  );
}
