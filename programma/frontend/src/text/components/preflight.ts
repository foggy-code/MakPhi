/** Testi rivolti all'utente di src/components/Preflight.tsx. */
export const PREFLIGHT = {
  suggestion: "Suggestion.",
  checksBeforeStarting: "Checks before starting",
  checking: "checking…",
  estimatedTime: (estimate: string | null) => `Estimated time: ${estimate}.`,
  checksFailedYouCanStill: (error: string) =>
    `Checks failed (${error}): you can still start, the server validates the request anyway.`,
  disorderAndDomainsOfThe: "Disorder and domains of the target",
  domainsNotChecked: "domains not checked",
  technicalDetails: "Technical details",
  estimatedTime2: "Estimated time",
  basisOfTheEstimate: "Basis of the estimate",
  detailsOfTheEstimate: "Details of the estimate",
  outcomes: "Outcomes",
  none: "none",
  checksNotPassed: "Checks not passed.",
  cannotStart: "Cannot start:",
  cancel: "Cancel",
  startAnyway: "Start anyway",
};
