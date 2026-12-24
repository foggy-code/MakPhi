import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import type { ComplexResult } from "../api/types";
import { missingAssessment } from "../lib/complex";
import { ToastProvider } from "../lib/context";
import { ComplexResults } from "./ComplexResults";

// Markup statico (react-dom/server): tabella del confronto delle interfacce di un omodimero, senza browser.
const render = (node: ReactNode) => renderToStaticMarkup(<MemoryRouter><ToastProvider>{node}</ToastProvider></MemoryRouter>);

const COMPLEX: ComplexResult = {
  chains: [
    { index: 0, model_chain: "A", template_chain: "A", length: 76, name: "ub1", same_as: null },
    { index: 1, model_chain: "B", template_chain: "B", length: 76, name: "ub1", same_as: "A" },
  ],
  symmetry: { requested: true, applied: true, groups: [["A", "B"]], weight: 1 },
  template: "UBQD_AB",
  mode: "complex",
  assessment: {
    version: 1, template: "UBQD_AB", chains: [{ template: "A", model: "A" }, { template: "B", model: "B" }],
    interfaces: { version: 1, method: "Shrake-Rupley", chains: ["A", "B"], min_delta: 1, pairs: [] },
    template_interfaces: null,
    comparison: [{
      template_chains: ["A", "B"], model_chains: ["A", "B"], status: "high", tone: "ok", area_template: 122.9, area_model: 117.2,
      area_ratio: 95.4, template_residues: 8, conserved: 6, conserved_percent: 75, unaligned: 0, conserved_residues: [], lost_residues: [],
      fnat: 1, irms: 0.35, lrms: 1.66, dockq: 0.97, dockq_class: "high", native_contacts: 5, reproduced_contacts: 5, receptor: "A", ligand: "B",
      text: "Interfaccia del template riprodotta: DockQ 0,97 …",
    }],
    status: "high", tone: "ok", summary: "…", notes: [], limits: "Il template non è la struttura vera del complesso.",
  },
};

describe("risultati di un complesso", () => {
  it("catene, simmetria e confronto dell'interfaccia con il template", () => {
    const html = render(<ComplexResults jobId="j" complex={COMPLEX} selected="m1.pdb" best="m1.pdb" onView={() => undefined} />);
    expect(html).toContain("Complex · 2 chains");
    expect(html).toContain("A ← chain A of the template (76 aa, ub1); B ← chain B of the template (76 aa, same as A)");
    expect(html).toContain("Symmetry restraints on the C-alphas between A = B (weight 1.0)");
    expect(html).toContain("75% (6/8)");
    expect(html).toContain("0.97");
    expect(html).toContain(">high<");
    expect(html).toContain("Il template non è la struttura vera del complesso.");
  });

  it("modello migliore senza analisi delle interfacce: analisi non riuscita, non «nel risultato del migliore»", () => {
    const html = render(<ComplexResults jobId="j" complex={{ ...COMPLEX, assessment: null, symmetry: { ...COMPLEX.symmetry, applied: false } }} selected="m1.pdb" best="m1.pdb" onView={() => undefined} />);
    expect(html).toContain("Interface analysis failed for the best model (m1.pdb): see the job log.");
    expect(html).not.toContain("sono nel risultato per il modello migliore");
    expect(html).toContain("Symmetry requested but not applied");
  });

  it("altro modello senza confronto nel rapporto di qualità: non analizzato, non «non riuscito»", () => {
    expect(missingAssessment("m2.pdb", "m1.pdb")).toEqual({
      tone: "info",
      text: "Interfaces not analyzed for m2.pdb: they are in the result for the best model and in the report of the models with the quality analysis.",
    });
    expect(missingAssessment("m1.pdb", "m1.pdb")).toEqual({
      tone: "warn", text: "Interface analysis failed for the best model (m1.pdb): see the job log.",
    });
  });

  it("catena del template allineata solo a gap: «?» al posto della catena del modello", () => {
    const comparison = [{ ...COMPLEX.assessment!.comparison[0], model_chains: ["A", null], dockq: null }];
    const html = render(<ComplexResults jobId="j" complex={{ ...COMPLEX, assessment: { ...COMPLEX.assessment!, comparison } }} selected="m1.pdb" best="m1.pdb" onView={() => undefined} />);
    expect(html).toContain("<b>A–?</b>");
  });
});
