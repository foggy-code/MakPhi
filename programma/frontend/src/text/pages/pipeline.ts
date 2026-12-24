/** Testi rivolti all'utente di src/pages/Pipeline.tsx. */
export const PIPELINE = {
  sequence: "Sequence",
  status: "Status",
  identity: "Identity",
  coverage: "Coverage",
  grade: "Grade",
  favPercent: "Fav. %",
  clash: "Clash",
  zipBeingPreparedItContinues: "ZIP being prepared: it continues even if you close the browser",
  zipBeingPrepared: "ZIP being prepared",
  zipBeingPreparedPercent: (pct: number) => `ZIP being prepared · ${pct}%`,
  model: "model",
  models: "models",
  report: "report",
  reports: "reports",
  prepared: (finished_at: string, models: string, reports: string) => `Prepared ${finished_at}: ${models}, ${reports}`,
  downloadZip: (size: string) => `Download ZIP (${size})`,
  theZipCanBePrepared: "The ZIP can be prepared when the pipeline has finished",
  lastAttemptFailed: (error: string) => `Last attempt failed: ${error}`,
  preparesTheArchiveWithModels:
    "Prepares the archive with models, quality reports, and HTML reports: in the background, with its " +
    "progress",
  recreateZip: "Recreate ZIP",
  prepareZipOfTheModels: "Prepare ZIP of the models",
  bestOfTheSequence: "Best of the sequence",
  yesLowestZDOPEAmongThe: "yes (lowest zDOPE among the templates)",
  no: "no",
  length: "Length",
  overallCoverage: "Overall coverage",
  originOfTheTemplate: "Origin of the template",
  alphaFoldDbPredicted: "AlphaFold DB (predicted)",
  ramachandranFavored: "Ramachandran favored",
  bestModel: "Best model",
  duration: "Duration",
  finished: "Finished",
  residuesRemovedLowPLDDT: "Residues removed (low pLDDT)",
  searchFromTheCache: "Search from the cache",
  excludedCandidates: "Excluded candidates",
  reasonsInTheLog: (excluded_templates: number) => `${excluded_templates} (reasons in the log)`,
  identityOrCoverageBelowThe:
    "Identity or coverage below the twilight zone threshold: the model must be checked carefully.",
  chosenTemplates: "Chosen templates",
  resultsPerSequenceAndTemplate: "Results per sequence and template",
  resultsPerSequence: "Results per sequence",
  rowsOfThePage: "rows of the page",
  downloadTheFullTableOf: "Download the full table of the pipeline results (CSV)",
  pipelineTableCsv: "Pipeline table (CSV)",
  theZip: "The ZIP",
  statusOfThePairs: "Status of the pairs",
  statusOfTheSequences: "Status of the sequences",
  sequence2: "sequence",
  sequences: "sequences",
  templates: (sequenceCount: string, templatesCount: number, totalItems: string) =>
    `${sequenceCount} × ${templatesCount} ${templatesCount === 1 ? "template" : "templates"} = ${totalItems}`,
  ofThePipeline: (total: string) => `${total} of the pipeline`,
  pipelineStatus: (jobId: string) => `pipeline_${jobId}_status`,
  viewOfTheResults: "View of the results",
  table: "Table",
  sequencesTemplatesMatrix: "Sequences × templates matrix",
  theBestOfEachSequence:
    "The best of each sequence is the model with the lowest zDOPE among its templates; each pair has its own " +
    "quality analysis.",
  all: "All",
  searchForASequenceOr: "Search for a sequence or template",
  filterBySequence: "Filter by sequence",
  allTheSequences: (sequencesCount: number) => `All the sequences (${sequencesCount})`,
  forASingleOneSearch: (sequenceCount: string) => `${sequenceCount}: for a single one, search for it by name`,
  filterByTemplate: "Filter by template",
  allTheTemplates: (templatesCount: number) => `All the templates (${templatesCount})`,
  onlyTheBestOfEach: "Only the best of each sequence",
  details: "Details",
  detailsOf: (name: string) => `details of ${name}`,
  modelWithTheLowestZDOPE: "Model with the lowest zDOPE among the templates of the sequence",
  best: "best",
  identityOrCoverageBelowTheThreshold: "Identity or coverage below the threshold",
  twilight: "twilight",
  lowPLDDTResiduesRemoved: (plddt_removed: number) => `: ${plddt_removed} low-pLDDT residues removed`,
  templateSearchReusedFromThe: (search_cached_at: string) =>
    `Template search reused from the computation cache (${search_cached_at})`,
  noItemsWithThisFilter: "No items with this filter.",
  itemsPageOf: (total: number, page: number, pages: number) => `${total} items · page ${page} of ${pages}`,
  itemsPerPage: "Items per page",
  previousPage: "Previous page",
  nextPage: "Next page",
  newAttemptOnTheFailed: "New attempt on the failed sequences",
  pipelineResumedOnlyTheUnfinished: "Pipeline resumed: only the unfinished sequences are processed",
  pipelineStartedItContinuesEven: "Pipeline started: it continues even if you close the browser",
  batchPipeline: "Batch pipeline",
  fromAMultiFastaTo:
    "From a multi-FASTA to validated models: for each sequence, template search, download, alignment and " +
    "modeling, choice of the best model, and quality analysis. It runs on the server and survives closing " +
    "the browser.",
  newPipeline: "New pipeline",
  sequences2: "Sequences",
  name: "Name",
  eGKinasesOfFamily: "E.g. kinases of family X",
  sequencesMultiFasta: "Sequences (multi-FASTA)",
  loadedTheTextIsNot: (fastaCount: string) =>
    `loaded (${fastaCount}): the text is not shown, so as not to slow down the page.`,
  clear: "Clear",
  theSequencesImportedFromUniProt:
    "The sequences imported from UniProt get the header sp|ACC|NAME: with AlphaFold DB the accession is " +
    "used, without going through NCBI",
  projectSequencesAction: (projectSeqsCount: number) => `Use the project sequences (${projectSeqsCount})`,
  loadFromAFile: "Load from a file",
  multiFastaGenBankUniProtAlso: "multi-FASTA, GenBank, UniProt… (also .gz)",
  choiceOfTheTemplates: "Choice of the templates",
  automaticSearch: "Automatic search",
  severalComplementaryTemplates: "Several complementary templates",
  fixedTemplate: "Fixed template",
  maximumTemplatesPerSequence: (maxTemplatesMin: number, maxTemplatesMax: number) =>
    `Maximum templates per sequence (${maxTemplatesMin}–${maxTemplatesMax})`,
  howTheComplementaryTemplatesAre: "How the complementary templates are chosen",
  theFirstIsTheTemplate:
    "The first is the template with the best score; the others are added only if they cover at least 10 " +
    "target residues not yet covered or improve the local identity, and if they are not almost identical to " +
    "one already chosen. MODELLER uses them together: structural alignment of the templates (salign) or, if " +
    "this shifts one of them with respect to the target, the alignment of each template on the target (the " +
    "choice is in the log). The coverage in the table is the overall one; the reasons are in the log, in the " +
    "tooltip of the Template column, and in the details of each row.",
  engine: "Engine",
  rcsbFast: "RCSB (fast)",
  ncbiBlastSlow: "NCBI BLAST (slow)",
  localBlast: "Local BLAST+",
  localMMseqs2: "Local MMseqs2",
  alphaFoldDbPredictedModels: "AlphaFold DB (predicted models)",
  maximumEValue: "Maximum E-value",
  modelsPredictedByAlphaFoldDb:
    "Models predicted by AlphaFold DB, not experimental structures. For each sequence the accession in the " +
    "UniProt FASTA header is used (",
  addedByUseTheProject:
    ", added by \"Use the project sequences\" for those imported from UniProt); otherwise NCBI BLAST on " +
    "Swiss-Prot finds the most similar proteins (1–5 min per sequence). The accessions go to EBI, the " +
    "sequences without an accession to NCBI.",
  twilightZoneAndSearchCache: "Twilight zone and search cache",
  skipsBelowPercentIdPercent: (twIdentity: number, twCoverage: number) =>
    `skips below ${twIdentity}% id. / ${twCoverage}% cov.`,
  modelsEvenBelowTheThreshold: "models even below the threshold",
  recomputesTheSearches: "recomputes the searches",
  reusesTheSearchesAlreadyDone: "reuses the searches already done",
  skipTheSequencesInThe: "Skip the sequences in the twilight zone",
  minimumIdentityPercent: "Minimum identity (%)",
  minimumCoveragePercent: "Minimum coverage (%)",
  withTheFilterDisabledSequences:
    "With the filter disabled, sequences below the threshold are modeled anyway and marked (useful for " +
    "orphan proteins).",
  recomputeTheSearchesIgnoringThe: "Recompute the searches ignoring the cache",
  whenYouRunTheSame:
    "When you run the same sequences again with other modeling options, the searches already done are reused.",
  templatesUse: "Use of the templates",
  oneModelWithAllThe: "One model with all the templates",
  oneModelForEachTemplate: "One model for each template (sequences × templates)",
  template: "template",
  templates2: "templates",
  onePerPair: (count: string, templatesCount: string, count2: string) =>
    `${count} × ${templatesCount} = ${count2}, one per pair. `,
  eachSequenceIsModeledOn: "Each sequence is modeled on each template, one at a time. ",
  eachPairHasItsOwn: (note: string) =>
    `${note}Each pair has its own quality analysis; for each sequence the best is the model with the lowest ` +
    `zDOPE. No limit on the number of templates.`,
  theChosenTemplatesAreUsed: (maxCombinedTemplates: number) =>
    `The chosen templates are used together in a single model per sequence (at most ${maxCombinedTemplates}).`,
  oneModelWithAllTheTemplates: (maxCombinedTemplates: number) =>
    `One model with all the templates accepts at most ${maxCombinedTemplates} of them: remove some or choose ` +
    `one model for each template.`,
  modelingAndQuality: "Modeling and quality",
  models2: "Models",
  refinement: "Refinement",
  veryFast: "Very fast",
  fast: "Fast",
  thorough: "Thorough",
  inParallel: "In parallel",
  noMoreThanTheParallel: "No more than the parallel computing jobs of the Settings.",
  qualityAnalysisOfTheModel: "Quality analysis of the model of each pair",
  qualityAnalysisOfTheBest: "Quality analysis of the best model",
  includeProcheckAndProSAIi: "Include PROCHECK and ProSA II (a few more seconds per sequence)",
  computeQmeanOnAllThe: "Compute QMEAN on all the models at the end",
  computeQmeanOnTheBest: "Compute QMEAN on the best model of each sequence at the end",
  oneJobPerModelLocally: (note: string) =>
    `${note} (one job per model; locally one at a time, from a few minutes to over half an hour each)`,
  modelsOnWhichToCompute: "Models on which to compute QMEAN",
  computation: "computation",
  computations: "computations",
  onlyTheBestOfEachSequence: (count: string) => `Only the best of each sequence (${count})`,
  allTheSequenceTemplatePairs: (count: string) =>
    `All the sequence × template pairs (${count}; the best of each sequence first)`,
  startPipeline: "Start pipeline",
  recentPipelines: "Recent pipelines",
  noPipelines: "No pipelines.",
  startAPipelineOrOpen: "Start a pipeline or open a recent one",
  statusLiveLogAndResults:
    "Status, live log, and results per sequence appear here; each row expands with templates, metrics, and " +
    "times.",
  modelPredictedByAlphaFoldDb: (removed: string) => `Model predicted by AlphaFold DB, not an experimental structure${removed}`,
  perPage: (count: number) => `${count}/page`,
};
