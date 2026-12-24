/** Testi dell'impalcatura dell'interfaccia (barra laterale, barra in alto, finestre di conferma del Layout).
 *
 * MakPhi ha una lingua sola, l'inglese americano: qui non c'è nessun catalogo di traduzione, solo i testi raccolti
 * in un punto per area. Serve a due cose: vedere tutto il testo di un'area insieme (è così che ci si accorge dei
 * termini incoerenti), e poter aggiungere una seconda lingua un giorno senza ripercorrere ogni componente.
 *
 * Dove un testo contiene un valore, qui c'è una funzione tipizzata e non una stringa da concatenare altrove.
 */

export const LAYOUT = {
  // Marchio e menu
  tagline: "Homology modeling",
  closeMenu: "Close the menu",
  closeMenuHint: "Close the menu (Esc)",
  menu: "Menu",
  menuHint: "Pages, theme, and quit",
  pagesNav: "Pages",

  // Voci di navigazione
  overview: "Overview",
  sectionWorkflow: "Workflow",
  guidedModel: "Guided new model",
  sequences: "Sequences",
  templateSearch: "Template search",
  templateLibrary: "Template library",
  alignments: "Alignments",
  pirEditor: "PIR editor",
  modeling: "Modeling",
  quality: "Quality",
  comparison: "Comparison",
  sectionAutomation: "Automation",
  batchPipeline: "Batch pipeline",
  jobs: "Jobs",
  sectionSystem: "System",
  settings: "Settings",

  // Stato di MODELLER
  license: "License",
  checking: "Checking…",
  unavailableLicense: "Unavailable: license required",
  modellerNeedsKey: "MODELLER is installed but needs your license key (free for academic use).",
  modellerUnavailable: "MODELLER is unavailable: modeling cannot start.",

  // Piede della barra laterale
  theme: "Theme",
  keys: "Keys",
  keysHint: "Keyboard shortcuts (?)",
  signOut: "Sign out",
  signOutHint: "Sign out of this session",
  signOutEverywhere: "Sign out everywhere",
  signOutEverywhereHint:
    "Closes every session opened with the access key, on all computers and browsers (including this one)",
  quit: "Quit",
  quitHint: "Shut down MakPhi",

  // Barra in alto
  project: "Project",
  activeProject: "Active project",
  newProjectShort: "New",
  newProjectHint: "Create a new project",
  projects: "Projects",
  projectsHint: "All projects: star, labels, and deletion",
  globalSearch: "Global search",
  searchPlaceholder: "Search projects, jobs, templates…",
  openJobList: "Open the job list",
  apiDocs: "API documentation (new tab)",
  serverUnreachable: "Server unreachable",
  enterLicense: "Enter the license",

  // Nuovo progetto
  newProjectTitle: "New project",
  cancel: "Cancel",
  projectCreated: "Project created",
  create: "Create",
  projectName: "Project name",
  projectNamePlaceholder: "e.g. Yeast kinase",

  // Uscita da tutti i dispositivi
  signOutEverywhereText:
    "Close every session opened with the access key, on all computers and browsers, including this one? " +
    "Anyone using MakPhi will have to enter the key again; running calculations continue.",
  signOutEverywhereConfirm: "Sign out everywhere",
  signedOutEverywhere: "All sessions have been closed: enter the access key again.",

  // Arresto
  shutDown: "Shut down",
  shutDownText: "Shut down MakPhi? You can start it again with the launcher (Start MakPhi).",
  shuttingDown: "MakPhi is shutting down. You can close this tab.",

  /** Riga di stato: job in parallelo e quanti ne sono attivi. */
  parallelJobs: (workers: number, active: number): string =>
    `${workers} ${workers === 1 ? "job" : "jobs"} in parallel · ${active ? `${active} active` : "none active"}`,

  /** Numero di job attivi, nel menu e nella barra in alto: singolare accordato. */
  activeJobs: (active: number): string => `${active} active job${active === 1 ? "" : "s"}`,

  /** Conferma di arresto quando ci sono job in corso. */
  shutDownWithJobs: (active: number): string =>
    `There are ${active} active jobs: they will be interrupted. Shut down MakPhi?`,
} as const;
