/** Testi rivolti all'utente di src/components/JobCleanupDialog.tsx. */
export const JOB_CLEANUP_DIALOG = {
  deleteJobs: (matched: string, bytesText: string) => `Delete ${matched} ${matched === "1" ? "job" : "jobs"} (${bytesText})`,
  deleteTheJobs: "Delete the jobs",
  cleanupProgress: "Cleanup progress",
  stopping: "Stopping…",
  theCleanupProceedsInBlocks:
    "The cleanup proceeds in blocks of a few seconds: \"Stop\" stops it at the end of the current block.",
  chooseAtLeastOneStatus: "Choose at least one status to delete.",
  theActiveProjectChangedAfter:
    "The active project changed after the dialog was opened: close and reopen the dialog to clean the new " +
    "one, or choose \"All projects\".",
  noActiveProjectChooseAll: "No active project: choose \"All projects\" or a project in the top bar.",
  previewNotAvailable: (message: string) => `Preview not available: ${message}`,
  tryAgain: "Try again",
  computingThePreview: "Computing the preview…",
  noMatchingJobsTryAny: "No matching jobs: try \"any age\"",
  noJobsMatchTheCriteria: "No jobs match the criteria",
  resumablePipelineExcluded: "resumable pipeline excluded",
  resumablePipelinesExcluded: "resumable pipelines excluded",
  jobKept: "job kept",
  jobsKept: "jobs kept",
  becauseOfAStarOr: (protectedJobs: string) => `${protectedJobs} because of a star or tags`,
  theFirstToBeDeleted: "The first to be deleted, from the oldest:",
  andMore: (matched: string) => `… and ${matched} more`,
  permanentlyDeletesTheFinishedJobs:
    "Permanently deletes the finished jobs that match the criteria, with all their files. Queued or running " +
    "jobs are not touched.",
  scope: "Scope",
  thisProject: (projectName: string) => `This project (${projectName})`,
  noLongerActive: (projectName: string | number) => `${projectName}, no longer active`,
  changedAfterOpening: "changed after opening",
  thisProject2: (note: string) => `This project (${note})`,
  thisProjectNoneActive: "This project (none active)",
  allProjects: "All projects",
  age: "Age",
  type: "Type",
  allTypes: "All types",
  statusesToDelete: "Statuses to delete",
  alsoIncludeResumablePipelines: "Also include resumable pipelines",
  failedOrCancelledPipelinesWith:
    "Failed or cancelled pipelines with items already completed: excluded unless you include them, because " +
    "they can still be resumed.",
  keepAnyway: "Keep anyway",
  starredJobs: "Starred jobs",
  jobsWithTags: "Jobs with tags",
  tagsOnlyCountAsKeep: "Tags only count as \"keep\": the tag filter of the Jobs page does not apply here.",
  includeCompletedJobsModelsAnd:
    "Include completed jobs: models and results will be permanently deleted; the jobs that use them as a " +
    "source can no longer be resumed or opened in the viewer.",
  iUnderstand: "I understand",
  previewOfTheCleanup: "Preview of the cleanup",
  cancel: "Cancel",
  close: "Close",
  stop: "Stop",
  cleanUpJobs: "Clean up jobs",
};
