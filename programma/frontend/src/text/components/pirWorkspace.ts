/** Testi rivolti all'utente di src/components/PirWorkspace.tsx. */
export const PIR_WORKSPACE = {
  checks: "Checks",
  substitutions: "Substitutions",
  secStructure: "Sec. structure",
  annotations: "Annotations",
  validation: "Validation",
  preview: "Preview",
  nothingToTrimTheEnds: "Nothing to trim: the ends of the target already have a template facing them.",
  removedFromTheTargetResidues: (start: number, end: number) =>
    `Removed from the target: ${start} residues at the start and ${end} at the end.`,
  theNumberingNowStartsFrom: " The numbering now starts from the first remaining residue.",
  oneAnnotationWas: "One annotation was",
  annotationsWere: (dropped: string | number) => `${dropped} annotations were`,
  entirelyInTheRemovedEnds: (note: string) => ` ${note} entirely in the removed ends and has been deleted.`,
  inTheSelectedColumnsThe: "In the selected columns the target has no residues: select at least one target residue.",
  residueIsNotInThe: (chain: string, resnum: string, code: string) =>
    `Residue ${chain}:${resnum} is not in the entry ${code} of the PIR.`,
  unsavedChanges: "unsaved changes",
  grid: "Grid",
  pirText: "PIR text",
  comparedToTheLoadedOr: "Compared to the loaded or saved version:",
  residuesOfTheTargetAligned: (ranges: string, code: string) =>
    `residues ${ranges} of the target aligned differently to ${code}`,
  notComparableResiduesAddedOr: (note: string, notComparable: string) =>
    `${note}not comparable (residues added or removed, new codes): ${notComparable}`,
  showInTheGrid: "Show in the grid",
  alignmentInPirFormat: "Alignment in PIR format",
  entries: "Entries",
  target: "Target",
  structures: "Structures",
  columns: "Columns",
  associatedTemplates: "Associated templates",
  alignmentDetailsCollapsed: "Alignment details (collapsed)",
  showTheDetailsChecksSubstitutions:
    "Show the details: checks, substitutions, secondary structure, annotations, 3D, validation",
  details: "Details",
  alignmentDetails: "Alignment details",
  hideTheDetailsTheGrid: "Hide the details: the grid takes the whole width",
  collapse: "Collapse",
  none: "none",
  noChecksToLookAt: "No checks to look at.",
  error: "error",
  warning: "warning",
  note: "note",
  column: (code: string, from: number, note: string) => `${code} · column ${from}${note}`,
  column2: (from: number, note: string) => `column ${from}${note}`,
  go: "Go",
  noSubstitutionsMoveTheCursor:
    "No substitutions: move the cursor to a target residue and press a letter, or Enter for the palette.",
  noAnnotationsSelectSomeColumns:
    "No annotations: select some columns and choose \"More ▾ → Annotate the selection…\".",
  errorsWarnings: (errorsCount: number, warningsCount: number) => `${errorsCount} errors · ${warningsCount} warnings`,
  validForModeller: "valid for MODELLER",
  toBeCorrected: "to be corrected",
  identity: "Identity",
  targetCoverage: "Target coverage",
  alignmentEntries: "Alignment entries",
  entries2: (entriesCount: number) => `${entriesCount} entries`,
  code: "Code",
  type: "Type",
  residues: "Residues",
  chains: "Chains",
  identityAndCoverageAreComputed:
    "Identity and coverage are computed over the columns where target and template both have a residue; the " +
    "authoritative validation is the server's.",
  validating: "Validating…",
  sequencesColumns: (entriesCount: number, sequenceCount: number) =>
    `${entriesCount} sequences · ${sequenceCount} columns`,
  theTemplateResiduesMustBe:
    "The template residues must be those of the structure file: MODELLER reads their coordinates and stops " +
    "if a residue of the alignment does not match. Unlock only to correct a PIR that already does not match " +
    "the file. The substitutions stay in the list and can be undone.",
  unlockTheTemplates: "Unlock the templates",
};
