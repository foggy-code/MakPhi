/** Testi rivolti all'utente di src/pages/PirEditor.tsx. */
export const PIR_EDITOR = {
  generateAlignmentWithModeller: "Generate alignment with MODELLER",
  close: "Close",
  align: "Align",
  templates: "Templates",
  chosen: (templatesCount: number) => `${templatesCount} chosen`,
  withSeveralTemplatesModellerSuperposes:
    "With several templates MODELLER superposes them structurally (salign) and aligns the target to the " +
    "common profile.",
  modellerAlignmentJob: (fromJob: string) => `MODELLER alignment (job ${fromJob})`,
  theFileDoesNotContain:
    "The file does not contain an alignment: at least two aligned sequences are needed (PIR, aligned FASTA, " +
    "Clustal…).",
  alignmentConvertedToPirSpecify: (format_label: string) =>
    `${format_label} alignment converted to PIR: specify which entries are templates (structureX) before ` +
    `modeling.`,
  pirAlignment: "PIR alignment",
  documentSaved: "Document saved",
  pirEditor: "PIR editor",
  targetTemplateAlignmentInThe:
    "Target–template alignment in the MODELLER format. Correct the gaps by hand in the critical regions " +
    "(loops, active sites) before modeling.",
  generateWithModeller: "Generate with MODELLER",
  openFile: "Open file",
  new: "New",
  projectDocumentsCollapsed: "Project documents (collapsed)",
  showTheProjectDocuments: "Show the project documents",
  documents: "Documents",
  projectDocuments: "Project documents",
  hidesTheDocumentsTheEditor: "Hides the documents: the editor takes the whole width",
  collapse: "Collapse",
  noDocuments: "No documents",
  generateAnAlignmentOrSave: "Generate an alignment or save one from the Alignments page.",
  documentName: "Document name",
  nameChanged: "name changed",
  save: "Save",
  deleteTheDocument: "Delete the document",
  model: "Model",
  noAlignmentOpen: "No alignment open",
  generateAnAlignmentWithModeller:
    "Generate an alignment with MODELLER, open a file (PIR, aligned FASTA, Clustal…), or choose a project " +
    "document.",
  alignment: (target: string, templates: string) => `Alignment ${target} · ${templates}`,
  alignmentGeneratedCheckItAnd: "Alignment generated: check it and save it",
  deleteThisDocument: "Delete this document?",
  delete: "Delete",
};
