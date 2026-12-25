import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type { AssemblyChain, AssemblyList, AssemblySummary, ChainComposition, TemplateItem } from "../api/types";
import { assemblyChainLabel, assemblyComposition, assemblyImportable, compositionLabel, oligomerLabel } from "../lib/complex";
import { useToast } from "../lib/context";
import { useAsync } from "../lib/hooks";
import { Icon } from "./Icon";
import { Badge, Card, DetailGrid, Disclosure, Spinner } from "./ui";
import "../styles/tools.css";
import { ASSEMBLIES_CARD as T } from "../text/components/assembliesCard";

/** Oltre queste catene l'elenco va in una sezione a scomparsa (capsidi, filamenti). */
const CHAINS_INLINE = 12;

function originLabel(details: string, method: string): string {
  if (details === "author_defined_assembly") return T.definedByTheAuthor;
  if (details === "software_defined_assembly") return T.definedByTheProgram(method ? ` ${method}` : "");
  return T.originNotDeclared;
}

/** Catene come chip: nome breve ("B=A·2"), per esteso nel suggerimento; le catene non proteiche attenuate. */
function ChainChips({ chains }: { chains: AssemblyChain[] }) {
  if (!chains.length) return <span className="small text-2">—</span>;
  const chips = (
    <div className="tools-chips">
      {chains.map((c) => (
        <span key={c.chain} className="chip mono" title={`${assemblyChainLabel(c)}${c.protein ? "" : T.notProtein}`}>
          {assemblyChainLabel(c, true)}{!c.protein && <span className="text-2"> {T.notProtein2}</span>}
        </span>
      ))}
    </div>
  );
  return chains.length > CHAINS_INLINE ? <Disclosure title={T.generatedChains} extra={T.chains(chains.length)}>{chips}</Disclosure> : chips;
}

/** Un assemblaggio dichiarato nel file: stato oligomerico, origine, generatori, catene e importazione. */
function AssemblyItem({ a, composition, busy, onImport }: { a: AssemblySummary; composition?: ChainComposition; busy: string; onImport: (id: string) => void }) {
  const comp = assemblyComposition(a, composition);
  return (
    <div className="card flat stack-sm" style={{ padding: "10px 12px" }}>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <b>{T.assembly(a.id)}</b>
        <Badge tone="accent">{oligomerLabel(a.oligomeric_details, a.protein_chains)}</Badge>
        {comp && comp.chains > 1 && (
          <Badge tone={comp.kind === "hetero" ? "warn" : "info"} title={T.fromTheEntitiesOfThe}>
            {compositionLabel(comp.kind, comp.chains)} · {comp.stoichiometry}
          </Badge>
        )}
        {a.identity_only && <Badge tone="info" title={T.identityOperatorOnlyTheChains}>{T.asInTheFile}</Badge>}
        <span className="small text-2">{originLabel(a.details, a.method)}</span>
        {assemblyImportable(a) && (
          <button type="button" className="btn btn-sm right" disabled={!!busy} onClick={() => onImport(a.id)} title={T.createTheTemplateWithThe}>
            {busy === a.id ? <Spinner /> : <Icon name="layers" size={13} />} {T.importAsTemplate}
          </button>
        )}
      </div>
      <DetailGrid items={[
        { label: T.chains2, value: a.chains.length ? T.protein(a.chain_count, a.protein_chains) : "—" },
        { label: T.chainsInTheFile, value: a.source_chains?.length ? a.source_chains.join(", ") : "—" },
        { label: T.atoms, value: a.atoms != null ? a.atoms.toLocaleString("en-US") : "—" },
        { label: T.generators, value: a.generators.length ? a.generators.map((g) => `${g.chains.join(", ")} × ${g.operators}`).join("; ") : "—" },
      ]} />
      <ChainChips chains={a.chains} />
      {a.note && <span className="small" style={{ color: "var(--warn)" }}>{a.note}</span>}
    </div>
  );
}

/**
 * Assemblaggi biologici di un template della libreria (F5.3): stato oligomerico, catene generate con la loro origine e
 * importazione come nuovo template `<ID>_ASM<n>` (coordinate generate con gli operatori di simmetria del file). Per un
 * template che è già un assemblaggio mostra da dove viene.
 */
export function AssembliesCard({ meta, composition, onImported }: { meta: TemplateItem; composition?: ChainComposition; onImported: (id: string) => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, error } = useAsync<AssemblyList>(() => api.templateAssemblies(meta.id), [meta.id]);
  const [busy, setBusy] = useState("");
  if (meta.assembly) {
    const a = meta.assembly;
    return (
      <Card icon="layers" title={T.biologicalAssembly} sub={T.assemblyOf(a.assembly_id, a.source_id)}
        right={<button type="button" className="btn btn-sm btn-primary" onClick={() => navigate(`/modeling?cmplx=${encodeURIComponent(meta.id)}`)}><Icon name="cube" size={14} /> {T.modelTheComplex}</button>}>
        <div className="stack-sm small">
          <span className="text-2">{oligomerLabel(a.oligomeric_details, a.chains.filter((c) => c.protein).length)} · {originLabel(a.details, a.method)}</span>
          <ChainChips chains={a.chains} />
        </div>
      </Card>
    );
  }
  if (loading && !data) return <Card icon="layers" title={T.biologicalAssemblies}><Spinner /></Card>;
  if (error || !data || (!data.assemblies.length && !data.note)) return null;
  const importOne = async (assemblyId: string) => {
    setBusy(assemblyId);
    try {
      const t = await api.importAssembly(meta.id, assemblyId);
      toast.push(t.cached ? T.wasAlreadyInTheLibrary(t.id) : T.assemblyImportedAs(assemblyId, t.id));
      onImported(t.id);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy("");
    }
  };
  return (
    <Card icon="layers" title={T.biologicalAssemblies} sub={data.format === "mmcif" ? T.pdbxStructAssemblyOfThe : T.remark350OfThePdb}>
      {!data.assemblies.length ? <p className="small text-2">{data.note}</p> : (
        <div className="stack-sm">
          {data.assemblies.map((a) => <AssemblyItem key={a.id} a={a} composition={composition} busy={busy} onImport={importOne} />)}
        </div>
      )}
      <p className="small text-2" style={{ marginTop: 10 }}>
        {T.theAsymmetricUnitOfThe}
      </p>
    </Card>
  );
}
