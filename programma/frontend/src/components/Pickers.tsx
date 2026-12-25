import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api/client";
import type { JobSummary, ParsedFile, Sequence, StructureSource, TemplateAnalysis, TemplateItem, TemplateRef, UploadedStructure } from "../api/types";
import { isAlphaFoldId, plddtLabel, plddtTone, predictorBadge, predictorTitle } from "../lib/alphafold";
import { useProject, useToast } from "../lib/context";
import { fmtInt, fmtNum } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { CLASS_LABEL, defaultTransfer, groupClass, groupTitle } from "../lib/ligands";
import { jobChoices, modelChoices, modelFiles, parsePastedSequence, pastedTextMatches } from "../lib/picker";
import { residueRanges } from "../lib/workflowView";
import { FileButton, SequenceFileButton } from "./FileLoad";
import { Icon } from "./Icon";
import { useTemplateUpload } from "./TemplateUpload";
import { Badge, DetailGrid, DropZone, ExpandButton, Segmented, useExpanded } from "./ui";
import { PICKERS as T } from "../text/components/pickers";

/** Attesa prima di scaricare da RCSB o AlphaFold DB un template che la libreria non ha (404). */
export const AUTO_FETCH_DELAY_MS = 600;

/** Dati del template scelto (pannello espanso del selettore): metodo, qualità, catene, mancanti, gruppi eteroatomici. */
function TemplateFacts({ a }: { a: TemplateAnalysis }) {
  const groups = a.ligands.map((g) => `${groupTitle(g)} (${g.label ?? CLASS_LABEL[groupClass(g)]})`);
  return (
    <DetailGrid items={[
      { label: T.method, value: a.header.method || a.meta.method || "—" },
      a.meta.predicted
        ? { label: T.confidence, value: plddtLabel(a.meta.plddt_mean) }
        : { label: T.resolution, value: a.header.resolution ? `${fmtNum(a.header.resolution, 2)} Å` : "—" },
      { label: T.chains, value: a.chains.map((c) => `${c.chain} ${c.first}–${c.last} (${fmtInt(c.residues)} aa)`).join(" · ") || "—" },
      { label: T.missingResidues, value: a.header.missing_residues.length ? residueRanges(a.header.missing_residues) : T.none },
      { label: T.breaks, value: a.chains.reduce((n, c) => n + c.breaks.length, 0) || T.none },
      { label: T.heteroatomGroups, value: groups.length ? groups.join(", ") : T.none },
    ]} />
  );
}

