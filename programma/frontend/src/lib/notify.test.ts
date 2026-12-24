import { describe, expect, it } from "vitest";
import type { NotifyStatus } from "../api/types";
import { isEmail, notifySummary } from "./notify";

const base: NotifyStatus = { host: "smtp.example.org", port: 587, security: "starttls", user: "u", sender: "makphi@example.org", public_url: "", password_set: true, configured: true, source: "file", error: null, file: "licenses/posta.env" };

describe("notify", () => {
  it("riconosce gli indirizzi come il server", () => {
    expect(isEmail("utente@example.org")).toBe(true);
    expect(isEmail(" utente@example.org ")).toBe(true);
    for (const bad of ["", "utente", "utente@example", "a b@example.org", "a@b.it\nBcc: x@y.z", "a,b@example.org"]) expect(isEmail(bad)).toBe(false);
  });
  it("riassume lo stato del server di posta", () => {
    expect(notifySummary(base)).toBe("Mail server smtp.example.org:587, sender makphi@example.org.");
    expect(notifySummary({ ...base, configured: false, source: "none" })).toMatch(/licenses\/posta\.env of the data folder/);
    expect(notifySummary({ ...base, configured: false, error: "Configurazione della posta non valida: Porta: troppo lungo." })).toMatch(/^Email notice not available: Configurazione/);
    expect(notifySummary(null)).toMatch(/not read/);
  });
});
