import { Fragment, useMemo } from "react";
import type { QualityReport, ResidueRow } from "../../api/types";
import { fmtNum } from "../../lib/format";
import { dsspLabel, parseAtom, type AtomRef, type Clash } from "../../lib/qualityView";
import { RAMA_SHORT_LABEL } from "../../lib/ramachandran";
import { Icon } from "../Icon";
import { Alert, BarCell, DetailGrid, ExpandAll, ExpandButton, useExpanded } from "../ui";
import { CLASH_TABLE as T } from "../../text/components/quality";

const COLUMNS = 6;

/** Un atomo dello scontro con le metriche del suo residuo. */
function AtomDetail({ title, label, residue }: { title: string; label: string; residue: ResidueRow | undefined }) {
  const atom = parseAtom(label);
  return (
    <div className="stack-sm">
      <h4>{title}</h4>
      <DetailGrid items={[
        { label: T.atom, value: <span className="mono">{atom?.atom ?? label}</span> },
        { label: T.residue, value: atom ? `${atom.resname} ${atom.chain}${atom.resnum}` : "—" },
        { label: "DSSP", value: residue?.ss ? `${residue.ss} · ${dsspLabel(residue.ss)}` : "—" },
        { label: "Ramachandran", value: residue?.rama ? RAMA_SHORT_LABEL[residue.rama] : "—" },
        { label: "RSA", value: residue?.rsa === null || residue?.rsa === undefined ? "—" : `${fmtNum(residue.rsa, 2)} · ${residue.rsa < 0.2 ? T.buried : T.exposed}` },
        { label: T.contactsOfTheResidue, value: residue ? residue.clashes : "—" },
      ]} />
    </div>
  );
}

/**
 * Contatti sterici gravi (al massimo 100, per sovrapposizione decrescente): righe espandibili con i due atomi e i loro
 * residui; "Mostra nel 3D" evidenzia la coppia.
 */
export function ClashTable({ report, onShow }: { report: QualityReport; onShow: (c: Clash) => void }) {
  const open = useExpanded<number>();
  const list = report.clashes.clashes;
  const byResidue = useMemo(() => new Map(report.residues.map((r) => [`${r.chain}:${r.resnum}`, r])), [report.residues]);
  const maxOverlap = useMemo(() => list.reduce((m, c) => Math.max(m, c.overlap), 0), [list]);
  if (!list.length) return <Alert tone="ok">{T.noSevereStericContactOverlap}</Alert>;
  const residueOf = (a: AtomRef | null) => (a ? byResidue.get(`${a.chain}:${a.resnum}`) : undefined);
  const allOpen = open.size === list.length;
  return (
    <div className="stack-sm">
      <div className="row small">
        <span className="text-2">
          {T.severeContactsOverHeavyAtoms(report.clashes.count, report.clashes.atoms, fmtNum(report.clashes.clashscore, 2))}
          {report.clashes.count > list.length && T.theWithTheLargestOverlap(list.length)}
        </span>
        <ExpandAll noun={T.contacts} className="right" allOpen={allOpen} onExpand={() => open.expandAll(list.map((_, i) => i))} onCollapse={open.collapseAll} />
      </div>
      <div className="table-wrap" style={{ maxHeight: 460, overflowY: "auto" }}>
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 34 }} aria-label={T.details} />
              <th>{T.atom1}</th><th>{T.atom2}</th><th className="num">{T.distance}</th><th>{T.overlap}</th><th aria-label={T.actions} />
            </tr>
          </thead>
          <tbody>
            {list.map((c, i) => {
              const isOpen = open.has(i);
              const a = parseAtom(c.atom1);
              const b = parseAtom(c.atom2);
              return (
                <Fragment key={i}>
                  <tr className={`clickable${isOpen ? " row-open" : ""}`} onClick={() => open.toggle(i)}>
                    <td><ExpandButton open={isOpen} onClick={() => open.toggle(i)} label={T.clashDetails} /></td>
                    <td className="mono">{c.atom1}</td>
                    <td className="mono">{c.atom2}</td>
                    <td className="num">{fmtNum(c.distance, 2)}</td>
                    <td><BarCell value={c.overlap} max={maxOverlap || 1} tone="var(--err)" label={fmtNum(c.overlap, 2)} /></td>
                    <td>
                      <button type="button" className="btn btn-sm btn-ghost" title={T.highlightTheTwoResiduesIn}
                        onClick={(e) => {
                          e.stopPropagation();
                          onShow(c);
                        }}>
                        <Icon name="cube" size={13} /> 3D
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="row-detail">
                      <td colSpan={COLUMNS}>
                        <div className="stack-sm">
                          <DetailGrid items={[
                            { label: T.distance2, value: `${fmtNum(c.distance, 2)} Å` },
                            { label: T.overlap2, value: T.threshold0408(fmtNum(c.overlap, 2)) },
                            { label: T.sumOfTheVanDer, value: `${fmtNum(c.distance + c.overlap, 2)} Å` },
                            { label: T.sameChain, value: a && b ? (a.chain === b.chain ? T.yes : T.noContactBetweenChains) : "—" },
                          ]} />
                          <div className="grid grid-2">
                            <AtomDetail title={T.atom1} label={c.atom1} residue={residueOf(a)} />
                            <AtomDetail title={T.atom2} label={c.atom2} residue={residueOf(b)} />
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="small text-2">
        {T.overlapSumOfTheVan}
      </p>
    </div>
  );
}
