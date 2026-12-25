/** Testi rivolti all'utente, raccolti per area.
 *
 * Un modulo per area: `layout.ts` per il guscio, `pages/<pagina>.ts`, `components/<componente>.ts` e `lib/<modulo>.ts`
 * per il resto. Ogni file importa il modulo della propria area (`import { QUALITY as T } from "../text/pages/quality"`);
 * qui si riesporta solo `LAYOUT`, che serve anche ai test del guscio.
 *
 * Regola: nessun testo che l'utente legge sta scritto dentro un componente. Il controllo
 * `programma/scripts/controlla_lingua.py` sorveglia sia questi moduli sia i componenti.
 */

export { LAYOUT } from "./layout";
