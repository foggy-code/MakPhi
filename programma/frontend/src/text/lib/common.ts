/** Testi rivolti all'utente di src/lib (i file con pochi testi). */

/** Testi rivolti all'utente di src/lib/alignmentView.ts. */
export const ALIGNMENT_VIEW = {
  columnIdenticalInAllSequences: "column identical in all sequences",
  verySimilarSubstitutions: "very similar substitutions",
  weaklySimilarSubstitutions: "weakly similar substitutions",
};

/** Testi rivolti all'utente di src/lib/clipboard.ts. */
export const CLIPBOARD = {
  copyToTheClipboardFailed:
    "Copy to the clipboard failed: the browser does not allow it on this page. Select the text and copy it " +
    "with Ctrl+C.",
};

/** Testi rivolti all'utente di src/lib/colorscale.ts. */
export const COLORSCALE = {
};

/** Testi rivolti all'utente di src/lib/electrostatics.ts. */
export const ELECTROSTATICS = {
  buriedNoExposedAtom: "buried (no exposed atom)",
  surfacePotentialKTEPH: (forcefield: string, ph: string) => `Surface potential (kT/e, ${forcefield}, pH ${ph})`,
  charge: (charge: string) => `charge ${charge}`,
  noChargedResidues: "no charged residues",
};

/** Testi rivolti all'utente di src/lib/exportImage.ts. */
export const EXPORT_IMAGE = {
  chart: "chart",
  emptyImage: "empty image",
};

/** Testi rivolti all'utente di src/lib/files.ts. */
export const FILES = {
  theFileLooksBinaryA: "The file looks binary: a text file is needed.",
  fileTooLargeMaximumMb: (maxTextFile: number) => `File too large (maximum ${maxTextFile} MB).`,
  lineUnknownTypeUseHelix: (i: number, parts: string) =>
    `Line ${i}: unknown type "${parts}" (use helix, strand, or distance).`,
  lineExpectedDistanceAtomRes: (i: number) =>
    `Line ${i}: expected "distance ATOM:RES:CHAIN ATOM:RES:CHAIN distance [deviation]".`,
  lineExpectedStartEndE: (i: number, typeText: string) =>
    `Line ${i}: expected "${typeText} START END" (e.g. ${typeText} 10:A 20:A).`,
};

/** Testi rivolti all'utente di src/lib/hooks.ts. */
export const HOOKS = {
  theJobWasDeleted: "The job was deleted.",
};

/** Testi rivolti all'utente di src/lib/notify.ts. */
export const NOTIFY = {
  none: "none",
  makphiSmtpVariablesServerEnv: "MAKPHI_SMTP_* variables (server.env)",
  licensesPostaEnvFileIn: "licenses/posta.env file in the data folder",
  noConfiguration: "no configuration",
  mailConfigurationNotRead: "Mail configuration not read.",
  emailNoticeNotAvailable: (error: string) => `Email notice not available: ${error}`,
  emailNoticeNotAvailableThe: (file: string) =>
    `Email notice not available: the mail server is configured by whoever runs MakPhi, in the file ${file} ` +
    `of the data folder (or in server.env on the server).`,
  mailServerSender: (host: string, port: number, sender: string) => `Mail server ${host}:${port}, sender ${sender}.`,
};

/** Testi rivolti all'utente di src/lib/picker.ts. */
export const PICKER = {
  fromALink: (selectedTitle: string) => `${selectedTitle} (from a link)`,
};

/** Testi rivolti all'utente di src/lib/pirColors.ts. */
export const PIR_COLORS = {
  class: "Class",
  identity: "Identity",
  conservation: "Conservation",
  hydrophobicity: "Hydrophobicity",
  none: "None",
};

/** Testi rivolti all'utente di src/lib/pirHeader.ts. */
export const PIR_HEADER = {
  onlyLettersDigitsAndNo: "Only letters, digits, _ . - and no spaces.",
  invalidType: "Invalid type.",
  withoutItSeparatesTheFields: "Without \":\" (it separates the fields).",
  residueNumberEG5: "Residue number (e.g. 5 or 52A), FIRST, or empty.",
  residueNumberEG120: "Residue number (e.g. 120), LAST, or empty.",
  oneCharacterEGA: "One character (e.g. A) or empty.",
  aNumberEG1: "A number (e.g. 1.80, −1.00 if unknown) or empty.",
  aNumberEG0: "A number (e.g. 0.19) or empty.",
};

