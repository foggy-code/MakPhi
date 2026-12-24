# MakPhi diventa un programma inglese

Documento di progetto · 2026-12-24 · stato: da approvare

## Intento e perché

MakPhi deve diventare uno strumento usabile da altri — ricercatori e studenti — e non più soltanto dal suo autore
(decisione del 2026-12-24, registrata nel vault). La lingua è la prima barriera: un programma i cui messaggi d'errore,
etichette e guida sono in italiano non viene adottato fuori dall'Italia, qualunque cosa sappia fare.

Questo progetto fa **una** cosa: trasforma MakPhi in un programma inglese. Una lingua sola, non due.

La ragione per farlo **adesso** e non dopo le altre funzioni è che ogni schermata, messaggio e pagina di guida aggiunti
prima della conversione va poi convertito. Fatto per primo, tutto ciò che viene dopo nasce già in inglese e non si paga
due volte. L'obiezione contraria — «ogni funzione nuova aggiunge stringhe da tradurre, quindi traduci alla fine» — vale
solo se il programma deve parlare **due** lingue contemporaneamente, perché allora il costo è la sincronizzazione
perpetua fra cataloghi. Con una lingua sola non c'è niente da sincronizzare e l'ordine si inverte.

## Obiettivi

1. Ogni testo che un utente vede è in inglese: interfaccia, messaggi d'errore, etichette dei grafici, intestazioni dei
   CSV, report, descrizioni dell'API, `README.md`, `Guida/`, **il testo delle email di fine pipeline**
   (`services/notify.py`, oggetto e corpo), **i messaggi dell'autodiagnosi** (`services/selftest.py`) e delle
   informazioni di sistema, e **i messaggi degli avviatori** (`programma/launcher/makphi.sh` 13 righe,
   `makphi.ps1` 11: sono la prima cosa che un utente legge, prima ancora dell'interfaccia). Il criterio è: se un utente
   lo legge, è in inglese, anche quando non è una schermata.
2. Lo stato finale è **verificabile**, non dichiarato: un controllo automatico che fallisce se ricompare testo italiano
   rivolto all'utente.
3. La porta resta aperta a una seconda lingua in futuro senza rifare il lavoro, ma **non** si costruisce adesso
   l'infrastruttura per averne due.

## Non obiettivi

- Nessuna libreria di internazionalizzazione, nessun catalogo, nessun selettore di lingua. Servirebbero per due lingue;
  qui la lingua è una.
- Non si traducono i **commenti del codice**, che restano in italiano (vedi «Decisioni già prese»).
- Non si traducono il vault, `CLAUDE.md`, il `CHANGELOG.md` storico, la tesi e il report Word.
- Nessuna funzione nuova, nessun cambio di comportamento scientifico.

## Anti-obiettivi

Cose che renderebbero questo progetto un fallimento anche se il testo fosse tutto inglese:

- **Una regressione dei valori scientifici.** Questo è un lavoro di testo: se cambia un numero, è un errore.
- **Un inglese tradotto male.** I messaggi di MakPhi sono precisi e citano la letteratura. Un inglese approssimativo su
  un programma scientifico fa più danno dell'italiano, perché l'italiano almeno non pretende di essere letto da tutti.
- **Perdere la precisione dei messaggi preventivi.** `domain/preflight.py` spiega all'utente perché qualcosa non si può
  fare. Un messaggio accorciato in traduzione toglie allo strumento la sua parte più utile.
- **Un lavoro a metà che resta a metà**, cioè un programma mezzo inglese e mezzo italiano senza un controllo che lo
  impedisca. Peggio dello stato attuale, perché sembra tradotto.

## Vincoli

- `programma/scripts/test.sh` deve passare come prima; i valori scientifici di riferimento non cambiano.
- La versione si cambia solo con `bash programma/scripts/versione.sh X.Y.Z`; il comportamento visibile cambia, quindi
  servono voce nel `CHANGELOG.md` e aggiornamento della `Guida/`.
- `domain/` resta senza dipendenze da job, database o rete: la conversione non introduce nessun accesso a risorse.
- I codici d'errore stabili di `core/errors.py` sono la parte **pubblica** dell'API e non cambiano: si traduce il
  messaggio, mai il codice.

## Superficie, misurata il 2026-12-24

| Cosa | Quanto |
|---|---|
| Componenti React non di test | 85 file, 20 936 righe |
| Chiamate `AppError` | 349, di cui 91 con `code=` esplicito; 104 codici distinti |
| `ToolUnavailable` / `NotFound` | 31 / 28 |
| Descrizioni dell'API (`description=`) | 75 |
| `domain/labels.py` | 46 righe |
| `domain/report.py` | 2 906 righe |
| `Guida/` | 6 file, 1 446 righe; 37 riferimenti ai suoi file da rifare |
| Messaggi degli avviatori | `makphi.sh` 13, `makphi.ps1` 11 |

**Impatto sui test, verificato:** i test del backend verificano i **codici** (224 asserzioni su `error.code`) e quasi
mai il testo (15). Tradurre i messaggi del backend quindi non rompe la suite. Nel frontend invece 8 file di test cercano
il testo visibile (`getByText`, `getByRole`, `toHaveTextContent`) e vanno aggiornati insieme ai componenti.

## Approcci considerati

**1. Due lingue insieme, italiano e inglese** (con Lingui o `i18next-scanner`). Scartato. Richiede una libreria, i testi
estratti in cataloghi e la sincronizzazione a ogni modifica, per sempre; e obbligherebbe a dare un codice a tutte le 258
chiamate `AppError` oggi scoperte, perché tradurre gli errori partendo da stringhe italiane sarebbe fragile. Si paga un
costo perpetuo per un pubblico italiano che, con l'obiettivo dichiarato, non è quello di riferimento.

**2. Inglese per ultimo, dopo le altre funzioni.** Scartato, ed era la mia proposta iniziale: sbagliata. Si regge
sull'idea che le funzioni nuove aggiungano lavoro di traduzione, che è vero solo nel caso a due lingue. Con una lingua
sola rimanda senza motivo la rimozione della barriera principale, e nel frattempo ogni funzione nuova nasce in italiano
e andrà convertita comunque.

**3. Inglese adesso, lingua unica, con la porta aperta** — **scelto**. Costa come l'opzione più semplice oggi e non
preclude una seconda lingua domani, a una condizione: i testi non vanno rispersi dentro i componenti, ma raccolti in un
punto solo per area. Non è un catalogo di traduzione, è ordine: se un giorno servisse una seconda lingua, il lavoro
sarebbe collegare quei punti a una libreria, non ripercorrere 85 file.

## Decisioni già prese

Queste sono scelte mie, dichiarate qui perché l'autore possa correggerle, non cose che ha chiesto:

1. **Confine fra prodotto e officina.** Diventa inglese tutto ciò che un utente vede. Restano in italiano i commenti del
   codice, i nomi dei moduli e delle variabili, il vault, `CLAUDE.md` e le note di lavoro. Motivo: i commenti di MakPhi
   sono lunghi, scientifici e citano le fonti; convertirli è il lavoro più grosso e più rischioso di tutti, e non serve
   a nessun utente. Da riprendere solo se arrivano contributori esterni.
2. **I codici d'errore si completano in questo progetto, non in uno successivo.** Non perché servano a tradurre — con
   una lingua sola non servono — ma perché mentre si tocca ogni `AppError` il costo marginale di aggiungere `code=` è
   quasi nullo, e separato diventa un secondo passaggio su 349 punti. Resta un obiettivo secondario: se allunga troppo,
   si ferma e non blocca il resto.
3. **Il controllo automatico è parte del progetto, non un extra.** Senza, il risultato regredisce alla prima
   funzione nuova scritta in italiano per abitudine.
4. **Inglese britannico o americano: americano**, perché è quello della letteratura di settore che MakPhi cita. Scelta
   di poco conto ma meglio dichiararla che mescolarli.
5. **I messaggi già salvati nei progetti esistenti restano come sono, in italiano.** `core/db.py` conserva il testo
   degli errori in `jobs.error` e `pipeline_items.error`: sono il verbale di quello che è successo allora, e riscriverlo
   sarebbe sia rischioso sia scorretto. Conseguenza da aspettarsi, non difetto: chi riapre un progetto vecchio vede
   errori vecchi in italiano. Da dire nella `Guida/` in una riga.
6. **Numero di versione: 6.0.0.** Cambia tutto ciò che l'utente legge, in un colpo solo; i codici d'errore e l'API non
   cambiano, ma chiamarla 5.1.0 nasconderebbe il cambiamento più visibile mai fatto al programma. Da cambiare solo con
   `bash programma/scripts/versione.sh 6.0.0`. Scelta mia: correggibile.

## I file della `Guida/`: rinominati, collegamenti rifatti

**Deciso dall'autore il 2026-12-24:** i file si rinominano in inglese e tutti i collegamenti si rifanno.

Oggi sono `1 - Primo avvio.md` … `6 - Licenze.md`. I riferimenti da aggiornare sono **37**, contati nel repository:

| Dove | Quanti |
|---|---|
| `README.md` | nella tabella dei capitoli e nel testo |
| `SECURITY.md` | 2 |
| `programma/docs/ARCHITETTURA.md` | 2 con nome codificato (`%20`) |
| `programma/docker/vendor/README.md` | 1, con ancora di sezione |
| `programma/launcher/makphi.sh` | 5 dentro messaggi all'utente |
| `programma/launcher/makphi-podman.sh` | 2 dentro messaggi all'utente |
| Rimandi fra capitoli dentro `Guida/` | 13 |
| **Totale fuori da `Guida/`** | **24, in 6 file** |

Due trappole per chi esegue: alcuni collegamenti usano i **nomi codificati** (`Guida/1%20-%20Primo%20avvio.md`), quindi
una sostituzione sul nome in chiaro non li trova; e altri puntano a un'**ancora di sezione**
(`#installare-e-attivare-procheck-e-prosa`), che cambia quando cambia il titolo tradotto. Le ancore vanno rifatte
insieme ai nomi, non dopo.

**Nessun file-rimando ai vecchi nomi** (scelta mia, correggibile). Il DOI di Zenodo del 28 ottobre punta a
un'istantanea immutabile del repository, i cui collegamenti relativi continuano a risolversi al suo interno, e lo stesso
vale per chi legge il repository al tag `v5.0.1`: si romperebbero solo eventuali collegamenti scritti a mano verso i
percorsi del ramo corrente, che con due mesi di pubblicazione e nessun utente esterno sono un insieme quasi vuoto. Sei
file morti per sempre nel repository costano più di quello che proteggono.

## Cosa resta a chi esegue

- L'ordine in cui convertire le aree, e se farlo in un branch unico o in più passaggi. Suggerimento: dal basso verso
  l'alto (errori e etichette, poi componenti, poi report, poi `Guida/`), perché i test del backend reggono da soli.
- La forma del controllo automatico: come riconoscere «testo italiano rivolto all'utente» senza falsi positivi sui
  commenti. Una via è restringerlo ai punti raccolti al punto 3 delle decisioni, invece di scandire tutto il sorgente.
- Dove raccogliere i testi per area, coerentemente con la struttura attuale del frontend.
- La traduzione vera dei messaggi scientifici, che va fatta leggendo la fonte citata, non parola per parola.

## Dopo questo progetto

Questo documento copre solo la conversione. Il programma di lavoro concordato prosegue così, un progetto per volta:

1. **La porta**: dichiarare la modalità di sola analisi (funziona già oggi su file caricati, senza licenze, e non è
   scritta da nessuna parte), avvio a un comando, esempio nel repository.
2. **La fiducia**: aggiornare il server (fermo alla 4.3.1 di fine ottobre), benchmark per data, verdetto calibrato,
   comando da riga di comando per i lotti.
3. **La funzione nuova** che l'autore sceglierà fra docking e genomica, che ora non ha più una finestra obbligata:
   con una lingua sola può entrare quando conviene.
