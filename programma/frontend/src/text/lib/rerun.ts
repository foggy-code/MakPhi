/** Testi rivolti all'utente di src/lib/rerun.ts. */
export const RERUN = {
  identical: "Identical",
  equivalent: "Equivalent",
  compatible: "Compatible",
  different: "Different",
  allTheFilesAreThe:
    "All the files are the same (apart from the MODELLER date in the EXPDTA line, the duration of the steps, " +
    "and the threads).",
  noDifferencesBeyondTheTolerances:
    "No differences beyond the tolerances: values equal within the tolerance, different formatting or " +
    "accessory files.",
  differencesBeyondRoundingButWithin:
    "Differences beyond rounding but within the scientific tolerances of the computation (for example the " +
    "refinement with OpenMM on several threads): expected numerical noise, not a different result.",
  thereAreDifferencesBeyondThe:
    "There are differences beyond the tolerances or missing files: see the highlighted rows.",
  within: "within",
  beyond: "beyond",
  limit: (what: string, delta: string, limit: string, note: string, note2: string) =>
    `${what}: Δ ${delta} (limit ${limit}) ${note}${note2}`,
  identical2: "identical",
  equivalent2: "equivalent",
  different2: "different",
  missing: "missing",
  extra: "extra",
  parameters: "parameters",
  sequences: "sequences",
  libraryTemplates: "library templates",
  templateMetadata: "template metadata",
  preparedTemplates: "prepared templates",
  pirAlignment: "PIR alignment",
  structures: "structures",
  conservationAlignment: "conservation alignment",
  results: "results",
  modellerScript: "MODELLER script",
  inputFiles: (inputs: number) => `${inputs} input files`,
  result: "result",
  modellerScripts: (scripts: number) => `${scripts} MODELLER scripts`,
  noFiles: "no files",
  dockerImage: "Docker image",
  unknownVersion: "unknown version",
  notInstalled: "not installed",
  yes: "yes",
  notProducedByTheRerun: "not produced by the rerun",
  producedOnlyByTheRerun: "produced only by the rerun",
  rmsdMaximumDeviation: (rmsd: string, max_deviation: string, note: string) =>
    `RMSD ${rmsd} Å, maximum deviation ${max_deviation} Å${note}`,
  atomsOnlyInTheOriginal: (only_original: number, only_rerun: number) =>
    `${only_original} atoms only in the original, ${only_rerun} only in the rerun`,
  number: "number",
  numbers: "numbers",
  beyondTheToleranceMaximum: (beyond_tolerance: number, note: string, max_delta: string, note2: string) =>
    `${beyond_tolerance} ${note} beyond the tolerance (maximum Δ ${max_delta}${note2})`,
  numbersWithinTheToleranceMaximum: (max_delta: string) => `numbers within the tolerance (maximum Δ ${max_delta})`,
  differentText: "different text",
  differentTexts: "different texts",
  difference: "difference",
  differences: "differences",
  structural: (structure: number, note: string) => `${structure} structural ${note}`,
  tolerancesCoordinatesPerAtomWithout: (coordinates_angstrom: number) =>
    `Tolerances: coordinates ${coordinates_angstrom} Å per atom, without superposition (three decimals of ` +
    `the PDB format); `,
  numbersMaxValueNotCompared: (num: string, num2: string, ignored: string) =>
    `numbers |Δ| ≤ max(${num}; ${num2}·|value|). Not compared: ${ignored}, `,
  modellerDateInTheExpdta: "MODELLER date in the EXPDTA line.",
  makphiReproducibleZip: (kind: string, jobId: string) => `makphi_reproducible_${kind}_${jobId}.zip`,
  example: (where: string, original: string, rerun: string) => `e.g. ${where}: ${original} → ${rerun}`,
};
