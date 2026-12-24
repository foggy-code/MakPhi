/** Testi rivolti all'utente di src/pages/Compare.tsx. */
export const COMPARE = {
  automatic: "Automatic",
  builtInKabschTmScore: "Built-in Kabsch + TM-score",
  structuralComparison: "Structural comparison",
  superpositionOfTwoStructuresModel:
    "Superposition of two structures (model, template, predicted model) with TM-score, RMSD, GDT-TS/GDT-HA, " +
    "and lDDT, and the deviation of each residue. A is the reference: GDT and lDDT are measured on its " +
    "residues.",
  structures: "Structures",
  aIsTheReferenceB: "A is the reference, B is superposed on A",
  aReferenceEGTemplate: "A · reference (e.g. template or experimental structure)",
  chainOfA: "Chain of A",
  emptyFirstChain: "Empty = first chain",
  swapAAndB: "Swap A and B",
  bToBeSuperposedE: "B · to be superposed (e.g. model)",
  chainOfB: "Chain of B",
  methodAndOptions: "Method and options",
  recomputationWithoutCache: "recomputation without cache",
  program: "Program",
  tmAlignUsAlignAlign: "TM-align/US-align align by structure; the built-in one aligns by sequence and then superposes.",
  notInstalled: " (not installed)",
  compare: "Compare",
  howToReadTheMetrics: "How to read the metrics",
  eachStatisticOfTheResult:
    "Each statistic of the result has its own \"Details\": raw values and thresholds. Methods and limits in " +
    "programma/docs/ARCHITETTURA.md, section \"Confronto strutturale\" (in Italian).",
  comparisonNotAvailable: "Comparison not available:",
  startTheComparisonAgain: "Start the comparison again",
  theStructuresOfTheLink: "The structures of the link remain chosen: start again with \"Compare\".",
  chooseTheTwoStructuresAnd: "Choose the two structures and start again with \"Compare\".",
  theJobOfTheLink: (note: string) =>
    `The job of the link cannot be opened (deleted, invalid link, or server not reachable). ${note}`,
  chooseTheTwoStructuresAndStart: "Choose the two structures and start the comparison",
  fromModelingTableOfThe: "From Modeling (table of the models) and from Quality the structures arrive already chosen.",
  theGivenJobIsNot: "The given job is not a structural alignment:",
  openItInAlignments: "open it in Alignments",
};