/** Sequenza bersaglio: da progetto, incollata (FASTA o testo) oppure da file in qualunque formato comune. */
export function SequencePicker({ value, onChange, label = T.targetSequence }: {
  value: { name: string; sequence: string };
  onChange: (v: { name: string; sequence: string; id?: string }) => void;
  label?: string;
}) {
  const { projectId } = useProject();
  const { data: seqs } = useAsync<Sequence[]>(() => (projectId ? api.sequences(projectId) : Promise.resolve([])), [projectId]);
  const [mode, setMode] = useState<"project" | "paste" | "file">("project");
  const [fromFile, setFromFile] = useState<ParsedFile | null>(null);
  // testo grezzo del campo «Incolla»: un'intestazione FASTA in corso di scrittura resta visibile (parsePastedSequence)
  const [pasted, setPasted] = useState(value.sequence);
  useEffect(() => {
    setPasted((raw) => (pastedTextMatches(raw, value) ? raw : value.sequence));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- value conta per nome e sequenza
  }, [value.name, value.sequence]);
  useEffect(() => {
    if (seqs && seqs.length === 0) setMode((m) => (m === "project" ? "paste" : m));
  }, [seqs]);
  const selectedId = seqs?.find((s) => s.sequence === value.sequence && s.name === value.name)?.id ?? "";
  const fileIndex = fromFile?.records.findIndex((r) => r.sequence === value.sequence && r.name === value.name) ?? -1;
  return (
    <div className="stack-sm">
      <div className="row">
        <b className="small">{label}</b>
        <div className="right">
          <Segmented label={T.originOfTheSequence} value={mode} onChange={setMode} options={[{ value: "project", label: T.fromTheProject }, { value: "paste", label: T.paste }, { value: "file", label: T.fromFile }]} />
        </div>
      </div>
      {mode === "file" ? (
        <div className="stack-sm">
          <div className="row">
            <SequenceFileButton
              onLoaded={(parsed) => {
                setFromFile(parsed);
                const first = parsed.records[0];
                onChange({ name: first.name, sequence: first.sequence });
              }}
            >
              {T.chooseAFile}
            </SequenceFileButton>
            {fromFile && <span className="small text-2 ellipsis" style={{ maxWidth: 260 }} title={fromFile.filename}>{fromFile.filename} · {fromFile.format_label}</span>}
          </div>
          {fromFile && fromFile.records.length > 1 && (
            <select className="input" aria-label={T.sequenceInTheFile} value={fileIndex} onChange={(e) => {
              const r = fromFile.records[Number(e.target.value)];
              if (r) onChange({ name: r.name, sequence: r.sequence });
            }}>
              {fromFile.records.map((r, i) => (
                <option key={i} value={i}>{r.name} · {r.length} aa {r.description ? `· ${r.description.slice(0, 50)}` : ""}</option>
              ))}
            </select>
          )}
          {!fromFile && <span className="small text-2">{T.fastaPirClustalGenBankUniProt}</span>}
        </div>
      ) : mode === "project" ? (
        <select
          className="input"
          aria-label={T.projectSequence}
          value={selectedId}
          onChange={(e) => {
            const s = seqs?.find((x) => x.id === e.target.value);
            if (s) onChange({ name: s.name, sequence: s.sequence, id: s.id });
          }}
        >
          <option value="">{seqs?.length ? T.chooseASequence : T.noSequencesInTheProject}</option>
          {seqs?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} · {s.length} aa
            </option>
          ))}
        </select>
      ) : (
        <>
          <input className="input" placeholder={T.nameEGTarget} value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} />
          <textarea
            className="input"
            rows={5}
            placeholder={T.aminoAcidSequenceTextOr}
            value={pasted}
            onChange={(e) => {
              setPasted(e.target.value);
              const next = parsePastedSequence(e.target.value, value);
              if (next.name !== value.name || next.sequence !== value.sequence) onChange(next);
            }}
          />
        </>
      )}
      {value.sequence && <span className="small text-2">{T.residues(value.name || T.unnamed, value.sequence.replace(/[^A-Za-z]/g, "").length)}</span>}
    </div>
  );
}

/** Selezione di uno o più template della libreria con catene e ligandi. `ligands` = false nasconde la casella
 *  "Ligandi" del singolo template: in Modellazione la scelta dei gruppi da trasferire ha un riquadro proprio
 *  (LigandPicker), nell'Editor PIR i ligandi non entrano nell'allineamento (li aggiunge la modellazione).
 *  `onAnalysis`: ogni analisi letta (anche dopo il download da RCSB o AlphaFold DB), per chi ne ha bisogno accanto. */
