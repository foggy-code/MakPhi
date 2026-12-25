/** Testi rivolti all'utente di src/components/PirSecondaryCard.tsx. */
export const PIR_SECONDARY_CARD = {
  matchedToTheTemplateOf: "matched to the template of the document by code",
  matchedToTheTemplateOfThe:
    "matched to the template of the document by position (the code does not match): check that it is the " +
    "right one",
  foundInTheLibraryFrom: "found in the library from the code of the entry",
  noAssignedResidue: "no assigned residue",
  percentHelixPercentStrand: (pct: string, pct2: string) => `${pct}% helix · ${pct2}% strand`,
  showInTheGrid: "Show in the grid",
  secondaryStructure: "Secondary structure",
  areasToCheck: (conflictsCount: number) => `${conflictsCount} areas to check`,
  enableItToSeeUnder:
    "Enable it to see under each entry the DSSP of the templates and the prediction for the target, and the " +
    "gaps that break a helix or a strand.",
  helix: "helix",
  strand: "β-strand",
  gapInsideAnElement: "gap inside an element",
  templateDsspOnTheStructure: "template: DSSP on the structure file · target: GOR prediction (heuristic, light)",
  computingTheSecondaryStructure: "Computing the secondary structure",
  secondaryStructureNotAvailable: (error: string) => `Secondary structure not available: ${error}`,
  entry: "Entry",
  source: "Source",
  composition: "Composition",
  notes: "Notes",
  predicted: "predicted",
  notAvailable: "not available",
  chains: (chains: string) => ` · chains ${chains}`,
  n1LetterDoesNotMatch: "1 letter does not match",
  lettersDoNotMatch: (mismatch_count: string | number) => `${mismatch_count} letters do not match`,
  theStructureFileModellerWill: (note: string) => `${note} the structure file: MODELLER will stop.`,
  moveTheCursorToResidue: (index: number) => `Move the cursor to residue ${index} of the entry`,
  gapsThatBreakAHelix: "Gaps that break a helix or a strand of a template",
  area: "Area",
  columns: "Columns",
  go: "Go",
  thereModellerHasToLengthen:
    "There MODELLER has to lengthen or shorten a regular element of the template: it is often better to move " +
    "the gap to the nearest loop. \"Go\" moves the cursor to the area: select the gaps (Shift+arrows) and move " +
    "them with Alt+arrows, they jump over the residues. These are hints to check, not errors.",
  noGapInsideAHelix: "No gap inside a helix or a strand of the templates.",
};
