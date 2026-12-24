import { api } from "../api/client";
import { useAsync, useInterval } from "../lib/hooks";
import { plural } from "../lib/format";
import { Icon } from "./Icon";
import { AUTO_QMEAN_NOTICE as T } from "../text/components/common";

const WORD: Record<string, [string, string]> = {
  completed: [T.completed, T.completed],
  failed: [T.failed, T.failed],
  cancelled: [T.cancelled, T.cancelled],
};

/** Esito dei QMEAN finiti, per stato: "28 completati, 1 fallito". */
export function autoQmeanDetail(counts: Record<string, number>): string {
  return Object.entries(WORD)
    .filter(([status]) => counts[status])
    .map(([status, [one, many]]) => `${counts[status]} ${counts[status] === 1 ? one : many}`)
    .join(", ");
}

/**
 * QMEAN automatico di una modellazione o pipeline completata: finché ci sono QMEAN da accodare, in coda o in corso,
 * avvisa che quanto si scarica ora (`what`, con l'articolo: "Lo ZIP", "Il report") non li contiene ancora; poi dice
 * quanti sono finiti.
 * Niente se il job non ha chiesto QMEAN automatico.
 */
export function AutoQmeanNotice({ jobId, completed, what }: { jobId: string; completed: boolean; what: string }) {
  const { data, reload } = useAsync(() => (completed ? api.autoQmean(jobId) : Promise.resolve(null)), [jobId, completed]);
  useInterval(reload, data?.pending ? 4000 : null);
  if (!data?.requested) return null;
  if (data.pending) {
    return (
      <div className="inline-notice" role="status">
        <Icon name="activity" size={15} />
        <span>
          {T.automaticQmeanRunningDownloadedNow(data.total ? T.ofFinished(data.done, plural(data.total, T.computation, T.computations)) : T.computationsBeingPrepared, what)}
        </span>
      </div>
    );
  }
  if (!data.total) return null;
  return (
    <p className="small text-2">
      {T.automaticQmeanFinishedDownloadedNow(plural(data.total, T.computation, T.computations), autoQmeanDetail(data.counts), what)}
    </p>
  );
}
