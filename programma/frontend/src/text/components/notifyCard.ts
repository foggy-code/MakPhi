/** Testi rivolti all'utente di src/components/NotifyCard.tsx. */
export const NOTIFY_CARD = {
  testEmailSentToCheck: (to: string) => `Test email sent to ${to}: check the mailbox (spam too)`,
  emailNotices: "Email notices",
  ready: "ready",
  notConfigured: "not configured",
  atTheEndOfA:
    "At the end of a pipeline with \"Notify me by email\" MakPhi sends a message with the outcome, duration, " +
    "and number of processed items. It contains no results, sequences, sequence names, or files.",
  theMailServerIsNot: "The mail server is not set from here: it is configured by whoever runs MakPhi, by copying",
  toTheDataFolderAs: "to the data folder as",
  andFillingItInOn:
    "and filling it in (on the server, alternatively, the MAKPHI_SMTP_* variables in server.env). The " +
    "changes apply immediately: then press \"Read again\".",
  smtpServer: "SMTP server",
  security: "Security",
  sender: "Sender",
  signIn: "Sign-in",
  passwordSet: ", password set",
  withoutAPassword: ", without a password",
  user: (user: string, note: string) => `user ${user}${note}`,
  withoutSignIn: "without sign-in",
  linkInTheMessage: "Link in the message",
  none: "none",
  configuration: "Configuration",
  testEmailTo: "Test email to",
  nameExampleOrg: "name@example.org",
  sendATestEmail: "Send a test email",
  readAgain: "Read again",
  whatLeavesTheComputer: "What leaves the computer",
  onlyTheNoticeMessageTo:
    "Only the notice message, to the configured mail server: title of the pipeline, outcome (completed, " +
    "failed, or cancelled), times, duration, and number of items per status, plus the reason for the error " +
    "if any and the link to the job. The password stays in the configuration file and is never shown or " +
    "exported.",
};
