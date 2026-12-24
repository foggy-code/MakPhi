import type { ConsensusResult, QualityReport, ResidueRow } from "../../api/types";
import { fmtNum } from "../../lib/format";
import {
  BAND_TONE, buriedCount, clashTone, dsspBreakdown, fmtPenalty, gFactorTone, GRADE_RULE, gradeSteps, outlierTone, procheckPlotsNote, prosaTone, zdopeTone,
} from "../../lib/qualityView";
import { isPlddt, type ResidueRef } from "../../lib/residueColoring";
import { StackBar } from "../charts";
import { Badge, Card, DetailGrid, Disclosure, Stat } from "../ui";
import { ProsaProfile } from "./ProsaProfile";
import { REPORT_SUMMARY as T } from "../../text/components/quality";

const PLDDT_TITLE = T.recognizedAsInTheTemplate
  + T.orModelCIFWithoutExptlMethod
  + T.anotherDeclaredMethodAndValues;

/** Metadati della struttura come chip leggibili: residui, catene, atomi, metodo, risoluzione, pLDDT, consenso. */
export function StructureMeta({ report, consensus }: { report: QualityReport; consensus: ConsensusResult | null }) {
  const s = report.structure;
  const plddt = isPlddt(report);
  return (
    <div className="quality-meta">
      <span className="chip"><b>{s.residues}</b> {T.residues}</span>
      <span className="chip"><b>{s.chains}</b> {s.chains === 1 ? T.chain : T.chains}</span>
      <span className="chip"><b>{s.heavy_atoms}</b> {T.heavyAtoms}</span>
      {s.method && <span className="chip">{s.method}</span>}
      {s.resolution && <span className="chip"><b>{fmtNum(s.resolution, 2)}</b> Å</span>}
      {plddt && <span className="chip">{T.meanPLDDT} <b>{fmtNum(report.bfactor.mean, 1)}</b></span>}
      {consensus?.score != null && (
        <Badge tone={consensus.band ? BAND_TONE[consensus.band] : undefined} title={T.ofMethods(consensus.methods_used, consensus.methods_total)}>
          {T.consensus100(fmtNum(consensus.score, 0), consensus.band ? ` · ${consensus.band}` : "")}
        </Badge>
      )}
      {plddt && (
        <Badge tone="info" title={PLDDT_TITLE}>
          {T.theBFactorColumnContains(s.predictor === "esmfold" ? T.eSMFoldPrediction : T.alphaFoldModel)}
        </Badge>
      )}
    </div>
  );
}

/** "Come è calcolato il voto": punteggio di partenza, una penalità per riga con la sua regola, punteggio e voto. */
export function GradeBreakdown({ report }: { report: QualityReport }) {
  const g = report.grade;
  return (
    <Disclosure title={T.howTheGradeIsComputed} extra={T.n100Grade(fmtNum(g.score, 1), g.grade)}>
      <div className="table-wrap">
        <table className="table quality-grade-table">
          <thead><tr><th>{T.item}</th><th>{T.rule}</th><th className="num">{T.points}</th></tr></thead>
          <tbody>
            <tr><td>{T.startingScore}</td><td className="text-2">—</td><td className="num">100</td></tr>
            {gradeSteps(report).map((s) => (
              <tr key={s.label}>
                <td>{T.penalty(s.label)}</td>
                <td className="small text-2">{s.rule}</td>
                <td className={`num nowrap${s.points ? " quality-minus" : ""}`}>{fmtPenalty(s.points)}</td>
              </tr>
            ))}
            <tr className="quality-total">
              <td><b>{T.score}</b></td>
              <td className="small text-2">{T.grade(g.grade, GRADE_RULE)}</td>
              <td className="num"><b>{fmtNum(g.score, 1)}</b></td>
            </tr>
          </tbody>
        </table>
      </div>
    </Disclosure>
  );
}

