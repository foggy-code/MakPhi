/** Testi rivolti all'utente di src/pages/Settings.tsx. */
export const SETTINGS = {
  general: "General",
  licenses: "Licenses",
  databases: "Databases",
  tools: "Tools",
  spaceAndTemporaryFiles: "Space and temporary files",
  fromToThePdbFormat: (min: number, max: number, defaultText: number) =>
    `From ${min} to ${max} (the PDB format numbers residues with 4 digits); default ${defaultText}. `,
  appliesToModelingSearchAlignment:
    "Applies to modeling, search, alignment, pipeline, and disorder. Time and memory grow more than " +
    "proportionally with the length.",
  loadingTheSettings: "Loading the settings",
  settingsSaved: "Settings saved",
  settings: "Settings",
  licensesDatabasesToolsAndBehavior:
    "Licenses, databases, tools, and behavior of the computations. Everything is saved in the data folder " +
    "and travels with it.",
  unsavedChanges: "Unsaved changes",
  save: "Save",
  ready: (version: string | null) => `ready · ${version}`,
  notUsable: "not usable",
  readyPython: "ready (Python",
  enterTheLicenseKeyIn: "Enter the license key in the Licenses tab.",
  attempts: "Attempts:",
  modellerIsNotUsable: (note: string) => `MODELLER is not usable. ${note}`,
  manageTheLicenses: "Manage the licenses",
  pythonInterpreterWithModellerNative: "Python interpreter with MODELLER (native execution)",
  inServerModeTheAdministrator:
    "In server mode the administrator sets it on the server (environment variable MAKPHI_MODELLER_PYTHON); " +
    "empty = automatic detection.",
  leaveEmptyToUseThe: "Leave empty to use the server's.",
  check: "Check",
  execution: "Execution",
  parallelComputingJobs: "Parallel computing jobs",
  cores1: "cores − 1",
  n0Automatic: (workers: string | number) => `0 = automatic (${workers}).`,
  timeoutPerProcessMinutes: "Timeout per process (minutes)",
  modellerAndExternalTools: "MODELLER and external tools",
  maximumSequenceLengthResidues: "Maximum sequence length (residues)",
  defaultSearchEngine: "Default search engine",
  rcsbFastOnline: "RCSB (fast, online)",
  localBlastPdbaa: "Local BLAST+ (pdbaa)",
  localMMseqs2Pdbaa: "Local MMseqs2 (pdbaa)",
  procheckPostScriptPlots: "PROCHECK PostScript plots",
  theProcheckMetricsAllRemain: "The PROCHECK metrics all remain: they come from the summary.",
  allAbout37Mb: "All (about 3.7 MB per model)",
  ramachandranOnlyAbout01: "Ramachandran only (about 0.1 MB)",
  none: "None",
  howTheComputationsAreShared: "How the computations are shared",
  theNumberOfParallelJobs:
    "The number of parallel jobs also limits the computing programs running at the same time across all the " +
    "jobs (MODELLER, PROCHECK, BLAST…) and applies immediately, without restarting. The timeout stops an " +
    "external process that takes longer: the computation fails and the log reports the steps up to that " +
    "point. The PROCHECK PostScript plots take up almost all the space of the results of an extended " +
    "analysis: for a pipeline with thousands of models it is better to keep only the Ramachandran plot or no " +
    "plots (applies to the next analyses).",
  qmeanAndRemoteServices: "QMEAN and remote services",
  local: "local",
  whereToComputeQmean: "Where to compute QMEAN",
  locallyItNeedsTheDisk: "Locally it needs the disk with UniClust30/UniRef30 (any version; choose it in Databases).",
  locallyUniClust30UniRef30OnThe: "Locally (UniClust30/UniRef30 on the external disk)",
  onSwissModel: "On SWISS-MODEL",
  fallbackToSwissModelIf:
    "Fallback to SWISS-MODEL: if local QMEAN is not available (disk disconnected) or fails, send the model " +
    "to SWISS-MODEL",
  theFallbackWorksOnlyWith: "The fallback works only with the consent to send to SWISS-MODEL and your email (below).",
  maximumTimeForALocal: "Maximum time for a local QMEAN computation (minutes)",
  hHblitsOnUniClust30FromAn: "HHblits on UniClust30 from an external disk can take over half an hour per model.",
  contactEmail: "Contact email",
  sentToNcbiGoodUsage:
    "Sent to NCBI (good usage practice) and mandatory for SWISS-MODEL. It is not used for anything else.",
  nameUniversityEdu: "name@university.edu",
  allowSendingTheModelsTo: "Allow sending the models to SWISS-MODEL to compute QMEAN",
  theCoordinatesLeaveTheComputer:
    "The coordinates leave the computer only with this option on, for a computation on SWISS-MODEL or for " +
    "the fallback, if you enabled it. Local QMEAN and local searches (BLAST+, MMseqs2) do not use the " +
    "network; RCSB and NCBI receive only the sequence.",
  structurePredictionESMFold: "Structure prediction (ESMFold)",
  allowed: "allowed",
  disabled: "disabled",
  allowSendingTheSequencesTo: "Allow sending the sequences to ESMFold for the comparison with a prediction",
  withTheConsentCompareWith: (esmfoldMaxLength: number) =>
    `With the consent, "Compare with a prediction" (Quality and Modeling pages) sends the service only the ` +
    `sequence of the chain (at most ${esmfoldMaxLength} residues), never the coordinates; the prediction ` +
    `stays in the cache on this computer for 30 days. With AlphaFold DB only the UniProt accession goes to ` +
    `EBI.`,
  addressOfTheESMFoldService: "Address of the ESMFold service",
  inServerModeTheAdministratorSets:
    "In server mode the administrator sets it on the server (MAKPHI_ESMFOLD_URL in server.env); empty = " +
    "public API of the ESM Atlas.",
  emptyPublicApiOfThe: (esmfoldPublicUrl: string) =>
    `Empty = public API of the ESM Atlas (${esmfoldPublicUrl}). Another service must accept the sequence in ` +
    `a POST and reply with a PDB, like the public one.`,
};
