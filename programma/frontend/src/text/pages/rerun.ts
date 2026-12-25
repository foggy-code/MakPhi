/** Testi rivolti all'utente di src/pages/Rerun.tsx. */
export const RERUN = {
  computation: "Computation",
  originalJob: "Original job",
  finished: "Finished",
  sOfComputation: (duration_seconds: string) => ` · ${duration_seconds} s of computation`,
  package: "Package",
  created: (created_at: string, contentText: string, bytes: string) =>
    `created ${created_at} · ${contentText} · ${bytes}`,
  randomSeeds: "Random seeds",
  theOriginalResultCameFrom: (cached_at: string) =>
    `the original result came from the computation cache (${cached_at}): the rerun recomputes it`,
  fingerprint: "Fingerprint",
  sha256OfTheManifest: "SHA-256 of the manifest: verified together with the checksums of every file",
  versions: "Versions",
  component: "Component",
  inThePackage: "In the package",
  here: "Here",
  differentVersionAWarningNot: "Different version: a warning, not an error",
  jobParameters: "Job parameters",
  entries: (keysCount: number) => `${keysCount} entries`,
  inputsFromRemoteServices: "Inputs from remote services",
  unknownDate: "unknown date",
  packageFiles: "Package files",
  comparisonWithThePackage: "Comparison with the package",
  readableReportSavedInThe: "Readable report saved in the job",
  report: "Report",
  archive: "Archive",
  jobPackage: "Job package",
  jobNotPresentInThis: "Job not present in this installation",
  notInThisInstallation: " (not in this installation)",
  finishedWithMakPhiRerunWith: (
    note: string,
    title: string,
    finished_at: string,
    makphi: string,
    makphi2: string,
    duration_seconds: string,
  ) =>
    `${note} "${title}", finished ${finished_at} with MakPhi ${makphi}; rerun with MakPhi ${makphi2} in ` +
    `${duration_seconds} s, files in`,
  structuresCoordinatesWithoutSuperposition: "Structures (coordinates without superposition)",
  file: "File",
  commonAtoms: "Common atoms",
  backbone: "Backbone (Å)",
  maximumDeviation: "Maximum deviation (Å)",
  withinTheTolerance: "within the tolerance",
  beyond: "beyond",
  metric: "Metric",
  original: "Original",
  rerun: "Rerun",
  difference: "Difference",
  same: "same",
  different: "different",
  files: "Files",
  identicalEquivalentDifferentMissingExtra: (
    identical: number,
    equivalent: number,
    different: number,
    missing: number,
    extra: number,
  ) =>
    `${identical} identical · ${equivalent} equivalent · ${different} different · ${missing} missing · ` +
    `${extra} extra`,
  noFilesToCompare: "No files to compare.",
  loadingTheRerun: "Loading the rerun…",
  jobIsNotARerun: (id: string) => `Job ${id} is not a rerun from a package.`,
  rerunStartedAtTheEnd: "Rerun started: at the end, the comparison with the results of the package",
  rerunFromPackage: "Rerun from package",
  uploadAReproducibilityPackageJobs:
    "Upload a reproducibility package (Jobs → \"Reproducibility package\"): MakPhi verifies manifest and " +
    "checksums, recreates the computation with the same parameters and inputs (cache ignored, no downloads), " +
    "and compares the results with those of the package.",
  verifying: (fileName: string) => `Verifying ${fileName}…`,
  verifiedChooseAnotherOneOr: "verified: choose another one or drag it here",
  chooseTheZipPackageOr: "Choose the ZIP package or drag it here",
  packageRejected: (error: string) => `Package rejected: ${error}`,
  rerunAndCompare: "Rerun and compare",
  theModellerScriptsOfThe:
    "The MODELLER scripts of the package are only documentation: the rerun generates them again from the " +
    "parameters, validated like those of a new computation. From the command line:",
  pythonProgrammaMakphiPyRerun: "python programma/makphi.py rerun <package.zip> --data <folder>",
  fromTheMakPhiFolder: "(from the MakPhi folder).",
  recentReruns: "Recent reruns",
  noReruns: "No reruns.",
  uploadAPackageToRerun: "Upload a package to rerun it, or open a recent rerun",
  atTheEndOfThe:
    "At the end of the rerun the comparison with the results of the package appears here: structures, " +
    "metrics, and files.",
  secondary: "(secondary)",
};