/** I quattro valori riassuntivi con l'esito e, sotto "Dettagli", spiegazione, soglie e valori grezzi. */
export function SummaryStats({ report }: { report: QualityReport }) {
  const rs = report.ramachandran.summary;
  const cl = report.clashes;
  const dope = report.dope;
  const buried = buriedCount(report.residues);
  const pen = report.grade.penalties;
  return (
    <div className="grid grid-4">
      <Stat
        label={T.ramachandranFavored}
        value={<>{fmtNum(rs.favored_pct)}<small>%</small></>}
        note={T.outliersPercentAllowed(rs.outlier, fmtNum(rs.outlier_pct), rs.allowed)}
        tone={rs.total ? outlierTone(rs.outlier_pct) : undefined}
        detail={(
          <>
            <span>{T.residuesWithAnglesInThe}</span>
            <DetailGrid items={[
              { label: T.favored, value: `${rs.favored} (${fmtNum(rs.favored_pct)}%)` },
              { label: T.allowed, value: `${rs.allowed} (${fmtNum(rs.allowed_pct)}%)` },
              { label: T.outliers, value: `${rs.outlier} (${fmtNum(rs.outlier_pct)}%)` },
              { label: T.cisNonProline, value: rs.cis_non_proline },
              { label: T.residuesEvaluated, value: rs.total },
              { label: T.penaltyInTheGrade, value: fmtPenalty(pen.ramachandran) },
            ]} />
            <span>{T.thresholdsNoPenaltyUpTo}</span>
          </>
        )}
      />
      <Stat
        label="Clashscore"
        value={fmtNum(cl.clashscore, 2)}
        note={T.severeContactsHeavyAtoms(cl.count)}
        tone={clashTone(cl.clashscore)}
        detail={(
          <>
            <span>{T.severeContactsVanDerWaals}</span>
            <DetailGrid items={[
              { label: T.severeContacts, value: cl.count },
              { label: T.heavyAtoms2, value: cl.atoms },
              { label: T.computation, value: `1000 × ${cl.count} / ${cl.atoms}` },
              { label: T.penaltyInTheGrade, value: T.clashscore15(fmtPenalty(pen.clashes)) },
            ]} />
            <span>{T.thresholdsUpTo5Good}</span>
          </>
        )}
      />
      <Stat
        label="DOPE"
        value={dope?.score ? fmtNum(dope.score, 0) : "—"}
        note={dope?.zscore != null ? T.zDOPE(fmtNum(dope.zscore, 2), dope.zscore <= -1 ? T.similarToNativeStructures : T.toBeChecked) : T.requiresModeller}
        tone={zdopeTone(dope?.zscore)}
        detail={(
          <>
            <span>{T.discreteOptimizedProteinEnergyShen}</span>
            <DetailGrid items={[
              { label: T.dopeScore, value: fmtNum(dope?.score ?? null, 1) },
              { label: "zDOPE", value: fmtNum(dope?.zscore ?? null, 2) },
              { label: T.profile, value: dope?.profile.length ? T.residues2(dope.profile.length) : "—" },
              { label: T.penaltyInTheGrade, value: dope?.zscore != null ? T.n10PointsPerUnitAbove(fmtPenalty(pen.dope)) : "—" },
            ]} />
            <span>{T.thresholdsZDOPEBelow1Similar}</span>
          </>
        )}
      />
      <Stat
        label={T.surface}
        value={report.sasa.mean_rsa != null ? <>{fmtNum(report.sasa.mean_rsa * 100, 0)}<small>{T.percentMeanRsa}</small></> : "—"}
        note={report.sasa.buried_pct != null ? T.percentBuriedResidues(fmtNum(report.sasa.buried_pct)) : undefined}
        tone="info"
        detail={(
          <>
            <span>{T.relativeSolventAccessibilityRsaAccessible}</span>
            <DetailGrid items={[
              { label: T.meanRsa, value: fmtNum(report.sasa.mean_rsa, 3) },
              { label: T.buriedResidues, value: T.of(buried.buried, buried.measured) },
              { label: T.buriedPercent, value: report.sasa.buried_pct != null ? `${fmtNum(report.sasa.buried_pct)}%` : "—" },
              { label: T.method, value: report.sasa.method || "—" },
            ]} />
            <span>{T.informativeNotPartOfThe}</span>
          </>
        )}
      />
    </div>
  );
}

