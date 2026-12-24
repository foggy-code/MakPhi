/** Testi rivolti all'utente di src/components/PipelineMatrix.tsx. */
export const PIPELINE_MATRIX = {
  colorBy: "Color by",
  metricOfTheMatrix: "Metric of the matrix",
  largeMatrixUpdatedOnceA: "Large matrix: updated once a minute.",
  bestOfTheSequence: "best of the sequence",
  good: "good",
  intermediate: "intermediate",
  worstOfTheSequence: "worst of the sequence",
  poor: "poor",
  bestOfTheSequenceLowest: "best of the sequence (lowest zDOPE)",
  sequence: "Sequence",
  sequence2: "sequence",
  sequences: "sequences",
  bestFor: (template_ids: string, wins: string) => `${template_ids} · best for ${wins}`,
  openTheModelOfOn: (name: string, t: string) => `Open the model of ${name} on ${t}`,
  pair: "pair",
  pairs: "pairs",
  failed: (failed: string | number) => ` · ${failed} failed`,
  pendingOrRunning: (open: string | number) => ` · ${open} pending or running`,
  completedOutOfBestChosen: (
    completed: string,
    pairs: number,
    note: string,
    note2: string,
    closed: number,
    sequenceCount: string,
  ) =>
    `${completed} completed out of ${pairs}${note}${note2} · best chosen for ${closed} of ${sequenceCount}`,
  sequencesPageOf: (start: number, start2: number, page: number, pages: number) =>
    `sequences ${start}–${start2} · page ${page} of ${pages}`,
  previousSequences: "Previous sequences",
  nextSequences: "Next sequences",
};
