/** Testi rivolti all'utente di src/components (i file con pochi testi). */

/** Testi rivolti all'utente di src/components/AlignmentEditor.tsx. */
export const ALIGNMENT_EDITOR = {
  secondaryStructure: "Secondary structure",
  dsspOnTheStructureFiles:
    "DSSP on the structure files of the library; the residues of the structures cannot be replaced.",
  gorPredictionFromTheSequence:
    "GOR prediction from the sequence alone (heuristic, not data); substitutions apply to every sequence.",
  dsspNotAvailableForStructures:
    "DSSP not available for structures that are not in the library (uploaded files, models).",
  structure: "structure",
  sequence: "sequence",
};

/** Testi rivolti all'utente di src/components/AutoQmeanNotice.tsx. */
export const AUTO_QMEAN_NOTICE = {
  completed: "completed",
  failed: "failed",
  cancelled: "cancelled",
  computation: "computation",
  computations: "computations",
  ofFinished: (done: string | number, total: string) => `${done} of ${total} finished`,
  computationsBeingPrepared: "computations being prepared",
  automaticQmeanRunningDownloadedNow: (note: string, what: string) =>
    `Automatic QMEAN running: ${note}. ${what} downloaded now does not contain the missing QMEAN scores yet: ` +
    `it is better to wait for the end (the email notice, if requested, is sent then).`,
  automaticQmeanFinishedDownloadedNow: (total: string, autoQmeanDetail: string, what: string) =>
    `Automatic QMEAN finished: ${total} (${autoQmeanDetail}). ${what} downloaded now contains the scores.`,
};

/** Testi rivolti all'utente di src/components/CacheOption.tsx. */
export const CACHE_OPTION = {
  recomputeIgnoringTheCache: "Recompute ignoring the cache",
  theComputationCacheIsDisabled:
    "The computation cache is disabled in Settings (Space and temporary files): every computation is done " +
    "again.",
  repeatsTheComputationEvenIf:
    "Repeats the computation even if an identical one is in the cache, and replaces the saved result. Online " +
    "searches (RCSB, NCBI, AlphaFold DB) in the cache are valid for 7 days.",
  cacheDisabledInSettings: "(cache disabled in Settings)",
  resultReusedFromAnIdentical:
    "Result reused from an identical computation: no new computation. To repeat it use \"Recompute ignoring " +
    "the cache\".",
};

/** Testi rivolti all'utente di src/components/ErrorBoundary.tsx. */
export const ERROR_BOUNDARY = {
  interfaceError: "Interface error",
  anErrorOccurredInThe: "An error occurred in the interface",
  thePageWasNotDrawn: "The page was not drawn; the running computations continue on the server.",
  technicalDetails: "Technical details",
  reloadThePage: "Reload the page",
  tryAgain: "Try again",
  copyTheDetails: "Copy the details",
};

/** Testi rivolti all'utente di src/components/FileLoad.tsx. */
export const FILE_LOAD = {
  loadFromFile: "Load from file",
  readingTheFile: "Reading the file…",
  chooseAFileOrDrag: "Choose a file or drag it here",
  fastaPirClustalStockholmMsf:
    "FASTA, PIR, Clustal, Stockholm, MSF, GenBank, EMBL, UniProt, PDB/mmCIF, or plain text (also .gz)",
  sequence: "sequence",
  sequences: "sequences",
};

/** Testi rivolti all'utente di src/components/MetricNotes.tsx. */
export const METRIC_NOTES = {
  readingThresholds: (name: string) => `Reading thresholds: ${name}`,
};

/** Testi rivolti all'utente di src/components/NotifyOption.tsx. */
export const NOTIFY_OPTION = {
  afterTheQmeanComputations: ", after the QMEAN computations",
  notifyMeByEmailAt: (note: string) =>
    `Notify me by email at the end${note} (only outcome and number of items, no results)`,
  nameExampleOrg: "name@example.org",
  addressForTheNotice: "Address for the notice",
  invalidEmailAddress: "Invalid email address.",
};

