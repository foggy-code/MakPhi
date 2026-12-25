/** Testi rivolti all'utente di src/components/Predictor.tsx. */
export const PREDICTOR = {
  consentToSendToESMFold: "Consent to send to ESMFold saved (withdraw it in Settings → General)",
  eSMFoldPrediction: "ESMFold prediction",
  alphaFoldDbModel: "AlphaFold DB model",
  started: (note: string) => `${note} started`,
  compareWithAPrediction: (label: string) => `Compare ${label} with a prediction`,
  anIndependentPredictionOfThe:
    "An independent prediction of the same sequence acts as a plausibility check: where the homology model " +
    "diverges from a confident prediction (pLDDT ≥ 70) it is worth checking alignment and template again; " +
    "where the prediction is uncertain too, the difference does not say much. A prediction is not an " +
    "experimental structure.",
  predictor: "Predictor",
  eSMFoldExternalService: "ESMFold (external service)",
  alphaFoldDbAccession: "AlphaFold DB (accession)",
  uniProtAccession: "UniProt accession",
  eGP0cg48OrAf:
    "E.g. P0CG48, or AF-<ACC>-F2 for a fragment: only the accession is sent to EBI; the model is also saved " +
    "in the template library.",
  sequenceOptional: "Sequence (optional)",
  emptyTheSequenceOfThe:
    "Empty = the sequence of the model chain. If the chain has missing residues, paste the complete sequence " +
    "here (SEQRES or UniProt): joining the segments would give a protein that does not exist.",
  sequenceOfTheChain: "sequence of the chain",
  residues: (ownCount: number) => `${ownCount} residues`,
  theGivenSequence: "the given sequence",
  thisChain: "this chain",
  eSMFoldAcceptsAtMostResidues: (esmfoldMaxLength: number, note: string) =>
    `ESMFold accepts at most ${esmfoldMaxLength} residues (${note} has`,
  compareWithAlphaFoldDbBy: "): compare with AlphaFold DB by giving the accession, or paste one domain at a time.",
  cancel: "Cancel",
  settingsNotRead: (message: string) => `Settings not read: ${message}`,
  tryAgain: "Try again",
  consentToSendTheSequence: "Consent to send the sequence",
  iAgreeContinue: "I agree, continue",
  theSequenceGoesToConsent: (esmfoldService: string) =>
    `The sequence goes to ${esmfoldService} (consent given in Settings → General).`,
  startTheComparison: "Start the comparison",
  divergingRegions: "Diverging regions",
  clickARowTheStretch: "click a row: the stretch in the chart; again to remove it",
  details: "Details",
  region: "Region",
  residues2: "Residues",
  meanLDDT: "Mean lDDT",
  meanPLDDT: "Mean pLDDT",
  prediction: "Prediction",
  advice: "Advice",
  detailsOfTheRegion: (start: string, end: string) => `details of the region ${start}-${end}`,
  chain: (chain: string) => `chain ${chain}`,
  noPLDDT: "no pLDDT",
  where: "Where",
  divergingResidues: "Diverging residues",
  of: (divergent: number, rCount: number) => `${divergent} of ${rCount}`,
  meanPLDDTOfThePrediction: "Mean pLDDT of the prediction",
  problemRegionsOfTheConsensus: "Problem regions of the consensus inside it",
  noProblemRegionOfThe: "No problem region of the consensus in this stretch.",
  predictionWithoutComparisonNoStructure: "Prediction without comparison: no structure given.",
  tmScoreOnTheModel: "TM-score (on the model)",
  from05SameFold: "from 0.5 same fold (Xu & Zhang 2010)",
  pairsOfResidues: "Pairs of residues",
  whereThePredictionIsConfident: (lddt_confident: string) => `${lddt_confident} where the prediction is confident`,
  predictionNeverConfident: "prediction never confident",
  pLDDTOfThePrediction: "pLDDT of the prediction",
  residuesOfWithPLDDT70: (confident_residues: number, pairs: number) =>
    `${confident_residues} residues of ${pairs} with pLDDT ≥ 70`,
  residues3: (residues: number) => `${residues} residues`,
  residuesByBand: (fractions: string) => `Residues by band: ${fractions}.`,
  lDDTBelow05With: "lDDT below 0.5 with respect to the prediction",
  agreementPerResidueWithThe: "Agreement per residue with the prediction",
  lDDTCOfTheModel: "lDDT-Cα of the model with respect to the prediction: below 0.5 the residue diverges",
  pLDDTOfThePredictionPer: "pLDDT of the prediction per residue, with the AlphaFold DB colors",
  residues4: "residues",
  divergesWhereThePredictionIs: " · diverges where the prediction is confident",
  divergesUncertainPrediction: " · diverges, uncertain prediction",
  nearAJunction: " · near a junction",
  lDDTPLDDT: (lddt: string, plddt: string, note: string, note2: string) =>
    `lDDT ${lddt} · pLDDT ${plddt}${note}${note2}`,
  metric: "Metric",
  agrees: "Agrees",
  divergesWhereThePredictionIsConfident: "Diverges where the prediction is confident",
  divergesWithAnUncertainPrediction: "Diverges with an uncertain prediction, or junction",
  chosenRegion: "Chosen region",
  recognizedAsAPredictedModel: "Recognized as a predicted model: the Quality page shows the pLDDT",
  qualityOfThePrediction: "Quality of the prediction",
  comparisonPageWithTheModel: "Comparison page with the model as the reference (A), for more options (TM-align)",
  openInComparison: "Open in Comparison",
  pdbOfThePrediction: "PDB of the prediction",
  rulesNotesAndLimits: "Rules, notes, and limits",
  notes: (notesCount: number) => `${notesCount} notes`,
  residuesPairedBySequenceSame:
    "Residues paired by sequence (same protein); A = model (reference), B = prediction. lDDT-Cα per residue " +
    "of the model (Mariani et al. 2013): below 0.5 the residue diverges; regions of at least 3 diverging " +
    "residues.",
  confidentPredictionWhereTheMean:
    "Confident prediction where the mean pLDDT of the region is at least 70 (AlphaFold DB bands, valid for " +
    "ESMFold); with fewer than 30 confident residues the comparison is inconclusive.",
  inTheQualityConsensusThe:
    "In the quality consensus the agreement (lDDT over the confident residues) enters with weight 0.25, the " +
    "lowest, only with this comparison.",
  comparisonWithAPrediction: "Comparison with a prediction",
  plausibilityCheckWithESMFoldOr: "plausibility check with ESMFold or AlphaFold DB",
  repeatTheComparison: "Repeat the comparison",
  compareWithAPredictionESMFold: "Compare with a prediction (ESMFold)",
  comparesWithAnIndependentPrediction: (label: string) =>
    `Compares ${label} with an independent prediction of the same sequence: TM-score, lDDT per residue, and ` +
    `regions where the two diverge, cross-checked with the confidence of the prediction (pLDDT) and with the ` +
    `problem regions of the consensus. With ESMFold the sequence leaves the computer, only with your consent.`,
  comparison: (finished_at: string, title: string) => `Comparison ${finished_at} · ${title}`,
  comparisonNotFound: (error: string) => `Comparison not found: ${error}`,
  jobIsNotAComparison: (jobId: string) => `Job ${jobId} is not a comparison with a prediction.`,
};
