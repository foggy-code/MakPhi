// Avviso per email alla fine delle pipeline: controlli e testi usati da Impostazioni e pagina Pipeline.
import type { NotifyStatus } from "../api/types";
import { NOTIFY as T } from "../text/lib/common";

/** Stessa regola del server (services/notify.EMAIL_RE): niente spazi né separatori, dominio con estensione. */
const EMAIL_RE = /^[^@\s<>,;"']{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,63}$/;

export function isEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export const SECURITY_LABEL: Record<NotifyStatus["security"], string> = {
  starttls: "STARTTLS",
  ssl: "SSL/TLS",
  none: T.none,
};

export const SOURCE_LABEL: Record<NotifyStatus["source"], string> = {
  env: T.makphiSmtpVariablesServerEnv,
  file: T.licensesPostaEnvFileIn,
  none: T.noConfiguration,
};

/** Riga di stato del server di posta (scheda Impostazioni e nota della pagina Pipeline). */
export function notifySummary(s: NotifyStatus | null | undefined): string {
  if (!s) return T.mailConfigurationNotRead;
  if (s.error) return T.emailNoticeNotAvailable(s.error);
  if (!s.configured) {
    return T.emailNoticeNotAvailableThe(s.file);
  }
  return T.mailServerSender(s.host, s.port, s.sender);
}