/** Testi rivolti all'utente di src/components/PipelineItemActions.tsx. */
export const PIPELINE_ITEM_ACTIONS = {
  view: "View",
  viewTheModelIn3d: "View the model in 3D",
  quality: "Quality",
  qualityOfTheModel: "Quality of the model",
  downloadPdb: "Download PDB",
  downloadThePdbOfThe: "Download the PDB of the model",
  theReportIncludesTheCurrent: "The report includes the current 3D view.",
  modelOf: (name: string) => `Model of ${name}`,
};

/** Testi rivolti all'utente di src/components/PirStructureView.tsx. */
export const PIR_STRUCTURE_VIEW = {
  show: "Show",
  n3dViewOfTheTemplate: "3D view of the template",
  showsTheStructureOfThe:
    "Shows the structure of the template under the cursor with the residue highlighted: useful to see " +
    "whether an insertion falls on an exposed loop.",
  noLibraryTemplateMatchedTo:
    "No library template matched to the entries (it needs the secondary structure enabled and the template " +
    "in the Template library).",
  loadingThe3dView: "Loading the 3D view",
  clickAResidueTheGrid: (code: string) => `Click a residue: the grid cursor moves to its column in the entry ${code}.`,
};

/** Testi rivolti all'utente di src/components/PlddtOption.tsx. */
export const PLDDT_OPTION = {
  removeFromTheAlphaFoldTemplates: "Remove from the AlphaFold templates the residues with pLDDT <",
  pLDDTThreshold: "pLDDT threshold",
  lowConfidenceRegionsOftenDisordered: (plddtDefault: number) =>
    `Low-confidence regions (often disordered) degrade the model: the removed residues become gaps in the ` +
    `alignment and MODELLER builds them without restraints from the template. Default ${plddtDefault}: below ` +
    `it, AlphaFold DB considers the backbone not very reliable. Experimental structures are never trimmed.`,
};

/** Testi rivolti all'utente di src/components/ReportButton.tsx. */
export const REPORT_BUTTON = {
  selfContainedHtmlReportTo: "Self-contained HTML report, to open in the browser and print to PDF",
  withThe3dViewIf: " (with the 3D view if it is open)",
  downloadTheHtmlReport: "Download the HTML report",
  preparingTheReport: "Preparing the report",
  preparing: " Preparing…",
};

/** Testi rivolti all'utente di src/components/ReproButton.tsx. */
export const REPRO_BUTTON = {
  reproducibilityPackageDownloadedRerunIt:
    "Reproducibility package downloaded: rerun it from Jobs → \"Rerun from package\".",
  downloadTheReproducibilityPackage: "Download the reproducibility package",
  archiveForRerunningAndChecking:
    "Archive for rerunning and checking the computation: versions, full parameters, random seeds, inputs, " +
    "and results with checksums (without license keys or personal data)",
  reproducibilityPackage: " Reproducibility package",
};

/** Testi rivolti all'utente di src/components/ShortcutsHelp.tsx. */
export const SHORTCUTS_HELP = {
  then: " then ",
  keyboardShortcuts: "Keyboard shortcuts",
  general: "General",
  goToAPage: "Go to a page",
  alignmentGridPirEditorAlignments: "Alignment grid (PIR editor, Alignments)",
  whileYouTypeInA: (note: string) =>
    `While you type in a field only ${note} K and Esc apply: the other keys go to the field. With a dialog ` +
    `open, navigation is suspended. The page letters are also shown next to the entries of the sidebar.`,
};

/** Testi rivolti all'utente di src/components/TemplateUpload.tsx. */
export const TEMPLATE_UPLOAD = {
  replacePutsTheFileIn: (message: string, name: string) =>
    `${message} "Replace" puts the file "${name}" in its place. To keep both, cancel and upload the file ` +
    `again with another name: the template identifier comes from the file name.`,
  replace: "Replace",
};

/** Testi rivolti all'utente di src/components/ValueBars.tsx. */
export const VALUE_BARS = {
  items: "items",
};
