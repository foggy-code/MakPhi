import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { api, notifyAuthRequired } from "../api/client";
import type { SystemInfo } from "../api/types";
import { useProject, useToast } from "../lib/context";
import { SYSTEM_CHANGED, useJobsFeed, useVisibleInterval } from "../lib/hooks";
import { isMacPlatform, NAV_SHORTCUTS, PENDING_MS, shortcutFor } from "../lib/shortcuts";
import { THEME_OPTIONS, useThemePreference } from "../lib/theme";
import { LAYOUT } from "../text";
import { GlobalSearch } from "./GlobalSearch";
import { Icon } from "./Icon";
import { ProjectsDialog } from "./ProjectsDialog";
import { ShortcutsHelp } from "./ShortcutsHelp";
import { Confirm, Modal } from "./ui";
import "../styles/shell.css";

const MAC = typeof navigator !== "undefined" && isMacPlatform(navigator);

/**
 * Scorciatoie globali (lib/shortcuts.ts): ricerca, pannello "?", `g` + lettera per le pagine. Un tasto gestito qui non
 * arriva alla pagina; mentre si scrive in un campo valgono solo Ctrl+K / ⌘K. Con il 3D a schermo intero (API Fullscreen o
 * ripiego CSS) nessuna: le finestre si aprirebbero sotto il visualizzatore, invisibili ma con il focus.
 */
