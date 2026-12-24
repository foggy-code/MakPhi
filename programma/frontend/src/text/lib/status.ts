/** Testi rivolti all'utente di src/lib/status.ts. */
export const STATUS = {
  connectTheDiskWithUniClust30:
    "Connect the disk with UniClust30/UniRef30 and start (or restart) MakPhi with the launcher.",
  hHblitsIsSlowFromThe:
    " HHblits is slow from the shared disk: copy the indexes to this computer (Settings → Databases).",
  computeQmeanSwissModel: "Compute QMEAN (SWISS-MODEL)",
  theModelIsSentTo: "The model is sent to the SWISS-MODEL servers.",
  qmeanOnSwissModelNot: "QMEAN on SWISS-MODEL not allowed",
  allowSendingToSwissModel: "Allow sending to SWISS-MODEL and enter your email in Settings.",
  ifTheLocalComputationFails: " If the local computation fails, SWISS-MODEL is used.",
  dockerMemoryAtTheLimit:
    " Docker memory at the limit: the computation can take hours (details in Settings → Databases).",
  computeQmeanLocalUniClust30: "Compute QMEAN (local, UniClust30)",
  theModelDoesNotLeave: (extra: string, slow: string) => `The model does not leave the computer.${extra}${slow}`,
  computeQmeanSwissModelFallback: "Compute QMEAN (SWISS-MODEL, fallback)",
  fallbackActiveTheModelIs: (reason: string) => `${reason} Fallback active: the model is sent to SWISS-MODEL.`,
  localQmeanNotAvailable: "Local QMEAN not available",
  youCanUseTheFallback: (reason: string) => `${reason} You can use the fallback to SWISS-MODEL.`,
  alternativelyAllowSwissModelWith: (reason: string) =>
    `${reason} Alternatively, allow SWISS-MODEL (with your email) in Settings.`,
  sufficientAccordingToTheQmean: (have: string) =>
    `${have}: sufficient according to the QMEAN service, which measures the real size of the indexes.`,
  measuredValue: "measured value",
  estimateFromTheDatabaseSize: "estimate from the database size",
  aboutRequired: (have: string, gb: string, basis: string) => `${have}; about ${gb} required (${basis})`,
  notEnough: (note: string) => `${note}: not enough.`,
  enoughToStartButAt: (note: string) => `${note}: enough to start, but at the limit according to the QMEAN service.`,
  sufficientTheContainerSeesSlightly: (note: string) =>
    `${note}: sufficient (the container sees slightly less than the memory assigned to Docker).`,
  sufficient: (note: string) => `${note}: sufficient.`,
  theModellerLicenseKeyIs: "The MODELLER license key is missing: without it modeling does not start.",
  proSATheMacAddressOf:
    "ProSA: the MAC address of the container does not match the one in the license. Restart MakPhi with the " +
    "launcher to apply it.",
  failed: "failed",
  ofSequencesFinished: (done: number, total: number) => `${done} of ${total} sequences finished`,
  retryTheFailedOnes: "Retry the failed ones",
  reprocessesTheFailedSequencesThe: "Reprocesses the failed sequences; the completed ones stay as they are",
  toRetry: (head: string, failed: string) => `${head} · ${failed} to retry.`,
  resume: "Resume",
  reprocessesTheUnfinishedSequencesThe: "Reprocesses the unfinished sequences; the completed ones stay as they are",
  toResume: (head: string, incomplete: number, note: string) => `${head} · ${incomplete} to resume${note}.`,
  dockerMemory: (size: string) => `Docker memory: ${size}`,
  modellerRejectsTheCurrentKey: (message: string) => `MODELLER rejects the current key${message}.`,
};