export function TemplatePicker({ value, onChange, max = 10, ligands = true, onAnalysis }: {
  value: TemplateRef[];
  onChange: (v: TemplateRef[]) => void;
  max?: number;
  ligands?: boolean;
  onAnalysis?: (id: string, analysis: TemplateAnalysis) => void;
}) {
  const toast = useToast();
  const { data: templates, reload } = useAsync<TemplateItem[]>(() => api.templates(), []);
  const [adding, setAdding] = useState("");
  const [analysis, setAnalysis] = useState<Record<string, TemplateAnalysis>>({});
  const [status, setStatus] = useState<Record<string, "loading" | "fetching" | "ok" | "error">>({});
  const open = useExpanded<string>();
  const valueRef = useRef(value);
  valueRef.current = value;
  // lettura in corso di ogni template: un template tolto (o rimesso) cambia il numero e la lettura vecchia non scrive
  // più nulla; allo smontaggio nessuna lettura scrive (né scarica)
  const attempts = useRef(new Map<string, number>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Analizza i template scelti; i codici PDB assenti dalla libreria vengono scaricati da RCSB, gli id
  // AF-<ACC>-F<n> (risultati del motore AlphaFold) da AlphaFold DB, dopo AUTO_FETCH_DELAY_MS e solo se il template
  // è ancora scelto: un id provvisorio (scritto a metà, tolto subito) non avvia un download.
  useEffect(() => {
    value.forEach((t) => {
      if (status[t.id]) return;
      const attempt = (attempts.current.get(t.id) ?? 0) + 1;
      attempts.current.set(t.id, attempt);
      const live = () => mounted.current && attempts.current.get(t.id) === attempt;
      setStatus((s) => ({ ...s, [t.id]: "loading" }));
      api
        .template(t.id)
        .catch(async (err: ApiError): Promise<TemplateAnalysis | null> => {
          const fetcher = err.status !== 404 ? null
            : /^[0-9][A-Za-z0-9]{3}$/.test(t.id) ? api.fetchTemplate
            : isAlphaFoldId(t.id) ? api.fetchAlphaFold : null;
          if (!fetcher) throw err;
          await new Promise((resolve) => setTimeout(resolve, AUTO_FETCH_DELAY_MS));
          if (!live()) return null;
          if (!valueRef.current.some((v) => v.id === t.id)) {
            // tolto nell'attesa (anche dalla pagina, senza «Rimuovi»): niente download, e se torna si rilegge da capo
            setStatus(({ [t.id]: _old, ...rest }) => rest);
            return null;
          }
          setStatus((s) => ({ ...s, [t.id]: "fetching" }));
          await fetcher(t.id);
          if (live()) reload();
          return api.template(t.id);
        })
        .then((a) => {
          if (!a || !live()) return;
          setAnalysis((prev) => ({ ...prev, [t.id]: a }));
          setStatus((s) => ({ ...s, [t.id]: "ok" }));
          onAnalysis?.(t.id, a);
          const chosen = valueRef.current.find((v) => v.id === t.id);
          if (chosen && !chosen.chains.length && a.chains.length) {
            onChange(valueRef.current.map((v) => (v.id === t.id ? { ...v, chains: [a.chains[0].chain] } : v)));
          }
        })
        .catch(() => {
          if (live()) setStatus((s) => ({ ...s, [t.id]: "error" }));
        });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo per i template aggiunti (ids): value si legge da valueRef, status evita le richieste doppie
  }, [value.map((t) => t.id).join(",")]);
  // template non più scelto: stato e analisi in memoria si dimenticano, così se torna (anche con un file nuovo o
  // dopo un errore) l'effetto qui sopra lo rilegge da capo; la sua lettura in corso non scrive più
  const forget = (id: string) => {
    attempts.current.set(id, (attempts.current.get(id) ?? 0) + 1);
    setStatus(({ [id]: _old, ...rest }) => rest);
    setAnalysis(({ [id]: _old, ...rest }) => rest);
  };
  // file caricato per un template già scelto: analisi riletta, restano le catene che ci sono ancora
  const reanalyze = (id: string) => {
    setStatus((s) => ({ ...s, [id]: "loading" }));
    api.template(id)
      .then((a) => {
        if (!mounted.current) return;
        setAnalysis((prev) => ({ ...prev, [id]: a }));
        setStatus((s) => ({ ...s, [id]: "ok" }));
        onAnalysis?.(id, a);
        const names = new Set(a.chains.map((c) => c.chain));
        onChange(valueRef.current.map((v) => {
          if (v.id !== id) return v;
          const chains = v.chains.filter((c) => names.has(c));
          return { ...v, chains: chains.length || !a.chains.length ? chains : [a.chains[0].chain] };
        }));
      })
      .catch(() => {
        if (mounted.current) setStatus((s) => ({ ...s, [id]: "error" }));
      });
  };
  // «Da file»: con lo stesso id di un template in libreria si chiede se sostituirlo (useTemplateUpload). Un id già
  // scelto si rilegge subito; uno nuovo, o tolto dalla scelta dopo l'analisi del file di prima, si aggiunge senza
  // l'analisi vecchia e l'effetto lo rilegge.
  const { upload, busy: uploading, dialog: replaceDialog } = useTemplateUpload((t, replaced) => {
    reload();
    const current = valueRef.current;
    if (current.some((v) => v.id === t.id)) reanalyze(t.id);
    else {
      forget(t.id);
      onChange([...current, { id: t.id, chains: t.chains?.slice(0, 1) ?? [] }]);
    }
    toast.push(replaced ? T.templateReplacedInTheLibrary(t.id) : T.templateAddedToTheLibrary(t.id));
  });
  const add = (id: string) => {
    if (!id || value.some((v) => v.id === id) || value.length >= max) return;
    const tpl = templates?.find((t) => t.id === id);
    onChange([...value, { id, chains: tpl?.chains?.slice(0, 1) ?? [] }]);
  };
  return (
    <div className="stack-sm">
      <div className="row">
        <select className="input" aria-label={T.addATemplateFromThe} style={{ flex: 1 }} value={adding} onChange={(e) => setAdding(e.target.value)} onFocus={reload}>
          <option value="">{templates?.length ? T.addATemplateFromTheLibrary : T.libraryEmptyDownloadATemplate}</option>
          {templates?.filter((t) => !value.some((v) => v.id === t.id)).map((t) => (
            <option key={t.id} value={t.id}>
              {t.id} · {t.title ? t.title.slice(0, 60) : t.source} {t.resolution ? `· ${t.resolution} Å` : ""}
            </option>
          ))}
        </select>
        <button className="btn" disabled={!adding} onClick={() => { add(adding); setAdding(""); }}>
          <Icon name="plus" size={14} /> {T.add}
        </button>
        <FileButton
          accept=".pdb,.ent,.cif,.mmcif"
          small={false}
          disabled={value.length >= max}
          busy={uploading}
          title={T.uploadAPdbMmCIFFile}
          onFile={upload}
        >
          {T.fromFile}
        </FileButton>
      </div>
      {value.map((t) => {
        const a = analysis[t.id];
        // casella «Ligandi»: solo con gruppi che la scelta predefinita trasferisce davvero dalle catene scelte
        const transfer = ligands && a ? defaultTransfer(t, a) : null;
        const isOpen = open.has(t.id);
        return (
          <div key={t.id} className="card flat" style={{ padding: "10px 12px" }}>
            <div className="row">
              {a && <ExpandButton open={isOpen} onClick={() => open.toggle(t.id)} label={T.dataOf(t.id)} />}
              <b>{t.id}</b>
              {status[t.id] === "loading" && <span className="small text-2 row" style={{ gap: 6 }}><span className="spinner" style={{ width: 12, height: 12 }} aria-hidden="true" /> {T.analyzing}</span>}
              {status[t.id] === "fetching" && <span className="badge badge-info"><span className="spinner" style={{ width: 10, height: 10 }} aria-hidden="true" /> {T.downloadingFrom(isAlphaFoldId(t.id) ? "AlphaFold DB" : "RCSB")}</span>}
              {status[t.id] === "error" && <span className="badge badge-err">{T.notAvailable}</span>}
              {a?.meta.predicted && (
                <>
                  <Badge tone="warn" title={predictorTitle({ ...a.meta, id: t.id })}>{predictorBadge({ ...a.meta, id: t.id })}</Badge>
                  <Badge tone={plddtTone(a.meta.plddt_mean)}>{plddtLabel(a.meta.plddt_mean)}</Badge>
                </>
              )}
              <span className="small text-2 ellipsis" style={{ maxWidth: 260 }} title={a?.header.title}>{a?.header.title}</span>
              <button className="btn btn-ghost btn-icon right" onClick={() => { forget(t.id); onChange(value.filter((v) => v.id !== t.id)); }} aria-label={T.remove(t.id)} title={T.remove2}>
                <Icon name="x" size={14} />
              </button>
            </div>
            <div className="row small" style={{ marginTop: 6 }}>
              <span className="text-2">{T.chains2}</span>
              {(a?.chains ?? []).map((c) => (
                <label key={c.chain} className="check" title={T.residues2(c.residues, c.first, c.last)}>
                  <input
                    type="checkbox"
                    checked={t.chains.includes(c.chain)}
                    onChange={(e) =>
                      onChange(value.map((v) => (v.id === t.id ? { ...v, chains: e.target.checked ? [...v.chains, c.chain] : v.chains.filter((x) => x !== c.chain) } : v)))
                    }
                  />
                  {c.chain} <span className="text-2">({c.residues} aa)</span>
                </label>
              ))}
              {transfer && transfer.names.length > 0 && (
                <label className="check right" title={T.copyIntoTheModelThe(transfer.excluded.length ? T.excluded(transfer.excluded.join("; ")) : "")}>
                  <input type="checkbox" checked={!!t.hetatm} onChange={(e) => onChange(value.map((v) => (v.id === t.id ? { ...v, hetatm: e.target.checked } : v)))} />
                  {T.ligands(transfer.names.join(", "))}
                </label>
              )}
            </div>
            {a && isOpen && <div style={{ marginTop: 10 }}><TemplateFacts a={a} /></div>}
          </div>
        );
      })}
      {replaceDialog}
    </div>
  );
}

/** Scelta di una struttura: template della libreria, modello prodotto da un job o file PDB/mmCIF caricato. */
export function StructurePicker({ value, onChange, label = T.structure }: { value: StructureSource | null; onChange: (v: StructureSource | null) => void; label?: string }) {
  const { projectId } = useProject();
  const toast = useToast();
  const { data: templates } = useAsync<TemplateItem[]>(() => api.templates(), []);
  const { data: jobs } = useAsync<JobSummary[]>(() => api.jobs({ kind: "model", status: "completed", project_id: projectId ?? undefined, limit: 30 }), [projectId]);
  const [kind, setKind] = useState<"template" | "job" | "upload">(value?.type === "job" ? "job" : value?.type === "upload" ? "upload" : "template");
  const [jobId, setJobId] = useState(value?.job_id ?? "");
  const [uploaded, setUploaded] = useState<UploadedStructure | null>(null);
  // Allinea lo stato interno quando la sorgente arriva dall'esterno (es. link da un'altra pagina).
  useEffect(() => {
    if (value?.type === "job") {
      setKind("job");
      setJobId(value.job_id ?? "");
    } else if (value?.type === "template") setKind("template");
    else if (value?.type === "upload") setKind("upload");
  }, [value?.type, value?.job_id]);
  const [models, setModels] = useState<string[]>([]);
  const [jobTitle, setJobTitle] = useState<string | null>(null);
  useEffect(() => {
    setModels([]);
    setJobTitle(null);
    if (!jobId) return;
    let current = true;
    // i job senza elenco di modelli (pipeline) non ne danno: il modello del link resta comunque scelto (modelChoices)
    api.job<unknown>(jobId)
      .then((j) => {
        if (!current) return;
        setModels(modelFiles(j.result));
        setJobTitle(j.title || null);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [jobId]);
  // un job o un modello arrivati da un link (pipeline, loop, job più vecchio) restano visibili come scelti
  const jobOptions = jobChoices(jobs, jobId, jobTitle);
  const chosenFile = value?.type === "job" && value.job_id === jobId ? value.file : null;
  const modelOptions = modelChoices(models, chosenFile);
  return (
    <div className="stack-sm">
      <div className="row">
        <b className="small">{label}</b>
        <div className="right">
          <Segmented label={T.originOfTheStructure} value={kind} onChange={(k) => { setKind(k); onChange(k === "upload" && uploaded ? uploaded.source : null); }} options={[{ value: "template", label: T.library }, { value: "job", label: T.model }, { value: "upload", label: "File" }]} />
        </div>
      </div>
      {kind === "upload" ? (
        <div className="stack-sm">
          <DropZone
            accept=".pdb,.ent,.cif,.mmcif"
            label={uploaded && value?.type === "upload" ? <><b>{uploaded.filename}</b> {T.chainsDragAnotherFileTo(uploaded.chains.map((c) => c.chain).join(", "))}</>
              : value?.type === "upload" && value.file ? <><b>{value.file}</b> {T.fromALinkDragAnother}</>
              : <>{T.dragAFile} <b>.pdb</b> {T.or} <b>.cif</b> {T.orClick}</>}
            onFile={(file) =>
              api.uploadStructure(file)
                .then((u) => { setUploaded(u); onChange({ ...u.source, chain: value?.chain }); })
                .catch(toast.error)
            }
          />
          <span className="small text-2">{T.theFileStaysAmongThe}</span>
        </div>
      ) : kind === "template" ? (
        <select className="input" aria-label={T.libraryTemplate(label)} value={value?.type === "template" ? value.id : ""} onChange={(e) => onChange(e.target.value ? { type: "template", id: e.target.value, chain: value?.chain } : null)}>
          <option value="">— template —</option>
          {templates?.map((t) => (
            <option key={t.id} value={t.id}>{t.id} {t.title ? `· ${t.title.slice(0, 50)}` : ""}</option>
          ))}
        </select>
      ) : (
        <div className="grid grid-2">
          <select className="input" aria-label={T.modelingJob(label)} value={jobId} onChange={(e) => { setJobId(e.target.value); onChange(null); }}>
            <option value="">{T.modelingJob2}</option>
            {jobOptions.map((j) => (
              <option key={j.value} value={j.value}>{j.label}</option>
            ))}
          </select>
          <select className="input" aria-label={T.model2(label)} value={chosenFile ?? ""} disabled={!modelOptions.length} onChange={(e) => onChange(e.target.value ? { type: "job", job_id: jobId, file: e.target.value } : null)}>
            <option value="">{T.model3}</option>
            {modelOptions.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
