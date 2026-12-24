/** Testi rivolti all'utente, raccolti per area.
 *
 * Un modulo per area (`layout.ts`, poi uno per ogni pagina e gruppo di componenti); qui si riesportano, così un
 * componente importa da `../text` senza sapere in quale file sta la sua area.
 *
 * Regola: nessun testo che l'utente legge sta scritto dentro un componente. Il controllo
 * `programma/scripts/controlla_lingua.py` sorveglia sia questi moduli sia i componenti.
 */

export { LAYOUT } from "./layout";
