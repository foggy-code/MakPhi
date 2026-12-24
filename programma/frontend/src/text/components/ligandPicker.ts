/** Testi rivolti all'utente di src/components/LigandPicker.tsx. */
export const LIGAND_PICKER = {
  modellerCopiesTheChosenHetatm:
    "MODELLER copies the chosen HETATM groups into the model, as rigid bodies from the template",
  transferLigandsCofactorsMetalsAnd: "Transfer ligands, cofactors, metals, and waters from the templates",
  chooseTheTemplatesFirst: "Choose the templates first.",
  chains: (chains: string) => ` · chains ${chains}`,
  ofChosen: (chosen: number, usableCount: number) => `${chosen} of ${usableCount} chosen`,
  readingTheHeteroatomGroupsOf: "Reading the heteroatom groups of the template…",
  templateNotInTheLibrary: "Template not in the library yet (being downloaded?): trying again in a few seconds…",
  groupsOfNotAvailable: (id: string, error: string) => `Groups of ${id} not available: ${error}`,
  tryAgain: "Try again",
  noHeteroatomGroupInThe: "No heteroatom group in the chosen chains.",
  howTheTransferWorks: "How the transfer works",
  theChosenGroupsEnterThe:
    "The chosen groups enter the alignment as \".\" columns and MODELLER copies them from the template. Waters " +
    "are transferred only if chosen one by one (\"w\" columns in the PIR read by MODELLER): they stay in the " +
    "position of the template relative to the nearby residues, without optimizing the hydrogen bond network.",
  theSameGroupInThe:
    " The same group in the same site of several templates becomes a single group of the model, with the " +
    "restraints of all of them.",
  afterModelingMakPhiChecksContacts:
    "After modeling MakPhi checks contacts, clashes, and coordination of the metals (Quality page).",
  solvationWatersNotListed: (others: string | number) => ` (${others} solvation waters, not listed)`,
  noWaterBoundToThe: (note: string) => `No water bound to the structure in the chosen chains${note}.`,
  waters: "Waters",
  ofChosen2: (chosenCount: number, watersCount: number) => `${chosenCount} of ${watersCount} chosen`,
  chooseTheSuggestedOnes: (suggestedCount: number) => `Choose the suggested ones (${suggestedCount})`,
  none: "None",
  noSuggestedWaterOneThat: "No suggested water (one that coordinates a metal or bridges to a ligand).",
  water: "water",
  waters2: "waters",
  moreBoundToTheStructure: (hiddenCount: number, note: string) => `${hiddenCount} more ${note} bound to the structure`,
  is: "is",
  are: "are",
  solvationWithoutBondsToThe: (others: number, note: string, note2: string) =>
    `${others} solvation ${note} without bonds to the structure ${note2} not listed.`,
};
