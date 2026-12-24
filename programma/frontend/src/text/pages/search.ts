/** Testi rivolti all'utente di src/pages/Search.tsx. */
export const SEARCH = {
  modelWith: (id: string) => `Model with ${id}`,
  wasAlreadyInTheLibrary: (pdb_id: string) => `${pdb_id} was already in the library`,
  downloadedToTheLibrary: (pdb_id: string) => `${pdb_id} downloaded to the library`,
  templateSearch: "Template search",
  searchForExperimentalStructuresHomologous:
    "Search for experimental structures homologous to the target sequence. RCSB is immediate; NCBI BLAST is " +
    "more sensitive for distant homologies but takes a few minutes; local BLAST+ and MMseqs2 work without " +
    "the internet on the pdbaa database. AlphaFold DB offers predicted models for proteins without " +
    "homologous experimental structures.",
  sequenceEngineAndThresholds: "sequence, engine, and thresholds",
  engine: "Engine",
  searchEngine: "Search engine",
  rcsbFast: "RCSB (fast)",
  localBlast: "Local BLAST+",
  localMMseqs2: "Local MMseqs2",
  uniProtAccessionOptional: "UniProt accession (optional)",
  invalidAccessionUniProtKBFormatE: "Invalid accession: UniProtKB format, e.g. P69905 (isoforms are not supported).",
  withTheAccessionItsAlphaFold:
    "With the accession its AlphaFold models are used directly. Without it, NCBI BLAST on Swiss-Prot finds " +
    "the most similar proteins (1–5 min) and their models are used. The accession goes to EBI; without an " +
    "accession the sequence goes to NCBI.",
  eGP69905: "e.g. P69905",
  maximumEValue: "Maximum E-value",
  maximumResults: "Maximum results",
  startSearch: "Start search",
  recentSearches: "Recent searches",
  last: (recentCount: number) => `last ${recentCount}`,
  noSearchesInThisProject: "No searches in this project",
  theSearchesYouStartAppear: "The searches you start appear here and reopen with a click.",
  startASearchToSee: "Start a search to see the homologous templates",
  chooseTheSequenceAndThe:
    "Choose the sequence and the engine on the left: the results arrive here, sorted by score, with the " +
    "details of each template.",
  templatesFound: (hitsCount: number) => `${hitsCount} ${hitsCount === 1 ? "template" : "templates"} found`,
  filterCodeTitleOrganism: "Filter (code, title, organism)",
  filterTheTemplates: "Filter the templates",
  openTheFirst: (expandAll: number) => `Open the first ${expandAll}`,
  forTheAccession: (uniprot: string | number) => `for the accession ${uniprot}`,
  ofTheMostSimilarSwiss: "of the most similar Swiss-Prot proteins (NCBI BLAST)",
  modelsPredictedByAlphaFoldDb: (note: string) =>
    `Models predicted by AlphaFold DB ${note}, not experimental structures. Identity and coverage come from ` +
    `the local realignment (Smith-Waterman, BLOSUM62) on the sequence of the model; the E-value is that of ` +
    `BLAST or, with the accession, of the pairwise comparison alone. In modeling, the residues with pLDDT < ` +
    `70 (low confidence, often disordered regions) are removed from the template (option).`,
  suggestedTemplates: "Suggested templates",
  overallCoveragePercentOfResidues: (
    coverage: string,
    covered_residues: number,
    query_length: number,
    max_templates: number,
  ) =>
    `overall coverage ${coverage}% (${covered_residues} of ${query_length} residues) · at most ` +
    `${max_templates}`,
  opensModelingWithTheSequence: "Opens Modeling with the sequence and the suggested templates",
  suggestedForModelingAction: "Use the suggested ones for modeling",
  score: (rank_score: string, reason: string) => `score ${rank_score}: ${reason}`,
  excludedCandidates: "Excluded candidates",
  notExamined: (not_examined: number) => ` + ${not_examined} not examined`,
  candidatesNotExaminedMaximumNumber: (not_examined: number) =>
    `${not_examined} candidates not examined: maximum number of templates reached.`,
  disorderAndDomainsOfThe: (best: string) => `Disorder and domains of the target with the suggested template ${best}`,
  checking: "checking…",
  domainsNotChecked: "domains not checked",
  noTemplateMatchesTheFilter: "No template matches the filter",
  clearOrChangeTheFilter: "Clear or change the filter text.",
  noAlphaFoldModelFound: "No AlphaFold model found",
  noSimilarSwissProtProtein:
    "No similar Swiss-Prot protein has a model in AlphaFold DB: give the UniProt accession of the sequence " +
    "or try another engine.",
  noTemplateBelowTheE: "No template below the E-value threshold",
  tryIncreasingTheEValue: "Try increasing the E-value or using NCBI BLAST.",
  details: "Details",
  description: "Description",
  score2: "Score",
  identity: "Identity",
  coverage: "Coverage",
  res: "Res. (Å)",
  actions: "Actions",
  detailsOf: (template_id: string) => `details of ${template_id}`,
  complementary: "complementary",
  bestScore: "Best score",
  suggested: "suggested",
  inTheLibrary: "in the library",
  alphaFoldDbModelItIs: "AlphaFold DB model: it is not an experimental structure",
  predictedModel: "predicted model",
  meanConfidenceOfThePrediction: "Mean confidence of the prediction (0–100)",
  twilight: "twilight",
  downloadTheStructureToThe: "Download the structure to the library",
  downloadToTheLibrary: (pdb_id: string) => `Download ${pdb_id} to the library`,
  modelWithThisTemplate: "Model with this template",
  disorderAndDomainsWithThis: "Disorder and domains with this template",
  clickARowForAll: "Click a row for all the data of the template, the components of the score, and the alignment.",
  howToReadTheScore: "How to read the score",
  score0100WeightedMean:
    "Score 0–100: weighted mean of identity (with respect to the Rost 1999 twilight zone curve for the " +
    "aligned length), coverage, E-value, resolution or pLDDT, R-free, method, gaps, and date; ligands and " +
    "oligomeric state are informative. Bands: good ≥ 70, intermediate 40–70, poor < 40.",
  theSuggestedOnesAreThe:
    "The suggested ones are the best plus the complementary templates that cover at least 10 new residues or " +
    "improve the local identity, without redundancy.",
  theEValueOfThe: "The E-value of the RCSB search is estimated with the Karlin-Altschul statistics.",
  queryCoverage: "Query coverage",
  withDisorderAndDomainsOf: ", with disorder and domains of the target",
  firstTemplatesInTheOrder: (mapHits: number, note: string) =>
    `first ${mapHits} templates in the order of the table${note}`,
  templatesAlignedOn: (name: string) => `Templates aligned on ${name}`,
  residuesColorByScoreBand: (name: string, engine_label: string, query_length: number) =>
    `${name} · ${engine_label} · ${query_length} residues · color by score band`,
  templates: "templates",
};