/** PROCHECK e ProSA II, se calcolati: composizione delle regioni, G-factor, z-score e profilo di energia. */
export function ExternalValidation({ report, selected, onSelect }: { report: QualityReport; selected: ResidueRef | null; onSelect: (r: ResidueRow) => void }) {
  const pc = report.procheck;
  const pr = report.prosa;
  if (!pc && !pr) return null;
  return (
    <div className="grid grid-2 quality-external">
      {pc && (
        <Card title="PROCHECK" icon="grid" sub="Laskowski et al. 1993" collapsible storageKey="quality.procheck">
          <div className="stack">
            <StackBar
              title={T.ramachandranAccordingToProcheck}
              subtitle={T.residuesInTheCoreAllowed}
              filename="procheck_ramachandran"
              parts={[
                { label: "Core", value: pc.ramachandran.core ?? 0, color: "var(--ok)" },
                { label: T.allowed, value: pc.ramachandran.allowed ?? 0, color: "var(--accent)" },
                { label: T.generous, value: pc.ramachandran.generous ?? 0, color: "var(--warn)" },
                { label: T.disallowed, value: pc.ramachandran.disallowed ?? 0, color: "var(--err)" },
              ]}
            />
            <div className="grid grid-3">
              <Stat label={T.overallGFactor} value={fmtNum(pc.g_factors.overall, 2)} note={T.n05Normal1Unusual} tone={gFactorTone(pc.g_factors.overall)}
                detail={<span>{T.logOddsOfTheStereochemical}</span>} />
              <Stat label={T.dihedralsCovalent} value={<span style={{ fontSize: 16 }}>{fmtNum(pc.g_factors.dihedrals, 2)} / {fmtNum(pc.g_factors.covalent, 2)}</span>}
                note={T.gFactorByType} />
              <Stat label={T.badContacts} value={pc.bad_contacts ?? "—"} note={pc.mc_bond_angles_ok != null ? T.bondAnglesWithinLimitsPercent(fmtNum(pc.mc_bond_angles_ok)) : undefined} />
            </div>
            <Disclosure title={T.otherProcheckParameters}>
              <div className="stack-sm">
                <DetailGrid items={[
                  { label: T.residues3, value: pc.residues ?? "—" },
                  { label: T.bondLengthsWithinLimits, value: pc.mc_bond_lengths_ok != null ? `${fmtNum(pc.mc_bond_lengths_ok)}%` : "—" },
                  { label: T.bondAnglesWithinLimits, value: pc.mc_bond_angles_ok != null ? `${fmtNum(pc.mc_bond_angles_ok)}%` : "—" },
                  { label: T.planarGroupsWithinLimits, value: pc.planar_groups_ok != null ? `${fmtNum(pc.planar_groups_ok)}%` : "—" },
                  { label: T.maximumDeviationMaxDeviation, value: fmtNum(pc.max_deviation, 1) },
                  { label: "Bond len/angle", value: fmtNum(pc.bond_len_angle, 1) },
                ]} />
                <p className="small text-2">{procheckPlotsNote(pc.files)}</p>
              </div>
            </Disclosure>
            {pc.summary && (
              <Disclosure title={T.procheckTextSummary}>
                <pre className="log">{pc.summary}</pre>
              </Disclosure>
            )}
          </div>
        </Card>
      )}
      {pr && (
        <Card title="ProSA II" icon="activity" sub={T.foldingEnergySippl} collapsible storageKey="quality.prosa">
          <div className="stack">
            <div className="grid grid-3">
              <Stat label="Z-score" value={fmtNum(pr.zscore, 2)} tone={prosaTone(pr.zscore)}
                note={T.positiveValuesIndicateProblems}
                detail={<span>{T.toBeComparedWithExperimental}</span>} />
              <Stat label={T.zPairs} value={fmtNum(pr.zscore_pair, 2)} note={T.pairPotential} />
              <Stat label={T.zSurface} value={fmtNum(pr.zscore_surface, 2)} note={T.surfacePotential} />
            </div>
            <ProsaProfile profile={pr.profile} residues={report.residues} selected={selected} onSelect={onSelect} />
          </div>
        </Card>
      )}
    </div>
  );
}

/** Composizione della struttura secondaria (3 stati) e, a scomparsa, il dettaglio degli 8 stati DSSP. */
export function SecondaryStructureCard({ report }: { report: QualityReport }) {
  const ss = report.secondary_structure;
  const rows = dsspBreakdown(ss.detail ?? {});
  return (
    <Card title={T.secondaryStructure} icon="dna" sub={ss.method} collapsible storageKey="quality.secondary">
      <div className="stack">
        {/* titolo e metodo sono già nell'intestazione della sezione: il titolo del grafico resta per il nome del gruppo,
            la didascalia del PNG e la vista espansa */}
        <StackBar
          title={T.compositionOfTheSecondaryStructure}
          titleHidden
          subtitle={T.percentageOfTheResidues8}
          filename="secondary_structure"
          parts={[
            { label: T.helix, value: ss.helix_pct, color: "var(--helix)" },
            { label: T.strand, value: ss.strand_pct, color: "var(--strand)" },
            { label: "Coil", value: ss.coil_pct, color: "var(--coil)" },
          ]}
        />
        {rows.length > 0 && (
          <Disclosure title={T.detailsOfTheDsspStates} extra={T.states(rows.length)}>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{T.state}</th><th>{T.description}</th><th className="num">{T.residues3}</th><th className="num">%</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.code}><td className="mono">{r.code}</td><td>{r.label}</td><td className="num">{r.count}</td><td className="num">{fmtNum(r.pct)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Disclosure>
        )}
      </div>
    </Card>
  );
}
