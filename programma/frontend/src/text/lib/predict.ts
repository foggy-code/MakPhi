/** Testi rivolti all'utente di src/lib/predict.ts. */
export const PREDICT = {
  theModelAgreesWithThe: "The model agrees with the prediction",
  theModelDivergesFromThe: "The model diverges from the prediction where the latter is confident",
  theModelHasADifferent: "The model has a different fold from the prediction",
  inconclusiveComparison: "Inconclusive comparison",
  theSequenceOfTheChain: (residues: number) => `the sequence of the chain (${residues} residues)`,
  theSequenceOfTheChain2: "the sequence of the chain",
  forThePredictionIsSent: (what: string, service: string) =>
    `For the prediction, ${what} is sent to the ESMFold service (${service}). The coordinates of the model ` +
    `do not leave the computer; the prediction stays in the cache on this computer for 30 days. The consent ` +
    `applies to all later predictions and can be withdrawn in Settings → General.`,
  chooseTheStructureToCompare: "Choose the structure to compare.",
  specifyTheUniProtAccessionOf: "Specify the UniProt accession of the AlphaFold DB model.",
  sequence: "sequence",
  overTheResiduesOutOf: (lddt_confident: string, confident_residues: number, pairs: number) =>
    ` (${lddt_confident} over the ${confident_residues} residues out of ${pairs} where the prediction is ` +
    `confident)`,
  alphaFoldDbModelOnlyThe: (entry: string) => `AlphaFold DB, model ${entry} (only the accession is sent to EBI)`,
  service: (service: string) => `service ${service}`,
  fromTheCacheOfThis: "from the cache of this computer",
  pLDDTFromTheServiceOn: "pLDDT from the service on 0–1, rescaled to 0–100",
};