/** Testi rivolti all'utente di src/lib/pirSecondary.ts. */
export const PIR_SECONDARY = {
  aHelix: "a helix",
  aStrand: "a β-strand",
  insertionOfTheTargetInside: (element: string) => `Insertion of the target inside ${element}`,
  deletionOfTheTargetIn: (element: string) => `Deletion of the target in ${element}`,
};

/** Testi rivolti all'utente di src/lib/pockets.ts. */
export const POCKETS = {
  probablyDruggable: "probably druggable",
  poorlyDruggable: "poorly druggable",
  pocket: (id: number, druggability: string) => `Pocket ${id} · ${druggability}`,
  pocketLiningResidues: (selected: number) => `Pocket ${selected} (lining residues)`,
  fpocketPocketsDruggability: "fpocket pockets (druggability)",
  outsideThePockets: "outside the pockets",
  pocket2: (v: string | number) => `pocket ${v}`,
};

/** Testi rivolti all'utente di src/lib/refine.ts. */
export const REFINE = {
  specifyTheDurationOfThe: "Specify the duration of the dynamics (ps).",
  theDynamicsCanLastAt: (max: number) => `The dynamics can last at most ${max} ps.`,
};

/** Testi rivolti all'utente di src/lib/report.ts. */
export const REPORT = {
  the3dViewIsNot: "the 3D view is not available as a PNG",
  the3dViewExceeds3: "the 3D view exceeds 3 MB (make the viewer window smaller)",
  reportDownloadedWithTheCurrent: "Report downloaded, with the current 3D view",
  reportDownloadedWithoutThe3d: (note: string) => `Report downloaded without the 3D view: ${note}.`,
  reportDownloaded: "Report downloaded",
};

/** Testi rivolti all'utente di src/lib/residues.ts. */
export const RESIDUES = {
  helix: "helix",
  strand: "β-strand",
};

/** Testi rivolti all'utente di src/lib/search.ts. */
export const SEARCH = {
  projects: "projects",
  sequences: "sequences",
  documents: "documents",
  jobs: "jobs",
  templates: "templates",
  tags: "tags",
};

/** Testi rivolti all'utente di src/lib/tags.ts. */
export const TAGS = {
  emptyTag: "Empty tag.",
  tagTooLongAtMost: (tagMaxLength: number) => `Tag too long: at most ${tagMaxLength} characters.`,
  invalidTagUseLettersDigits: "Invalid tag: use letters, digits, and the characters - _ . : +",
  all: "All",
  favorites: "★ Favorites",
};

/** Testi rivolti all'utente di src/lib/theme.ts. */
export const THEME = {
  dark: "Dark",
  darkTheme: "Dark theme",
  light: "Light",
  lightTheme: "Light theme",
  system: "System",
  followsTheLightOrDark: "Follows the light or dark theme of the operating system",
};

/** Testi rivolti all'utente di src/lib/toolJobs.ts. */
export const TOOL_JOBS = {
  is: "is",
  are: "are",
  notAvailableMissingInThis: (purpose: string, missing: string, note: string) =>
    `${purpose} not available: ${missing} ${note} missing in this installation. `,
  fpocketApbsPdb2pqrOpenMMAnd:
    "fpocket, APBS, PDB2PQR, OpenMM, and PDBFixer are in the updated MakPhi Docker image: rebuild it with " +
    "the launcher.",
};

/** Testi rivolti all'utente di src/lib/viewerImage.ts. */
export const VIEWER_IMAGE = {
  structure: "structure",
  invalidImage: "Invalid image",
};

/** Testi rivolti all'utente di src/lib/pirAnnotations.ts. */
export const PIR_ANNOTATIONS = {
  purple: "purple",
  green: "green",
  red: "red",
  skyBlue: "sky blue",
};

/** Testi rivolti all'utente di src/lib/context.tsx. */
export const CONTEXT = {
  closeTheNotification: "Close the notification",
  close: "Close",
};
