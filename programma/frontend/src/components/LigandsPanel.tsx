import { Fragment } from "react";
import type { LigandGroupCheck, LigandReport, MetalSite } from "../api/types";
import { fmtNum, plural } from "../lib/format";
import { CLASS_LABEL, CLASS_TONE, coordinationText, donorColor, groupTitle, STATUS_TONE } from "../lib/ligands";
import { Badge, Card, DetailGrid, ExpandButton, useExpanded } from "./ui";
import { LIGANDS_PANEL as T } from "../text/components/ligandsPanel";

const keyOf = (g: LigandGroupCheck) => `${g.chain}|${g.resnum}|${g.resname}`;
const COLUMNS = 7;

/**
 * Tabella degli esiti della verifica dei ligandi (pagina Qualità e risultati della Modellazione). Ogni riga si espande
 * con il dettaglio del gruppo; con `onSelect` il clic sceglie il gruppo (evidenziato nel 3D) e ne apre il dettaglio.
 */
export function LigandTable({ report, selected, onSelect }: { report: LigandReport; selected?: string | null; onSelect?: (g: LigandGroupCheck) => void }) {
  const open = useExpanded<string>(selected ? [selected] : []);
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th style={{ width: 34 }} aria-label={T.details} />
            <th>{T.group}</th><th>{T.class}</th><th>{T.outcome}</th><th>{T.coordination}</th><th className="num">{T.residuesWithin4}</th><th>{T.reason}</th>
          </tr>
        </thead>
        <tbody>
          {report.groups.map((g) => {
            const k = keyOf(g);
            const isOpen = open.has(k);
            return (
              <Fragment key={k}>
                <tr className={`clickable${selected === k ? " selected" : ""}${isOpen ? " row-open" : ""}`}
                  onClick={() => {
                    if (!onSelect) return open.toggle(k);
                    onSelect(g);
                    if (!isOpen) open.toggle(k);
                  }}>
                  <td><ExpandButton open={isOpen} onClick={() => open.toggle(k)} label={T.detailsOf(groupTitle(g))} /></td>
                  <td className="nowrap">
                    <b className="mono">{groupTitle(g)}</b>
                    {g.description && <div className="tiny text-2">{g.description}</div>}
                    {g.template && <div className="tiny text-2">{T.from(g.template.code, g.template.group)}</div>}
                  </td>
                  <td><Badge tone={CLASS_TONE[g.class]}>{g.label ?? CLASS_LABEL[g.class]}</Badge></td>
                  <td><Badge tone={STATUS_TONE[g.status]}>{g.status}</Badge></td>
                  <td className="small">
                    {g.metals.length ? g.metals.map((m) => <div key={m.atom}>{coordinationText(m)}</div>)
                      : g.water?.metals.length ? T.coordinates(g.water.metals.map((m) => m.label).join(", "))
                      : <span className="text-2">—</span>}
                  </td>
                  <td className="num" title={g.contacts.map((c) => `${c.resname} ${c.chain}${c.resnum}`).join(", ")}>{g.contacts.length}</td>
                  <td className="small">{g.summary}</td>
                </tr>
                {isOpen && (
                  <tr className="row-detail">
                    <td colSpan={COLUMNS}><LigandDetail group={g} /></td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Sito di un metallo: geometria, donatori con le distanze attese e confronto con il sito del template. */
function MetalDetail({ metal: m }: { metal: MetalSite }) {
  const site = m.template_site;
  return (
    <div className="stack-sm">
      <b>{coordinationText(m)}{m.cn_range ? T.typical(m.cn_range[0], m.cn_range[1]) : ""}</b>
      <DetailGrid items={[
        { label: T.atom, value: <span className="mono">{m.atom}</span> },
        { label: T.coordinationNumber, value: m.coordination_number },
        { label: T.geometry, value: m.geometry ? T.positions(m.geometry.name, m.geometry.positions) : T.notAssigned },
        { label: "gRMSD", value: m.geometry ? `${fmtNum(m.geometry.grmsd, 1)}°` : "—" },
        // vacancy è la frazione di posizioni libere ((m − n) / m), non un conteggio
        { label: T.vacantPositions, value: m.geometry ? T.ofPercent(Math.round(m.geometry.vacancy * m.geometry.positions), m.geometry.positions, fmtNum(100 * m.geometry.vacancy, 0)) : "—" },
        { label: T.referenceDistances, value: m.reference ? "Harding (2006)" : T.noReferenceForTheElement },
      ]} />
      {m.donors.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{T.donor}</th><th className="num">{T.distance}</th><th className="num">{T.expected}</th><th className="num">{T.deviation}</th><th>{T.outcome}</th></tr></thead>
            <tbody>
              {m.donors.map((d) => (
                <tr key={`${d.chain}${d.resnum}${d.atom}`}>
                  <td className="nowrap">
                    <i aria-hidden="true" style={{ display: "inline-block", width: 12, height: 4, borderRadius: 2, background: donorColor(d.status), verticalAlign: "middle", marginRight: 6 }} />
                    {d.label}{d.water ? " (water)" : ""}
                  </td>
                  <td className="num">{fmtNum(d.distance, 2)}</td>
                  <td className="num">{fmtNum(d.expected, 2)}</td>
                  <td className="num">{d.deviation != null ? `${d.deviation > 0 ? "+" : d.deviation < 0 ? "−" : ""}${fmtNum(Math.abs(d.deviation), 2)}` : "—"}</td>
                  <td><Badge tone={d.status === "normal" ? "ok" : d.status === "too short" ? "err" : "warn"}>{d.status}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {site && (
        <div className="small">
          {T.templateSiteOfProteinDonors(site.conserved, site.protein_donors, site.waters ? `, ${plural(site.waters, T.waterNotTransferred, T.watersNotTransferred)}` : "")}
          {site.new.length > 0 && T.newDonors(site.new.join(", "))}.
          {site.donors.length > 0 && (
            <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
              {site.donors.map((d) => <li key={`${d.template}${d.atom}`}>{d.template} {d.atom} → {d.target ?? "—"}: {d.status}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

/** Acqua trasferita: legami H e metalli nel modello, residui del sito del template ancora legati. */
function WaterDetail({ water: w }: { water: NonNullable<LigandGroupCheck["water"]> }) {
  return (
    <div className="small stack-sm">
      <div>
        <span className="text-2">{T.hBondsWithin35} </span>
        {w.hbonds.length ? w.hbonds.map((h) => `${h.label} ${fmtNum(h.distance, 2)} Å`).join(", ") : T.none}
      </div>
      {w.metals.length > 0 && <div><span className="text-2">{T.coordinatedMetals} </span>{w.metals.map((m) => `${m.label} ${fmtNum(m.distance, 2)} Å`).join(", ")}</div>}
      {w.template_partners != null && w.template_partners > 0 && (
        <div>
          {T.templateSiteBoundTo} {w.kept_partners} {T.ofTheTemplateResidues(w.template_partners)}
          {w.lost_partners.length > 0 && T.lost(w.lost_partners.join(", "))}.
        </div>
      )}
    </div>
  );
}

/** Dettaglio del gruppo: motivazioni, metalli, acqua, scontri, legami covalenti e residui vicini con la distanza. */
function LigandDetail({ group }: { group: LigandGroupCheck }) {
  return (
    <div className="stack">
      <DetailGrid items={[
        { label: T.group, value: <span className="mono">{groupTitle(group)}</span> },
        { label: T.atoms, value: group.atoms },
        { label: T.class, value: group.label ?? CLASS_LABEL[group.class] },
        { label: T.outcome, value: <Badge tone={STATUS_TONE[group.status]}>{group.status}</Badge> },
        { label: T.fromTheTemplate, value: group.template ? `${group.template.code}: ${group.template.group}` : "—" },
        { label: T.residuesWithin4, value: group.contacts.length },
      ]} />
      {group.reasons.length > 0 && (
        <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
          {group.reasons.map((r, i) => <li key={i}>{r}</li>)}
        </ul>
      )}
      {group.metals.map((m) => <MetalDetail key={m.atom} metal={m} />)}
      {group.water && <WaterDetail water={group.water} />}
      {group.clashes.length > 0 && (
        <div className="small"><b style={{ color: "var(--err)" }}>{T.clashes}</b> {group.clashes.map((c) => `${c.atom}–${c.partner} ${fmtNum(c.distance, 2)} Å`).join("; ")}</div>
      )}
      {group.links.length > 0 && (
        <div className="small">{group.links.map((l) => `${l.confirmed ? T.covalentBond : T.possibleCovalentBond} ${l.atom}–${l.partner} (${fmtNum(l.distance, 2)} Å)`).join("; ")}</div>
      )}
      {group.contacts.length > 0 && (
        <div className="small">
          <span className="text-2">{T.residuesWithin42} </span>
          {group.contacts.map((c) => `${c.resname} ${c.chain}${c.resnum} (${fmtNum(c.distance, 1)} Å)`).join(", ")}
        </div>
      )}
    </div>
  );
}

/** Sezione "Ligandi e metalli" della pagina Qualità: esiti con il dettaglio di ogni gruppo; il clic evidenzia nel 3D. */
export function LigandsPanel({ report, selected, onSelect }: { report: LigandReport; selected: LigandGroupCheck | null; onSelect: (g: LigandGroupCheck) => void }) {
  const c = report.counts;
  return (
    <Card
      title={T.ligandsAndMetals}
      icon="flask"
      collapsible
      storageKey="quality.ligands"
      sub={report.template_compared ? T.contactsClashesAndCoordinationWith : T.contactsClashesAndCoordinationOf}
      right={<Badge tone={STATUS_TONE[report.status]}>{T.goodToBeCheckedProblematic(c.good, c["to be checked"], c.problematic)}</Badge>}
    >
      <div className="stack-sm">
        <LigandTable report={report} selected={selected ? keyOf(selected) : null} onSelect={onSelect} />
        {report.notes.map((n, i) => <p key={i} className="small text-2">{n}</p>)}
        <p className="small text-2">
          {T.clickAGroupHighlightedIn}
        </p>
      </div>
    </Card>
  );
}
