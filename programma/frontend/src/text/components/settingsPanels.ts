/** Testi rivolti all'utente di src/components/SettingsPanels.tsx. */
export const SETTINGS_PANELS = {
  loadingTheLicenses: "Loading the licenses",
  modellerKeyVerifiedAndSaved: "MODELLER key verified and saved",
  freeAcademicLicense: "free academic license",
  keySavedInTheData: "Key saved in the data folder (",
  keyProvidedByTheServer: "Key provided by the server configuration (MODELLER_KEY).",
  keyAlreadyPresentInThe: "Key already present in the MODELLER installation.",
  noLicenseKeyModelingCannot: "No license key: modeling cannot start.",
  replaceTheKey: "Replace the key",
  modellerLicenseKey: "MODELLER license key",
  itIsFreeForAcademic: "It is free for academic use from",
  makPhiTestsItWithModeller: ". MakPhi tests it with MODELLER and saves it only if it is accepted.",
  verifyAndSave: "Verify and save",
  keyReadFromTheFile: "Key read from the file: press Verify and save",
  thereIsNoRecognizableModeller: "There is no recognizable MODELLER key in the file.",
  readTheKeyFromA: "Read the key from a file",
  textFileSavedRegistrationEmail:
    "text file, saved registration email, or config.py from another MODELLER installation",
  removeTheSavedKey: "Remove the saved key",
  procheckIsInstalledNoKey: "PROCHECK is installed: no key required (academic license).",
  procheckIsNotIncludedIn:
    "PROCHECK is not included in this image: put the package in programma/docker/vendor/procheck and rebuild " +
    "the image.",
  licenseBoundToTheMac: "license bound to the MAC address of the computer",
  proSAIsNotIncludedIn: "ProSA is not included in this image (package in programma/docker/vendor/prosa).",
  program: "Program",
  expiration: "Expiration",
  macOfTheLicense: "MAC of the license",
  macOfTheContainer: "MAC of the container",
  matches: "matches",
  different: "different",
  quitMakPhiAndReopenIt:
    "Quit MakPhi and reopen it with the launcher: it reads the MAC address from the license and assigns it " +
    "to the container.",
  removeTheLicense: "Remove the license",
  uploadThe: "Upload the",
  licenseDBFile: "LicenseDB file",
  receivedByEmailFromProSA: "received by email from ProSA (one line with program, expiration, MAC address, and code).",
  replaceTheLicenseDBFile: "Replace the LicenseDB file",
  dragTheLicenseDBFileHere: "Drag the LicenseDB file here or click",
  proSALicenseSaved: "ProSA license saved",
  theLicensesStayInThe:
    "The licenses stay in the data folder (licenses subfolder) and travel with it: they never enter the " +
    "Docker image.",
  loadingTheDatabases: "Loading the databases",
  pdbSequencesForTheLocal: "PDB sequences for the local search",
  present: "present",
  missing: "missing",
  updatedOn: (updated: string | number) => `, updated on ${updated}`,
  databasePresent: (size: string, note: string) => `Database present: ${size}${note}.`,
  databaseMissingTheLocalSearch:
    "Database missing: the local search (BLAST+ and MMseqs2) is not available. RCSB and NCBI work anyway.",
  updateFromNcbi: "Update from NCBI",
  downloadFromNcbi: "Download from NCBI",
  about05GbIn:
    "About 0.5 GB in the data folder. The download takes place in the temporary area and replaces the " +
    "database only at the end.",
  fastLocalSearch: "fast local search",
  readyWithIndex: "ready, with index",
  ready: "ready",
  toBePrepared: "to be prepared",
  fastIndexPresentOnThis: (index_size: string) => `Fast index present on this computer (${index_size}).`,
  theFastIndexIsMissing: "The fast index is missing on this computer: searches work but are slower.",
  databaseReady: (size: string, note: string) => `Database ready (${size}). ${note}`,
  mMseqs2DatabaseNotPreparedYet: "MMseqs2 database not prepared yet: it is created from pdbaa in a few minutes.",
  recreateFromPdbaa: "Recreate from pdbaa",
  prepareMMseqs2: "Prepare MMseqs2",
  createFastIndex: "Create fast index",
  theDatabase140MbIs:
    "The database (≈ 140 MB) is in the data folder; the index (≈ 1.5 GB) stays on each computer, in the " +
    "local Docker volume, so as not to weigh down the USB drive.",
  copyingTheIndexesPercent: (progress: number) => `Copying the indexes: ${progress}%`,
  indexesOnThisComputer: (used: string) => `Indexes on this computer (${used})`,
  localCopyToBeUpdated: "Local copy to be updated: the database on the disk has changed",
  sharedDiskHHblitsIsSlow: (size: string) => `Shared disk: HHblits is slow, copy the indexes (${size})`,
  toBeConverted: "to be converted",
  conversionRunning: "conversion running",
  incomplete: "incomplete",
  uniClust30VersionSet: "UniClust30 version set",
  theMostRecentReadyVersion: "The most recent ready version will be used",
  uniClust30UniRef30ForLocalQmean: "UniClust30 / UniRef30 for local QMEAN",
  anyVersionFromTheExternal: "any version, from the external disk",
  localQmeanReady: "local QMEAN ready",
  notAvailable: "not available",
  localQmeanUses: "Local QMEAN uses",
  theDatabaseHasNoHmm: "The database has no HMM profiles: HHblits computes them from the alignments. ",
  qmtlQMEANDisCoIsUsed: (version: string | null) => `QMTL ${version}: QMEANDisCo is used.`,
  qmtlMissingTheQmeanMethod: "QMTL missing: the QMEAN method is used.",
  localQmeanNotAvailable: "Local QMEAN not available.",
  windowsInTheFile: "Windows: in the file",
  write: "write",
  theValueGivenIfThe: "(the value given, if the computer's RAM allows it: Docker normally gets half of it), then",
  andRestartDockerDesktopMacOS:
    "and restart Docker Desktop. macOS: Docker Desktop → Settings → Resources → Memory. Alternatively use " +
    "the fallback to SWISS-MODEL.",
  version: "Version",
  format: "Format",
  size: "Size",
  status: "Status",
  inUse: "in use",
  withoutHmm: " · without HMM",
  cs219Recreated: " · cs219 recreated",
  recreatesTheCs219FileFor: "Recreates the cs219 file for HH-suite 3 from the alignments (only once)",
  convert: "Convert",
  copiesTheIndexesAndCs219: (size: string) =>
    `Copies the indexes and cs219 (${size}) to the Docker volume of this computer: HHblits avoids slow reads ` +
    `from the shared disk`,
  copyTheIndexes: (size: string) => `Copy the indexes (${size})`,
  deletesTheLocalCopyAnd: "Deletes the local copy and frees up space (the database on the disk does not change)",
  deleteTheLocalCopyOf: (name: string) => `Delete the local copy of ${name}`,
  versionToUse: "Version to use",
  automaticTheMostRecentReady:
    "Automatic = the most recent ready one. The choice also applies on other computers, if they find the " +
    "same version.",
  automaticTheMostRecentReadyOne: "Automatic (the most recent ready one)",
  sharedDiskAndCopyOf: "Shared disk and copy of the indexes",
  theDiskReachesTheContainer:
    "The disk reaches the container through the file sharing of Docker Desktop: it is fast with large blocks " +
    "but very slow for the small reads with which HHblits scans the indexes.",
  copyTheIndexes2: "Copy the indexes",
  bringsOnlyTheIndexesAnd:
    "brings only the indexes and cs219 to this computer (a few GB, on the Docker disk: on Windows usually in " +
    "C:): the large files stay on the disk and only the entries found are read from it. It is done once per " +
    "computer; if the database changes, MakPhi notices and goes back to reading from the disk until you " +
    "update the copy.",
  conversionOfTheOldFormats: "Conversion of the old formats",
  theVersionsInHhSuite:
    "The versions in HH-suite 2 format (uniclust30 2016–2017) must be converted once: MakPhi recreates the " +
    "cs219 file from the alignments and keeps it on this computer, without changing the disk. On the " +
    "complete databases it takes a few hours.",
  foundTheArchive: "Found the archive",
  butItIsNotExtracted: (size: string) => `(${size}) but it is not extracted: extract it on the disk (e.g.`,
  andRestartMakPhi: ") and restart MakPhi.",
  localCopyOf: "Local copy of",
  theDatabaseIsNotConnected: (size: string) => `(${size}): the database is not connected.`,
  delete: "Delete",
  howToConnectTheDatabase: "How to connect the database",
  connectTheDiskWithUniClust30:
    "Connect the disk with UniClust30 or UniRef30, in any version (UniRef30 2020–2023, uniclust30 " +
    "2016–2018), even several versions in different folders.",
  startOrRestartMakPhiWith:
    "Start (or restart) MakPhi with the launcher: it finds the versions on the connected disks by itself, " +
    "even if the drive letter or the mount point changes. If it does not find them, specify the folder with " +
    "the U key.",
  optionalAFolderWithThe: "Optional: a folder with the QMTL enables QMEANDisCo.",
  calibrationOfQmeanAndUse: "Calibration of QMEAN and use on a server",
  qmeanIsCalibratedByIts:
    "QMEAN is calibrated by its authors on UniClust30 2018_08: with other versions the agreement terms of " +
    "secondary structure and accessibility can vary slightly. On a server the path is given in server.env " +
    "(UNICLUST_PATH, QMTL_PATH). The disk stays read-only.",
  installationCheck: "Installation check",
  everyToolTestedOnUbiquitin: "every tool tested on ubiquitin (1UBQ)",
  start: "Start",
  workingNotAvailableWithErrors: (ok: number, missing: number, error: number) =>
    `${ok} working · ${missing} not available · ${error} with errors`,
  testsModellerDsspBlastMMseqs2:
    "Tests MODELLER, DSSP, BLAST+, MMseqs2, Clustal Omega, MAFFT, MUSCLE, TM-align, US-align, PROCHECK, " +
    "ProSA, and the QMEAN service. It takes less than a minute.",
  detectedTools: "Detected tools",
  ofInstalled: (toolsCount: number, toolsCount2: number) => `${toolsCount} of ${toolsCount2} installed`,
  detect: "Detect",
  notInstalledTheBuiltIn: "not installed: the built-in engine is used, if there is one",
  jobResults: "Job results",
  dataFolder: "data folder",
  templateLibrary: "Template library",
  localDatabases: "Local databases",
  uploadedFiles: "Uploaded files",
  dataFolderAutomaticCleanup: "data folder, automatic cleanup",
  remoteServiceCache: "Remote service cache",
  computationCache: "Computation cache",
  searchesAndAlignmentsAutomaticCleanup: "searches and alignments, automatic cleanup",
  projectDatabase: "Project database",
  databaseBackups: "Database backups",
  dataFolderCreatedAtEach: "data folder, created at each migration, not deleted automatically",
  temporaryWorkArea: "Temporary work area",
  dockerVolumeEmptiedAtEach: "Docker volume, emptied at each start",
  localIndexes: "Local indexes",
  dockerVolumeOfThisComputer: "Docker volume of this computer",
  deletedJob: "deleted job",
  deletedJobs: "deleted jobs",
  removedTheLeftoversOf: (jobs: number, note: string) => `, removed the leftovers of ${jobs} ${note}`,
  cleanupCompletedFreed: (freed_bytes: string, rest: string) => `Cleanup completed: ${freed_bytes} freed${rest}`,
  diskUsage: "Disk usage",
  inAll: (total: string) => `${total} in all`,
  deletesExpiredUploadedFilesExpired:
    "Deletes expired uploaded files, expired caches, the temporary area, and leftovers of jobs already " +
    "deleted: never the job results",
  cleanTemporaryFiles: "Clean temporary files",
  compositionOfTheSpace: "Composition of the space",
  dataFolderAndDockerVolumes: "data folder and Docker volumes",
  readingTheDiskUsage: "Reading the disk usage",
  jobsAndProjects: "Jobs and projects",
  jobResultsAreDeletedOnly:
    "Job results are deleted only by hand: from here or from the Jobs page. Projects are deleted from " +
    "\"Projects\" at the top.",
  deleteJobs: "Delete jobs…",
  temporaryFilesAndResults: "Temporary files and results",
  computationsRunInTheTemporary:
    "Computations run in the temporary work area (fast, on the computer); when a job ends only the results " +
    "stay in the data folder. Failed jobs keep all their files so that you can understand what went wrong.",
  alsoKeepTheIntermediateModeller:
    "Also keep the intermediate MODELLER files (.rsr restraints, trajectories, violation profiles)",
  reuseTheResultsAlreadyComputed:
    "Reuse the results already computed of template searches and of multiple and structural alignments " +
    "(computation cache)",
  anIdenticalComputationSameSequence:
    "An identical computation (same sequence, parameters, database, and program) is not repeated: online " +
    "searches (RCSB, NCBI) are valid for 7 days, the others until the databases and programs change. Entries " +
    "are deleted after 30 days, or earlier if the cache exceeds the maximum size (the least recently used); " +
    "in Search, Alignments, and Pipeline you can always recompute.",
  maximumSizeOfTheComputation: "Maximum size of the computation cache (MB)",
  fromToMb100Gb: (min: number, max: number, defaultText: number) =>
    `From ${min} to ${max} MB (100 GB); default ${defaultText}. Above the limit the least recently used ` +
    `entries are deleted.`,
  retentionOfTheFilesUploaded: "Retention of the files uploaded for analysis (days)",
  n0KeepForeverJobResults: "0 = keep forever. Job results are deleted only by hand.",
  installation: "Installation",
  image: (image: string | number) => ` · image ${image}`,
  makPhi: (version: string, note: string) => `MakPhi ${version}${note}`,
  execution: "Execution",
  dockerContainer: "Docker container",
  native: "native",
  python: (note: string, python: string) => `${note} · Python ${python} ·`,
  access: "Access",
  protectedByAKeyServer: "protected by a key (server)",
  localWithoutSignIn: "local, without sign-in",
  dataFolder2: "Data folder",
  modellerReady: (version: string | null | undefined) => `MODELLER ${version ?? ""} ready.`,
  theCurrentKeyIsNot: (message: string) => `The current key is not valid: ${message}`,
};
