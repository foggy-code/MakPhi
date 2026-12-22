# MakPhi

Suite di modellazione di proteine per omologia: backend Python (FastAPI), interfaccia React + TypeScript, programmi
scientifici esterni, tutto in Docker. Codice, commenti, messaggi e documentazione sono in italiano.

## Comandi

Dalla cartella principale, in Bash (su Windows: Git Bash).

| Scopo | Comando |
|---|---|
| Avvio per lo sviluppo | `docker compose -f programma/launcher/compose.yml --env-file .env.locale up` (porta 8765) |
| Tutti i test e i controlli | `programma/scripts/test.sh` (circa 15 minuti per il solo backend) |
| Alcuni test del backend | `programma/scripts/test.sh backend -k pipeline -x` |
| Solo ruff | `programma/scripts/test.sh lint` |
| Frontend: eslint, tipi, vitest | `programma/scripts/test.sh frontend` (senza Docker) |
| Frontend con ricarica automatica | `npm --prefix programma/frontend run dev` (porta 5173) |
| Versione | `bash programma/scripts/versione.sh` controlla, `bash programma/scripts/versione.sh X.Y.Z` cambia |

- Il backend si prova nell'immagine locale `makphi:<versione>`: se manca, `docker compose -f programma/launcher/compose.yml build`.
- Da un worktree indica la cartella dati con `MAKPHI_DATA_PATH`. Senza chiave di MODELLER i suoi test si saltano.

## Mappa

- `programma/backend/makphi/`
  - `api/`: rotte REST
  - `services/`: casi d'uso (modellazione, pipeline, QMEAN, esportazioni)
  - `engines/`: chiamate ai programmi esterni
  - `domain/`: logica scientifica pura, senza job, database o rete (da `core/` solo `AppError`)
  - `core/`: job, database SQLite, budget di CPU, cache, sicurezza
- `programma/backend/tests/`: pytest; `programma/frontend/src/`: interfaccia, con i test accanto ai file
- `programma/docker/`, `programma/launcher/`: immagini, `compose.yml`, avviatori
- `programma/docs/ARCHITETTURA.md`: riferimento tecnico, oltre 5000 righe. Cerca la sezione, non leggerlo intero.
- `Guida/`: manuale per chi usa il programma

## Vincoli

- Nessuna regressione dei valori scientifici di riferimento nei test.
- I processi esterni si avviano con `JobContext.run`, che li fa passare dal budget di CPU.
- Uno strumento facoltativo che manca dà un messaggio chiaro e non blocca il resto.
- Nessun invio di sequenze o strutture a servizi remoti senza consenso esplicito dell'utente.
- `data/`, `.env.locale`, `server.env` e le chiavi di licenza non entrano mai nel repository.

## Prima di consegnare

- Test e controlli dell'area toccata; per il backend anche `programma/scripts/test.sh lint`.
- Se cambia il comportamento: versione con `versione.sh`, voce in `CHANGELOG.md`, `ARCHITETTURA.md` e, se riguarda l'utente, `Guida/`.
