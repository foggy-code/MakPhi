import { gridHelp, shortcutHelp } from "../lib/shortcuts";
import { Modal } from "./ui";
import { SHORTCUTS_HELP as T } from "../text/components/common";

type Row = { keys: string[]; label: string };

function Keys({ row }: { row: Row }) {
  return (
    <>
      {row.keys.map((k, i) => (
        <span key={k}>
          {i > 0 && <span className="text-2">{row.keys[0] === "g" ? T.then : " · "}</span>}
          <kbd>{k}</kbd>
        </span>
      ))}
    </>
  );
}

function Group({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <div className="stack-sm">
      <h4>{title}</h4>
      <div className="table-wrap">
        <table className="table shortcuts">
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <td className="nowrap" style={{ width: 150 }}><Keys row={row} /></td>
                <td>{row.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Pannello "?" con le scorciatoie da tastiera (lib/shortcuts.ts): generali e `g` + lettera per le pagine. */
export function ShortcutsHelp({ mac, onClose }: { mac: boolean; onClose: () => void }) {
  const rows = shortcutHelp(mac);
  return (
    <Modal title={T.keyboardShortcuts} onClose={onClose}>
      <div className="stack">
        <Group title={T.general} rows={rows.filter((r) => r.keys[0] !== "g")} />
        <Group title={T.goToAPage} rows={rows.filter((r) => r.keys[0] === "g")} />
        <Group title={T.alignmentGridPirEditorAlignments} rows={gridHelp(mac)} />
        <p className="small text-2">
          {T.whileYouTypeInA(mac ? "⌘" : "Ctrl")}
        </p>
      </div>
    </Modal>
  );
}
