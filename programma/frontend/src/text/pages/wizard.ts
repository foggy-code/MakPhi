/** Testi rivolti all'utente di src/pages/Wizard.tsx. */
export const WIZARD = {
  showAll: (n: number) => `Show all (${n})`,
  stepsOfTheProcedure: "Steps of the procedure",
  search: "search",
  alignment: "alignment",
  modeling: "modeling",
  summaryOfTheChoices: "Summary of the choices",
  target: "Target",
  uniProtAccession: "UniProt accession",
  searchEngine: "Search engine",
  templates: "Templates",
  alignment2: "Alignment",
  options: "Options",
  guidedNewModel: "Guided new model",
  fromTheSequenceToThe:
    "From the sequence to the validated model in six steps: sequence, template search, alignment, options, " +
    "start, and results. Before each computation MakPhi checks licenses, templates, times, and space. The " +
    "state stays in the page address and in the browser: you can reload, go back, or resume later.",
  startOver: "Start over",
  resumingTheProcedure: "Resuming the procedure…",
  n5BuildingTheModels: "5. Building the models",
  liveProgressTheComputationContinues: "live progress; the computation continues even if you close the page",
  runTheModelingAgainFrom: "Run the modeling again from the options: sequence, templates, and alignment remain.",
  backToTheOptions: "Back to the options",
  readingTheModelingJob: "Reading the modeling job",
  modelingCompleted: "Modeling completed.",
  goToTheResults: "Go to the results",
  correctTheOptionsOrThe: "Correct the options or the alignment and try again.",
  newProcedureStartFromThe: "New procedure: start from the sequence",
  aa: (accession: string, protein_name: string, entryCount: number) =>
    `${accession}: ${protein_name} (${entryCount} aa)`,
  sequenceAddedToTheProject: "Sequence added to the project",
  n1TargetSequence: "1. Target sequence",
  orFromUniProt: "Or from UniProt",
  uniProtKBAccessionEGP0cg48: "UniProtKB accession (e.g. P0CG48): sequence and accession for domains and AlphaFold DB.",
  import: "Import",
  uniProtAccessionOfTheTarget: "UniProt accession of the target (optional)",
  withTheAccessionInterProDomains:
    "With the accession: InterPro domains (only the accession goes to UniProt and InterPro) and AlphaFold DB " +
    "models.",
  invalidFormatUniProtKBEG: "Invalid format (UniProtKB, e.g. P69905).",
  addToTheProject: "Add to the project",
  nextTemplates: "Next: templates",
  previewDisorderLowComplexityAnd: "Preview: disorder, low complexity, and domains",
  whereTheHomologyModelWill: "where the homology model will be unreliable",
  enterAProteinSequence: "Enter a protein sequence",
  thePreviewShowsDisorderedRegions:
    "The preview shows disordered regions, low-complexity regions, and domains of the target.",
  previewNotAvailable: (error: string) => `Preview not available: ${error}`,
  analyzingTheSequence: "Analyzing the sequence…",
  disorderAndDomains: "Disorder and domains",
  target2: "target",
  residues: (name: string | number, sequenceCount: number, method: string) =>
    `${name} · ${sequenceCount} residues · ${method}`,
  howToReadThePreview: "How to read the preview",
  residuesLongDisorderedRegionsAnd: (sequenceCount: number, method: string) =>
    `${sequenceCount} residues. Long disordered regions and domains without a template facing them will be ` +
    `built without restraints: the checks of step 4 compare them with the chosen templates. ${method}, from ` +
    `the sequence only (indicative).`,
  n2TemplateSearch: "2. Template search",
  suggested: "Suggested.",
  suggested2: "suggested",
  notReady: "not ready",
  searchAgain: "Search again",
  searchTemplates: "Search templates",
  templatesFound: (hitsCount: number) => `${hitsCount} ${hitsCount === 1 ? "template" : "templates"} found`,
  chosenAtMost: (engine_label: string, templatesCount: number, maxTemplates: number) =>
    `${engine_label} · ${templatesCount} chosen (at most ${maxTemplates})`,
  searching: "Searching…",
  startTheSearchToSee: "Start the search to see the templates",
  theResultsAppearHereSorted: "The results appear here, sorted by score, with the suggested ones already chosen.",
  chooseTheEngineOnThe:
    "Choose the engine on the left: the suggested templates are preselected, the choice remains yours.",
  suggestedOnesPreselected: "Suggested ones preselected",
  overallCoveragePercent: (coverage: string) => `· overall coverage ${coverage}%`,
  details: "Details",
  chosen: "Chosen",
  score: "Score",
  identity: "Identity",
  coverage: "Coverage",
  res: "Res. (Å)",
  detailsOf: (template_id: string) => `details of ${template_id}`,
  verbUse: (template_id: string) => `Use ${template_id}`,
  complementary: "complementary",
  alphaFoldDbModelNotAn: "AlphaFold DB model, not an experimental structure",
  predicted: "predicted",
  twilight: "twilight",
  showTheFirst20: "Show the first 20",
  sortedByScore0100:
    "Sorted by score 0–100 (identity with respect to the Rost curve, coverage, resolution…): click a row to " +
    "choose it, the arrow for all the data, the components of the score, and the alignment. One chain per " +
    "PDB entry.",
  chosen2: (templates: string) => `Chosen: ${templates}`,
  nextAlignment: "Next: alignment",
  n3AlignmentOfTheTarget: "3. Alignment of the target on the templates",
  modellerAlign2dSalignWithSeveral: (templates: string) =>
    `${templates} · MODELLER align2d (salign with several templates)`,
  modellerAlignsTheSequenceOn:
    "MODELLER aligns the sequence on the structure of the templates (align2d, with penalties for gaps in " +
    "helices and strands).",
  checkAndCorrectTheAlignment: "Check and correct the alignment",
  theConfidenceModeColorsThe:
    "The Confidence mode colors the local identity and marks the twilight zone and the residues without a " +
    "template: correct the alignment in the PIR editor where needed (loops, active site) and save it as a " +
    "project document to use it here.",
  alignAgain: "Align again",
  alignWithModeller: "Align with MODELLER",
  opensTheAlignmentInThe: "Opens the alignment in the PIR editor: correct it and save it as a document",
  openInThePirEditor: "Open in the PIR editor",
  orAPirDocumentOf: "Or a PIR document of the project",
  modellerAlignment: "— MODELLER alignment —",
  templatesOfTheDocumentUsed: (templates: string) => `Templates of the document: ${templates} (used for modeling).`,
  theDocumentDoesNotSpecify:
    "The document does not specify the templates: those chosen in step 2 are used, in the same order.",
  document: (name: string) => `Document ${name}`,
  modellerAlignment2: "MODELLER alignment",
  sequencesColumns: (entriesCount: number, sequenceCount: number) =>
    `${entriesCount} sequences · ${sequenceCount} columns`,
  nextOptions: "Next: options",
  n4ModelingOptions: "4. Modeling options",
  reasonedDefaultValuesEachChoice: "reasoned default values: each choice has its explanation",
  numberOfModels: "Number of models",
  refinement: "Refinement",
  qualityAnalysis: "Quality analysis",
  onlyOnTheBestModel: "Only on the best model",
  onAllTheModels: "On all the models",
  none: "None",
  includeProcheckAndProSAIi: "Include PROCHECK and ProSA II",
  alignmentNotAvailableYetGo: "Alignment not available yet: go back to step 3.",
  checksAndStart: "Checks and start",
  summaryOfTheRequest: "Summary of the request",
  document2: (name: string) => `document ${name}`,
  modellerAlign2dStep3: "MODELLER align2d (step 3)",
  ligands: "Ligands",
  group: "group",
  groups: "groups",
  toTransfer: (ligandRefsCount: number, note: string) => `${ligandRefsCount} ${note} to transfer`,
  notTransferred: "not transferred",
  analyzing: "analyzing…",
  template: (templateLabel: string) => `Template ${templateLabel}`,
  startModeling: "Start modeling",
  readingTheLigandsOfThe: "Reading the ligands of the templates…",
  noValidModelInThe: "No valid model in the result",
  checkTheLogOfStep: "Check the log of step 5: modeling produced no usable models.",
  bestModelLowestDope: "Best model (lowest DOPE)",
  grade100: (gradeScore: string) => `grade ${gradeScore}/100`,
  qualityAnalysisNotComputed: "quality analysis not computed",
  makPhiGradeOfTheModel:
    "MakPhi grade of the model with the lowest DOPE: 100 minus the penalties for Ramachandran outliers, " +
    "steric clashes, and normalized DOPE; A ≥ 85, B ≥ 70, C ≥ 55, otherwise D. The details are in the " +
    "Quality page.",
  consensusAmongTheMethods: "Consensus among the methods",
  band: (consensusBand: string) => `band: ${consensusBand}`,
  withoutQualityAnalysis: "without quality analysis",
  weightedMeanOfTheAvailable:
    "Weighted mean of the available validation methods, each mapped to a 0–100 scale: bands good ≥ 70, " +
    "intermediate 40–70, poor < 40.",
  modellerStatisticalEnergyLowerIs:
    "MODELLER statistical energy (lower is better) to choose among the models of the same alignment; zDOPE " +
    "normalizes it (below −1 similar to native structures), GA341 ranges from 0 to 1 (close to 1 = reliable " +
    "fold).",
  modelsBuilt: "Models built",
  theBestHasTheLowest: "the best has the lowest DOPE",
  n6Results: "6. Results",
  bestModel: (file: string) => `${file} · best model`,
  quality: "Quality",
  structuralComparisonWith: (label: string) => `Structural comparison with ${label}`,
  compareWithTheTemplate: "Compare with the template",
  allTheModels: "All the models",
  allTheModelsBuilt: "All the models built",
  byDope: (modelsCount: number) => `${modelsCount} · by DOPE`,
  model: "Model",
  grade: "Grade",
  best: "best",
};
