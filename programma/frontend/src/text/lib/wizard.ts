/** Testi rivolti all'utente di src/lib/wizard.ts. */
export const WIZARD = {
  sequence: "Sequence",
  theTargetPastedFromThe: "The target: pasted, from the project, or from UniProt",
  searchForHomologousStructuresAnd: "Search for homologous structures and choice",
  alignment: "Alignment",
  targetOnTheTemplatesWith: "Target on the templates with MODELLER",
  options: "Options",
  modelsRefinementLigandsAndChecks: "Models, refinement, ligands, and checks",
  start: "Start",
  buildingTheModelsInReal: "Building the models in real time",
  results: "Results",
  bestModelGradeAndConsensus: "Best model, grade, and consensus",
  enterTheTargetSequence: "Enter the target sequence.",
  sequenceTooLongResiduesMaximum: (seqCount: number, maxLength: number) =>
    `Sequence too long (${seqCount} residues, maximum ${maxLength}): model one domain at a time, or raise ` +
    `the limit in Settings.`,
  theSequenceLooksLikeA: "The sequence looks like a nucleic acid: the protein sequence is needed.",
  chooseAtLeastOneTemplate: "Choose at least one template.",
  eachTemplateMustHaveA: "Each template must have a chain.",
  ncbiBlastMoreSensitiveFor: "NCBI BLAST (more sensitive for distant homologies, 1–5 min)",
  accession: (accession: string | number) => `, accession ${accession}`,
  alphaFoldDbPredictedModels: (note: string) => `AlphaFold DB (predicted models${note})`,
  or: " or ",
  noTemplateTry: (alternatives: string) => `No template: try ${alternatives}.`,
  noTemplateFound: "No template found.",
  twilightZone: "twilight zone",
  poorBand: "poor band",
  alsoTry: (alternatives: string | number) => ` Also try ${alternatives}.`,
  theBestTemplateIsIn: (template_id: string, note: string, note2: string) =>
    `The best template (${template_id}) is in the ${note}: the model will not be very reliable.${note2}`,
  mMseqs2SearchOnTheRcsb:
    "MMseqs2 search on the RCSB server over the whole PDB, updated every week: usually a few seconds. It " +
    "needs the internet; the sequence goes to RCSB.",
  moreSensitiveForDistantHomologies:
    "More sensitive for distant homologies (identity below 30%), from 1 to 5 minutes; the sequence goes to " +
    "NCBI.",
  localMMseqs2: "Local MMseqs2",
  fastIndexAbout2S: " (fast index: about 2 s)",
  withoutAnIndexAbout12: " (without an index: about 12 s)",
  withoutTheInternetOnThe: (note: string) => `Without the internet, on the pdbaa database of the computer${note}.`,
  notReadySettingsDatabasesPrepare: "Not ready: Settings → Databases → Prepare MMseqs2.",
  localBlast: "Local BLAST+",
  withoutTheInternetBlastOn: "Without the internet, BLAST on the pdbaa database of the computer.",
  notReadyThePdbaaDatabase: "Not ready: the pdbaa database is needed (Settings → Databases).",
  predictedModelsForProteinsWithout:
    "Predicted models, for proteins without homologous experimental structures; without a UniProt accession " +
    "the sequence goes to NCBI BLAST (1–5 min).",
  theEngineChosenInSettings: (label: string) => `${label}: the engine chosen in Settings, ready on this computer.`,
  rcsbFastAndAlwaysUp:
    "RCSB: fast and always up to date; for distant homologies then try NCBI BLAST, for proteins without " +
    "structures AlphaFold DB.",
  n5ModelsAsInThe:
    "5 models, as in the basic example of the MODELLER tutorial: MODELLER builds several from the same " +
    "alignment and the best is chosen by DOPE.",
  fewModelsLessChoiceBy:
    "Few models: less choice by DOPE, but faster (each model about 2.3 s for 76 residues, measured).",
  moreModelsMoreChoiceBy:
    "More models: more choice by DOPE, the time grows proportionally (about 2.3 s per model for 76 residues, " +
    "measured).",
  theModelsWillBeIdentical: (models: string | number) => `the ${models} models will be identical, one is enough`,
  severalModelsWouldBeIdentical: "several models would be identical",
  veryFastMinimalOptimizationWithout: (note: string) =>
    `Very fast: minimal optimization without dynamics (about a quarter of the time of Fast, measured), for ` +
    `tests. MODELLER does not perturb the initial coordinates: ${note}.`,
  fastTheDefaultWithThe:
    "Fast: the default, with the default settings of MODELLER (short annealing, refine.very_fast).",
  standardLikeFastWithA:
    "Standard: like Fast with a longer refinement dynamics (refine.fast), about 1.4 times the time of Fast " +
    "(measured).",
  thoroughRepeatedOptimizationAndSlow:
    "Thorough: repeated optimization and slow dynamics, about 4 times the time of Fast (measured): for the " +
    "final model.",
  noAnalysisNoGradeOr: "No analysis: no grade or consensus in the results.",
  onAllTheModels: "On all the models",
  onTheBestModel: "On the best model",
  plus: (tools: string | number) => `, plus ${tools}`,
  plusProcheckAndProSANot: ", plus PROCHECK and ProSA (not available here: the checks say so)",
  procheckAndProSACannotBe: " PROCHECK and ProSA cannot be used on this computer.",
  ramachandranClashesDopeAndConsensus: (note: string, note2: string, note3: string) =>
    `${note}: Ramachandran, clashes, DOPE, and consensus${note2}.${note3}`,
  theTemplatesContainMetalsCofactors: (ligandNames: string) =>
    `The templates contain ${ligandNames} (metals, cofactors, or ligands): transferring them keeps the site ` +
    `in the model; MakPhi checks contacts and coordination.`,
  noTransferableLigandCofactorOr:
    "No transferable ligand, cofactor, or metal in the chosen templates (additives and buffer ions excluded).",
  alphaFoldTemplateResiduesWithPLDDT: (plddtMin: number) =>
    `AlphaFold template: residues with pLDDT < ${plddtMin} removed (AlphaFold DB bands: below 70 the ` +
    `backbone is not reliable).`,
  noAlphaFoldTemplatePLDDTTrimming: "No AlphaFold template: pLDDT trimming does not apply.",
  theNumberOfModelsMust: "The number of models must be an integer between 1 and 100.",
  thePLDDTThresholdMustBe: "The pLDDT threshold must be between 0 and 100.",
  theModelingJobIsNo: (error: string) => `The modeling job is no longer available (deleted or cleaned up): ${error}`,
  and: " and ",
  modelsPredictedForTheAccession: (accession: string) =>
    `Models predicted for accession ${accession} (only the accession goes to EBI): for proteins without homologous ` +
    `experimental structures.`,
  theStatusOfTheModeling: (error: string) => `The status of the modeling job cannot be read: ${error}`,
};