function useGlobalShortcuts(handlers: { search: () => void; help: () => void; navigate: (path: string) => void }) {
  const saved = useRef(handlers);
  saved.current = handlers;
  useEffect(() => {
    let pendingUntil = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (document.fullscreenElement || document.querySelector(".viewer3d.fullscreen")) return;
      const action = shortcutFor(e as unknown as Parameters<typeof shortcutFor>[0], {
        pending: Date.now() < pendingUntil,
        dialogOpen: !!document.querySelector('[role="dialog"]'),
        mac: MAC,
      });
      pendingUntil = 0;
      if (!action) return;
      e.preventDefault();
      if (action.type === "pending") pendingUntil = Date.now() + PENDING_MS;
      else if (action.type === "search") saved.current.search();
      else if (action.type === "help") saved.current.help();
      else saved.current.navigate(action.path);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

const NAV: { section: string; items: { to: string; label: string; icon: string }[] }[] = [
  { section: "", items: [{ to: "/", label: LAYOUT.overview, icon: "home" }] },
  {
    section: LAYOUT.sectionWorkflow,
    items: [
      { to: "/wizard", label: LAYOUT.guidedModel, icon: "wand" },
      { to: "/sequences", label: LAYOUT.sequences, icon: "dna" },
      { to: "/search", label: LAYOUT.templateSearch, icon: "search" },
      { to: "/templates", label: LAYOUT.templateLibrary, icon: "library" },
      { to: "/alignment", label: LAYOUT.alignments, icon: "align" },
      { to: "/pir", label: LAYOUT.pirEditor, icon: "file" },
      { to: "/modeling", label: LAYOUT.modeling, icon: "cube" },
      { to: "/quality", label: LAYOUT.quality, icon: "shield" },
      { to: "/compare", label: LAYOUT.comparison, icon: "compare" },
    ],
  },
  {
    section: LAYOUT.sectionAutomation,
    items: [
      { to: "/pipeline", label: LAYOUT.batchPipeline, icon: "layers" },
      { to: "/jobs", label: LAYOUT.jobs, icon: "activity" },
    ],
  },
  { section: LAYOUT.sectionSystem, items: [{ to: "/settings", label: LAYOUT.settings, icon: "settings" }] },
];

/** Lettera della scorciatoia `g` + lettera di ogni pagina, mostrata al passaggio del mouse. */
const NAV_KEY = new Map(NAV_SHORTCUTS.map((n) => [n.path, n.key]));

/** Stato di MODELLER in fondo alla barra laterale: pronto (con i job paralleli), licenza mancante, in verifica. */
function SystemStatus({ info, active }: { info: SystemInfo | null; active: number }) {
  const ready = !!info?.modeller.available;
  const color = !info ? "var(--muted)" : ready ? "var(--ok)" : "var(--err)";
  return (
    <div className="shell-status" title={info?.modeller.python ?? undefined}>
      <span className="dot" style={{ color }} />
      <b>MODELLER {ready ? info?.modeller.version : ""}</b>
      {info && !ready && <Link className="btn btn-sm btn-ghost" to="/settings?tab=licenses">{LAYOUT.license}</Link>}
      <span className="small">
        {!info ? LAYOUT.checking : ready ? LAYOUT.parallelJobs(info.workers, active) : LAYOUT.unavailableLicense}
      </span>
    </div>
  );
}

export function Layout() {
  const { projects, projectId, select, create } = useProject();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { pref: themePref, setPref: setThemePref } = useThemePreference();
  const [active, setActive] = useState(0);
  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [newProject, setNewProject] = useState<string | null>(null);
  const [askShutdown, setAskShutdown] = useState(false);
  const [askLogoutAll, setAskLogoutAll] = useState(false);
  const [offline, setOffline] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  // schermi stretti: la barra laterale è un pannello sopra la pagina, aperto dal pulsante del menu nella barra in alto
  const [navOpen, setNavOpen] = useState(false);
  useEffect(() => {
    setNavOpen(false); // cambiando pagina (anche con le scorciatoie) il pannello si chiude
  }, [location.pathname, location.search]);
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) setNavOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navOpen]);
  useGlobalShortcuts({
    search: () => setSearchOpen((open) => !open), // Ctrl+K a ricerca aperta la chiude
    help: () => setHelpOpen(true),
    navigate: (path) => navigate(path),
  });

  useEffect(() => {
    const load = () => api.systemInfo().then(setInfo).catch(() => undefined);
    load();
    // le Impostazioni segnalano i cambi di licenza o configurazione (es. chiave MODELLER inserita)
    window.addEventListener(SYSTEM_CHANGED, load);
    return () => window.removeEventListener(SYSTEM_CHANGED, load);
  }, []);

  // contatore dei job attivi dal flusso dell'elenco; se il flusso cade, polling (che segnala anche il server fermo),
  // fermo con la scheda nascosta e ripreso subito al ritorno
  const live = useJobsFeed((type, data) => {
    const count = (data as { active?: unknown } | null)?.active;
    if ((type === "ready" || type === "active") && typeof count === "number") {
      setActive(count);
      setOffline(false);
    }
  });
  useVisibleInterval(() => {
    api
      .jobs({ status: "queued,running,cancelling", limit: 100 })
      .then((j) => {
        setActive(j.length);
        setOffline(false);
      })
      .catch(() => setOffline(true));
  }, live ? null : 3000);

  return (
    <div className={navOpen ? "app nav-open" : "app"}>
      <aside className="sidebar" id="sidebar">
        <div className="brand">
          <span className="shell-mark"><img src="/favicon.svg" alt="" /></span>
          <div>
            <b>MakPhi<span className="shell-version">v{info?.version ?? "4"}</span></b>
            <small>{LAYOUT.tagline}</small>
          </div>
          <button type="button" className="btn btn-ghost btn-icon nav-close" onClick={() => setNavOpen(false)} aria-label={LAYOUT.closeMenu} title={LAYOUT.closeMenuHint}>
            <Icon name="x" size={16} />
          </button>
        </div>
        <nav className="nav" aria-label={LAYOUT.pagesNav}>
          {NAV.map((group) => (
            <div key={group.section || "root"}>
              {group.section && <div className="nav-section">{group.section}</div>}
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.to === "/"} onClick={() => setNavOpen(false)}>
                  <Icon name={item.icon} />
                  {item.label}
                  {item.to === "/jobs" && active > 0 && <span className="count" title={LAYOUT.activeJobs(active)}>{active}</span>}
                  {NAV_KEY.has(item.to) && <kbd className="shell-key" aria-hidden="true">g {NAV_KEY.get(item.to)}</kbd>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <SystemStatus info={info} active={active} />
          <div className="segmented theme-switch" role="radiogroup" aria-label={LAYOUT.theme}>
            {THEME_OPTIONS.map((o) => (
              <button key={o.value} type="button" role="radio" aria-checked={themePref === o.value} className={themePref === o.value ? "on" : ""}
                title={o.hint} onClick={() => setThemePref(o.value)}>
                <Icon name={o.icon} size={13} /> {o.label}
              </button>
            ))}
          </div>
          <div className="shell-foot-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHelpOpen(true)} title={LAYOUT.keysHint}>
              <Icon name="keyboard" size={14} /> {LAYOUT.keys}
            </button>
            {info?.runtime?.auth && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => api.logout().finally(() => window.location.reload())} title={LAYOUT.signOutHint}>
                <Icon name="x" size={14} /> {LAYOUT.signOut}
              </button>
            )}
            {info?.runtime?.auth && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskLogoutAll(true)}
                title={LAYOUT.signOutEverywhereHint}>
                <Icon name="shield" size={14} /> {LAYOUT.signOutEverywhere}
              </button>
            )}
            {info?.runtime?.allow_shutdown !== false && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAskShutdown(true)} title={LAYOUT.quitHint}>
                <Icon name="power" size={14} /> {LAYOUT.quit}
              </button>
            )}
          </div>
        </div>
      </aside>
      {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} />}
      <div className="main">
        <header className="topbar">
          <button type="button" className="btn btn-ghost btn-icon nav-toggle" onClick={() => setNavOpen((open) => !open)} aria-label={LAYOUT.menu}
            aria-expanded={navOpen} aria-controls="sidebar" title={LAYOUT.menuHint}>
            <Icon name="menu" />
          </button>
          <div className="shell-project" role="group" aria-label={LAYOUT.project}>
            <Icon name="folder" />
            <select className="input" value={projectId ?? ""} onChange={(e) => select(e.target.value)} aria-label={LAYOUT.activeProject}>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-sm" onClick={() => setNewProject("")} title={LAYOUT.newProjectHint}>
              <Icon name="plus" size={14} /> <span className="shell-label">{LAYOUT.newProjectShort}</span>
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setProjectsOpen(true)} title={LAYOUT.projectsHint}>
              <Icon name="star" size={14} /> <span className="shell-label">{LAYOUT.projects}</span>
            </button>
          </div>
          <button type="button" className="search-trigger" onClick={() => setSearchOpen(true)} title={LAYOUT.globalSearch}>
            <Icon name="search" size={14} />
            <span>{LAYOUT.searchPlaceholder}</span>
            <kbd>{MAC ? "⌘" : "Ctrl"} K</kbd>
          </button>
          <div className="spacer" />
          {offline && <span className="badge badge-err"><Icon name="alert" size={12} /> {LAYOUT.serverUnreachable}</span>}
          {active > 0 && (
            <button type="button" className="btn btn-sm shell-jobs" onClick={() => navigate("/jobs")} title={LAYOUT.openJobList}>
              <span className="spinner" style={{ width: 12, height: 12 }} aria-hidden="true" /> {LAYOUT.activeJobs(active)}
            </button>
          )}
          <a className="btn btn-ghost btn-sm" href="/docs" target="_blank" rel="noreferrer" title={LAYOUT.apiDocs}>
            API <Icon name="external" size={13} />
          </a>
        </header>
        {info && !info.modeller.available && (
          <div className="banner">
            <Icon name="alert" size={15} />
            {info.runtime?.container
              ? LAYOUT.modellerNeedsKey
              : LAYOUT.modellerUnavailable}
            <div className="spacer" />
            <button type="button" className="btn btn-sm btn-primary" onClick={() => navigate("/settings?tab=licenses")}>
              {LAYOUT.enterLicense}
            </button>
          </div>
        )}
        <main className="content">
          <Outlet />
        </main>
      </div>

      {newProject !== null && (
        <Modal
          title={LAYOUT.newProjectTitle}
          onClose={() => setNewProject(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setNewProject(null)}>{LAYOUT.cancel}</button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!newProject.trim()}
                onClick={() =>
                  create(newProject.trim())
                    .then(() => {
                      toast.push(LAYOUT.projectCreated);
                      setNewProject(null);
                    })
                    .catch(toast.error)
                }
              >
                {LAYOUT.create}
              </button>
            </>
          }
        >
          <label className="field">
            {LAYOUT.projectName}
            <input className="input" autoFocus value={newProject} onChange={(e) => setNewProject(e.target.value)} placeholder={LAYOUT.projectNamePlaceholder} />
          </label>
        </Modal>
      )}
      {searchOpen && <GlobalSearch onClose={() => setSearchOpen(false)} />}
      {helpOpen && <ShortcutsHelp mac={MAC} onClose={() => setHelpOpen(false)} />}
      {projectsOpen && <ProjectsDialog onClose={() => setProjectsOpen(false)} />}
      {askLogoutAll && (
        <Confirm
          text={LAYOUT.signOutEverywhereText}
          confirmLabel={LAYOUT.signOutEverywhereConfirm}
          onCancel={() => setAskLogoutAll(false)}
          onConfirm={() => {
            setAskLogoutAll(false);
            api.logoutAll()
              .then(() => {
                toast.push(LAYOUT.signedOutEverywhere, "info");
                notifyAuthRequired(); // schermata di accesso (il cookie di questa scheda è già stato cancellato)
              })
              .catch(toast.error);
          }}
        />
      )}
      {askShutdown && (
        <Confirm
          text={active > 0 ? LAYOUT.shutDownWithJobs(active) : LAYOUT.shutDownText}
          confirmLabel={LAYOUT.shutDown}
          onCancel={() => setAskShutdown(false)}
          onConfirm={() => {
            setAskShutdown(false);
            api.shutdown().then(() => toast.push(LAYOUT.shuttingDown, "info")).catch(toast.error);
          }}
        />
      )}
    </div>
  );
}
