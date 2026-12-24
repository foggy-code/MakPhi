/** «1 job», «3 jobs»: il numero è già formattato. */
const jobs = (n: string) => `${n} ${n === "1" ? "job" : "jobs"}`;

/** Testi rivolti all'utente di src/lib/cleanup.ts. */
export const CLEANUP = {
  failed: "Failed",
  cancelled: "Cancelled",
  completed: "Completed",
  olderThan7Days: "older than 7 days",
  olderThan30Days: "older than 30 days",
  olderThan90Days: "older than 90 days",
  anyAge: "any age",
  atLeast: "at least ",
  noMatchingJobs: "No matching jobs",
  invalidResponseFromTheServer: "Invalid response from the server for the cleanup.",
  startingTheCleanup: "Starting the cleanup…",
  deletedOfJobsFreed: (deleted: string, total: string, freedBytes: string) =>
    `Deleted ${deleted} of ${jobs(total)} · ${freedBytes} freed`,
  freed: (freedBytes: string) => `${freedBytes} freed`,
  noJobsDeleted: "No jobs deleted",
  stoppedBeforeStartingNoJobs: "Stopped before starting: no jobs deleted",
  stoppedDeletedLeftRunThe: (deleted: string, left: string) =>
    `Stopped: ${deleted} deleted, ${left} left; run the cleanup again to continue`,
  jobNotDeleted: "job not deleted",
  jobsNotDeleted: "jobs not deleted",
  becauseOfAnUnexpectedError: (errors: string) => `${errors} because of an unexpected error`,
  n1JobSkippedInUse:
    "1 job skipped: in use, resumed, already deleted elsewhere, or no longer matching the criteria (for " +
    "example because a star or tag was added in the meantime)",
  jobsSkippedInUseResumed: (n: string) =>
    `${n} jobs skipped: in use, resumed, already deleted elsewhere, or no longer matching the criteria (for ` +
    `example because a star or tag was added in the meantime)`,
  n1FolderNotCompletelyRemoved:
    "1 folder not completely removed (files in use?): close the programs using it and press \"Clean temporary " +
    "files\" in Settings",
  foldersNotCompletelyRemovedFiles: (n: string) =>
    `${n} folders not completely removed (files in use?): close the programs using them and press "Clean ` +
    `temporary files" in Settings`,
  jobCancelIt: "job: cancel it",
  jobsCancelThem: "jobs: cancel them",
  theProjectHasQueuedOr: (n: string, note: string) =>
    `The project has ${n} queued or running ${note} from the Jobs page before deleting it.`,
  jobsFreed: (n: string, freed: string) => ` (${jobs(n)}, ${freed} freed)`,
  projectDeleted: (name: string, note: string) => `Project "${name}" deleted${note}.`,
  anEmptyOneWasCreated: (name: string) => ` An empty one, "${name}", was created: MakPhi needs at least one.`,
  theProjectWasPartlyEmptied: (deleted: string, message: string) =>
    `The project was partly emptied (${jobs(deleted)} deleted), but not deleted: ${message}`,
  itIsNotKnownWhether: (clause: string) => `It is not known whether the project was deleted: ${clause}.`,
  theProjectWasPartlyEmptiedJobs: (deleted: string, freedBytes: string) =>
    `The project was partly emptied: ${jobs(deleted)} deleted (${freedBytes} freed)`,
  allTheJobsOfThe: (deleted: string, freedBytes: string) =>
    `All the jobs of the project were deleted (${jobs(deleted)}, ${freedBytes} freed)`,
  theProjectHasNoMore: "The project has no more jobs to delete",
  butYouStoppedBeforeThe: (head: string) =>
    `${head}, but you stopped before the deletion: the project, its sequences, and its documents remain. Try ` +
    `again to complete the deletion.`,
  noJobsOfTheProject: "No jobs of the project were deleted",
  jobSkippedInUseResumed: "job skipped (in use, resumed, or already deleted elsewhere)",
  jobsSkippedInUseResumedOr: "jobs skipped (in use, resumed, or already deleted elsewhere)",
  thenAnError: (clause: string) => `then an error: ${clause}`,
  noProgressInTheLast: "no progress in the last calls",
  tooManyCallsWithoutFinishing: "too many calls without finishing",
  stoppedBeforeTheEnd: "stopped before the end",
  theProjectRemainsTryAgain: (head: string, why: string) =>
    `${head}; ${why}. The project remains: try again to complete the deletion.`,
  and: " and ",
  jobsAndSpace: (jobs: number, count: string, size: string) => `${count} ${jobs === 1 ? "job" : "jobs"}, ${size}`,
  theCleanupWasInterruptedBy: (error: string, count: string, freed: string) =>
    `The cleanup was interrupted by an error: ${error}. Deleted so far: ${count}, ${freed}`,
  deletedJobs: (jobs: number, count: string, freed: string) => `Deleted ${count} ${jobs === 1 ? "job" : "jobs"}, ${freed}`,
};
