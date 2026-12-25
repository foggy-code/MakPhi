import { useMemo } from "react";
import type { ConsensusResult, QualityReport } from "../../api/types";
import { fmtNum } from "../../lib/format";
import { favoredTone, outlierTone } from "../../lib/qualityView";
import { classLabel, fmtAngle, type RamaPoint } from "../../lib/ramachandran";
import type { ResidueRef } from "../../lib/residueColoring";
import { sameResidue } from "../../lib/residues";
import { RamachandranPlot } from "../charts";
import { Alert, Disclosure, Stat } from "../ui";
import { ResidueDetail } from "./ResidueTable";
import { RAMA_TAB as T } from "../../text/components/quality";

/** Residuo come chip: nome, angoli e classe; il clic lo seleziona nel grafico. */
function PointChip({ p, selected, onSelect }: { p: RamaPoint; selected: ResidueRef | null; onSelect: (r: ResidueRef) => void }) {
  const on = sameResidue(selected, p);
  return (
    <button type="button" className="chip" aria-pressed={on} title={T.selectInThePlot(fmtAngle(p.phi, 1), fmtAngle(p.psi, 1), classLabel(p.class))}
      onClick={() => onSelect(p)}>
      <b>{p.resname} {p.chain}{p.resnum}</b>
      <span className="text-2">φ {fmtAngle(p.phi)}°, ψ {fmtAngle(p.psi)}°</span>
      <span className="text-2">{classLabel(p.class)}</span>
    </button>
  );
}

/**
 * Scheda Ramachandran: il grafico (colori standard di PROCHECK) e, accanto, conteggi per regione, outlier e residui in
 * regioni consentite come chip, il residuo selezionato e la nota sulle regioni.
 */
export function RamaTab({ report, consensus, selected, onSelect, onShow3d, onTable }: {
  report: QualityReport;
  consensus: ConsensusResult | null;
  selected: ResidueRef | null;
  onSelect: (r: ResidueRef) => void;
  onShow3d: () => void;
  onTable: () => void;
}) {
  const rs = report.ramachandran.summary;
  const outliers = useMemo(() => report.ramachandran.points.filter((p) => p.region === "outlier"), [report.ramachandran.points]);
  const allowed = useMemo(() => report.ramachandran.points.filter((p) => p.region === "allowed"), [report.ramachandran.points]);
  // senza residui valutabili le percentuali valgono 0 (domain/ramachandran): nessun esito
  const rated = rs.total > 0;
  return (
    <div className="quality-rama">
      <RamachandranPlot report={report.ramachandran} onSelect={onSelect} selected={selected} />
      <div className="stack">
        {!rated && <Alert tone="info">{T.noResiduesWithAnglesThat}</Alert>}
        <div className="grid grid-2">
          <Stat label={T.favored} value={<>{fmtNum(rs.favored_pct)}<small>%</small></>} note={T.ofResidues(rs.favored, rs.total)} tone={rated ? favoredTone(rs.favored_pct) : undefined} />
          <Stat label={T.allowed} value={<>{fmtNum(rs.allowed_pct)}<small>%</small></>} note={T.residues(rs.allowed)} tone="info" />
          <Stat label={T.outliers} value={<>{fmtNum(rs.outlier_pct)}<small>%</small></>} note={T.residuesPenaltyAbove05(rs.outlier)} tone={rated ? outlierTone(rs.outlier_pct) : undefined} />
          <Stat label={T.cisNonProline} value={rs.cis_non_proline} note={T.rareCisPeptideBonds} tone={rs.cis_non_proline > 0 ? "warn" : "ok"} />
        </div>
        {rated && (
          <section className="stack-sm">
            <h4>{T.outliers2(outliers.length)}</h4>
            {outliers.length === 0 ? <Alert tone="ok">{T.noResiduesInDisallowedRegions}</Alert> : (
              <div className="row" style={{ gap: 6 }}>
                {outliers.map((p) => <PointChip key={`${p.chain}${p.resnum}`} p={p} selected={selected} onSelect={onSelect} />)}
              </div>
            )}
          </section>
        )}
        {allowed.length > 0 && (
          <Disclosure title={T.residuesInAllowedRegions} extra={allowed.length}>
            <div className="row" style={{ gap: 6 }}>
              {allowed.map((p) => <PointChip key={`${p.chain}${p.resnum}`} p={p} selected={selected} onSelect={onSelect} />)}
            </div>
          </Disclosure>
        )}
        {selected && <ResidueDetail report={report} selected={selected} consensus={consensus} onShow3d={onShow3d} onTable={onTable} />}
        <Disclosure title={T.regionsClassesAndColors} extra={T.simplifiedRegionsForAFormal}>
          <div className="stack-sm">
            <p>
              {T.simplifiedRegionsCalibratedOnThe}
            </p>
            <p>
              {T.standardProcheckColorsFavoredRegions}
            </p>
            {rs.cis_non_proline > 0 && <p>{T.foundCisNonProlinePeptide(rs.cis_non_proline)}</p>}
          </div>
        </Disclosure>
      </div>
    </div>
  );
}
