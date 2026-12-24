/** Testi rivolti all'utente di src/pages/Alignment.tsx. */
export const ALIGNMENT = {
  multiple: "Multiple",
  structural: "Structural",
  seqStructure: "Seq → structure",
  twoSequencesGlobalOrLocal: "Two sequences, global or local algorithm.",
  threeOrMoreSequencesClustal: "Three or more sequences (Clustal Omega, MAFFT, MUSCLE, or built-in).",
  targetOnOneOrMore: "Target on one or more templates with MODELLER: the PIR for modeling, to be corrected here.",
  superpositionOfTwo3dStructures: "Superposition of two 3D structures and deviation per residue.",
  globalNeedlemanWunsch: "Global (Needleman-Wunsch)",
  localSmithWaterman: "Local (Smith-Waterman)",
  automaticBestAvailable: "Automatic (best available)",
  builtInCenterStar: "Built-in center-star",
  automatic: "Automatic",
  builtInKabschTmScore: "Built-in Kabsch + TM-score",
  identity: "Identity",
  identicalResidues: (identities: number) => `${identities} identical residues`,
  positionsWithoutGaps: "Positions without gaps",
  onTheShorterSequence: "On the shorter sequence",
  coverageOfA: "Coverage of A",
  coverageOfB: "Coverage of B",
  similarity: "Similarity",
  positionsWithoutGapsWithA:
    "Positions without gaps with a positive BLOSUM62 score: the identical residues plus the frequent " +
    "substitutions between homologous proteins (e.g. I↔L, K↔R, D↔E).",
  positions: (gaps: number) => `${gaps} positions`,
  columnsWithAGapIn:
    "Columns with a gap in one of the two sequences, out of the total number of columns. A stretch of gaps " +
    "is an insertion or a deletion: in the model it becomes a loop to build without a template.",
  columns: "Columns",
  withAGap: "With a gap",
  score: "Score",
  length: (sCount: number) => `length ${sCount}`,
  scoreOfTheOptimalAlignment:
    "Score of the optimal alignment with the chosen matrix and penalties: it can only be compared between " +
    "alignments made with the same parameters.",
  algorithm: "Algorithm",
  matrix: "Matrix",
  gapOpening: "Gap opening",
  gapExtension: "Gap extension",
  alignmentSavedInTheProject: "Alignment saved in the project documents",
  pirFrom: (split: string, ids: string) => `PIR from ${split} ${ids}`,
  convertedToPirInThe:
    "Converted to PIR: in the PIR editor specify which entries are templates (Second line…, type structureX).",
  openInComparison: "Open in Comparison",
  alignment: "Alignment",
  sequencesColumns: (method: string, idsCount: number, columns: number) =>
    `${method} · ${idsCount} sequences · ${columns} columns`,
  export: "Export",
  savesAsPirAndOpens: "Saves as PIR and opens it in the PIR editor",
  convertToPir: "Convert to PIR",
  saveToTheProject: "Save to the project",
  alignmentEditedByHandStatistics:
    "Alignment edited by hand: statistics and charts refer to the computed one; export and saving use the " +
    "edited one.",
  readOnlyViewConfidenceConsensus: "Read-only view (confidence, consensus)",
  methodAndParameters: "Method and parameters",
  method: "Method",
  sequences: "Sequences",
  requestedProgram: "Requested program",
  pairwiseIdentityMatrix: "Pairwise identity matrix",
  identitySequences: (idsCount: number) => `identity_${idsCount}_sequences`,
  percentageOfIdenticalResiduesBetween:
    "Percentage of identical residues between two sequences, over the aligned positions without gaps. " +
    "\"Expand\" shows the value of each cell and the data table.",
  modellerAlignmentJob: (templates: string, jobId: string) => `MODELLER alignment · ${templates} (job ${jobId})`,
  chooseAProjectToSave: "Choose a project to save the alignment.",
  pirAlignment: "PIR alignment",
  documentName: "Document name",
  save: "Save",
  savesAndOpensTheAlignment: "Saves and opens the alignment in the PIR editor",
  pirEditor: "PIR editor",
  model: "Model",
  recomputationWithoutCache: "recomputation without cache",
  alignments: "Alignments",
  alignmentsOfSequencesPairwiseOr:
    "Alignments of sequences (pairwise or multiple), of a sequence on one or more structures (MODELLER, for " +
    "modeling), and superposition of 3D structures. The results can be exported in FASTA, Clustal, or PIR " +
    "for MODELLER.",
  newAlignment: "New alignment",
  openToChangeTheParameters: (modeLabel: string) => `${modeLabel} · open to change the parameters or start another one`,
  sequenceA: "Sequence A",
  sequenceB: "Sequence B",
  globalNw: "Global (NW)",
  localSw: "Local (SW)",
  matrixAndGapPenalties: "Matrix and gap penalties",
  sequencesMultiFasta: "Sequences (multi-FASTA)",
  atLeastTwoRecordsWith: "At least two records with unique names.",
  allProjectSequencesAction: (projectSeqsCount: number) => `Use all the project sequences (${projectSeqsCount})`,
  theFileWasAlreadyAligned:
    "The file was already aligned: the gaps have been removed and the sequences will be realigned.",
  loadFromAFile: "Load from a file",
  methodAndOptions: "Method and options",
  program: "Program",
  notInstalled: " (not installed)",
  targetSequence: "Target sequence",
  templatesStructures: "Templates (structures)",
  chosen: (templatesCount: number) => `${templatesCount} chosen`,
  modellerAlignerAlign2dWithOne:
    "MODELLER aligner (align2d): with one template it aligns the target to its structure, with higher gap " +
    "penalties in helices and strands; with several templates it first superposes them on each other " +
    "(salign) and then aligns the target to the common profile. The result is a PIR to check and correct " +
    "below.",
  referenceStructure: "Reference structure",
  referenceChain: "Reference chain",
  emptyFirstChain: "Empty = first chain",
  structureToSuperpose: "Structure to superpose",
  chainToSuperpose: "Chain to superpose",
  align: "Align",
  setUpAndStartAn: "Set up and start an alignment",
  pairwiseAndMultipleAlignSequences:
    "Pairwise and multiple align sequences; Sequence → structure aligns the target to one or more templates " +
    "with MODELLER and opens the PIR to correct; Structural superposes two 3D structures and measures the " +
    "deviation per residue.",
};
