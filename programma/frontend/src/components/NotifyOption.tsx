// Pagina Pipeline: «Avvisami per email alla fine», con l'indirizzo (predefinito: l'email di contatto delle Impostazioni).
// Senza server di posta la casella è spenta e la nota dice chi lo configura (file o server.env, mai l'interfaccia).
import type { NotifyStatus } from "../api/types";
import { isEmail, notifySummary } from "../lib/notify";
import { NOTIFY_OPTION as T } from "../text/components/common";

export function NotifyOption({ status, enabled, email, onEnabled, onEmail, afterQmean = false }: {
  status: NotifyStatus | null;
  enabled: boolean;
  email: string;
  onEnabled: (on: boolean) => void;
  onEmail: (email: string) => void;
  /** con QMEAN automatico l'avviso parte quando sono finiti anche i QMEAN */
  afterQmean?: boolean;
}) {
  const ready = !!status?.configured;
  const bad = enabled && ready && !isEmail(email);
  return (
    <div className="stack-sm">
      <label className="check">
        <input type="checkbox" checked={enabled && ready} disabled={!ready} onChange={(e) => onEnabled(e.target.checked)} />
        {T.notifyMeByEmailAt(afterQmean ? T.afterTheQmeanComputations : "")}
      </label>
      {enabled && ready && (
        <input className={`input${bad ? " invalid" : ""}`} type="email" value={email} maxLength={254} placeholder={T.nameExampleOrg} aria-label={T.addressForTheNotice}
          aria-invalid={bad || undefined} onChange={(e) => onEmail(e.target.value)} />
      )}
      {bad && <span className="small text-err">{T.invalidEmailAddress}</span>}
      {!ready && (
        <span className="small text-2">
          {notifySummary(status)}
        </span>
      )}
    </div>
  );
}
