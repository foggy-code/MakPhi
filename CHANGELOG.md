# Registro delle modifiche

Tutte le modifiche rilevanti di MakPhi, dalla più recente. Fino alla 4.4.0 il programma si chiamava BioLoom: le
sezioni di quelle versioni lasciano il nome e le variabili (`BIOLOOM_*`) com'erano. Formato ispirato a
[Keep a Changelog](https://keepachangelog.com/it/1.1.0/); numeri di versione secondo
[Semantic Versioning](https://semver.org/lang/it/).

**Procedura di rilascio.** Ogni modifica che arriva in `main` e cambia il comportamento del programma aumenta la
versione (`bash programma/scripts/versione.sh X.Y.Z`), aggiunge qui una sezione e, dopo il merge, riceve il tag
annotato `vX.Y.Z` sul commit di merge (`git tag -a vX.Y.Z -m "MakPhi X.Y.Z" <commit>`). La versione entra nella chiave
della cache dei calcoli: aumentarla invalida i risultati calcolati con il codice precedente. L'impronta del codice
(`/app/IMPRONTA`) identifica invece l'immagine esatta e finisce nel manifest, nell'ambiente di ogni job e nelle voci
della cache.

Le versioni fino a 4.2.0 sono ricostruite dalla storia git (21 ottobre 2026): prima non c'era un registro.

## [6.0.0] - 2026-12-25

**MakPhi è un programma a lingua unica inglese.** Tutto ciò che l'utente legge — interfaccia, messaggi d'errore,
report, log dei job, CSV, avviatori, manuale — è in inglese americano. Non c'è una scelta della lingua e non c'è una
libreria di traduzione: l'italiano resta solo dove serve a chi sviluppa (commenti del codice, docstring interne,
descrizioni dei test, `ARCHITETTURA.md`, `PIANO_IMPLEMENTAZIONE.md`, questo registro). Il motivo del cambio è che il
programma è pensato per ricercatori e studenti anche fuori dall'Italia.

### Da sapere prima di aggiornare
- **Gli script che chiamano gli avviatori vanno corretti:** le azioni e le opzioni della riga di comando sono in
  inglese, senza alias italiani. `avvia`→`start`, `arresta`→`stop`, `stato`→`status`, `log`→`logs`,
  `verifica`→`check`, `prepara`→`prepare`, `aggiorna`→`update`, `servizio`→`service`; `--senza-dati`→`--no-data`,
  `--senza-qmean`→`--no-qmean`, `--con-licenze`→`--with-licenses`, `--sposta-prosa`→`--move-prosa`; su Windows
  `-Azione`→`-Action`, `-Destinazione`→`-Destination`, `-SenzaDati`→`-NoData`, `-SenzaQmean`→`-NoQmean`,
  `-ConLicenze`→`-WithLicenses`, `-SpostaProsa`→`-MoveProsa`.
- **Anche i file degli avviatori cambiano nome:** `Avvia MakPhi.bat`/`.command` → `Start MakPhi.bat`/`.command`,
  `Arresta MakPhi.bat`/`.command` → `Stop MakPhi.bat`/`.command`, `avvia-makphi.sh` → `start-makphi.sh`,
  `LEGGIMI.txt` → `READ ME.txt`. I capitoli della `Guida/` hanno i titoli inglesi (`1 - Getting started.md` e
  seguenti).
- **Gli elementi degli archivi ZIP e i file dei risultati cambiano nome:** `modelli/`→`models/`,
  `qualita/`→`quality/`, `riepilogo.csv`→`summary.csv`, `metriche.csv`→`metrics.csv`,
  `migliori.csv`→`best.csv`, `parametri.json`→`parameters.json`, `LEGGIMI.txt`→`README.txt`,
  `programmi.log`→`programs.log`, `report/non_generati.txt`→`report/not_generated.txt`,
  `report_non_generati.txt`→`reports_not_generated.txt`, `RAPPORTO_RIESECUZIONE.txt`→`RERUN_REPORT.txt`.
- **Le colonne di `alascan.csv` cambiano nome** (le altre esportazioni avevano già intestazioni inglesi):
  `mutazione`→`mutation`, `classe`→`class`, `punteggio`→`score`, `delta_dope_residui_equivalenti`→
  `delta_dope_residue_equivalents`, `delta_dope_locale`→`delta_dope_local`,
  `delta_dope_fra_catene`→`delta_dope_interchain`, `rsa_selvatico`→`rsa_wild_type`,
  `struttura_secondaria`→`secondary_structure`, `interfaccia`→`interface`, `motivi`→`reasons`.
- **La ricerca globale usa `type:`** (e `in:`), non più `tipo:`: `tipo:job` adesso è testo da cercare. `#etichetta`
  resta com'era.
- **I risultati già salvati continuano a funzionare.** I valori enumerati che pilotano colori, conteggi e
  ordinamenti sono parole inglesi (`buona`→`good`, `alta`→`high`, `da controllare`→`to be checked`…), e
  `domain/legacy.py` li converte alla lettura dei risultati scritti fino alla 5.x, in un solo posto. Le **frasi**
  salvate (avvisi e log dei job vecchi) restano in italiano, perché sono il testo di quel calcolo: non si riscrivono.

### Aggiunto
- **Controllo automatico della lingua** (`programma/scripts/controlla_lingua.py`, in `test.sh lint` e nella CI): cerca
  parole funzionali italiane nel testo rivolto all'utente di frontend, backend, servizio QMEAN, avviatori, `Guida/`,
  `README.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md` e `READ ME.txt`, e fa fallire la build se l'italiano rientra. I commenti del codice, le
  docstring interne e i test non vengono guardati.
- **Test dei collegamenti** fra i documenti Markdown del repository (file e ancore): un capitolo rinominato non lascia
  più collegamenti rotti.
- **Testi del frontend raccolti per area** in `programma/frontend/src/text/`: nessuna stringa rivolta all'utente resta
  dentro un componente, così la lingua si controlla e si rivede in un posto solo.

### Cambiato
- Interfaccia, messaggi d'errore, avvisi dei controlli prima dell'avvio, report HTML, log dei job, email di avviso,
  CSV e archivi ZIP in inglese; numeri con il punto decimale, date in formato ISO, virgolette `"…"` al posto di «…».
- Avviatori (Windows, macOS, Linux, Podman) con messaggi, menu e domande in inglese.
- `Guida/` riscritta in inglese nei sei capitoli, con i collegamenti e le ancore rifatti.
- Metadati di citazione (`CITATION.cff`, `.zenodo.json`) in inglese.
- Come a ogni versione, la cache dei calcoli riparte (la versione è nella chiave).
- React 19.3.1 e font Inter 5.3.2, senza differenze visibili; fra gli strumenti di sviluppo vitest 5.1.2, Playwright
  1.66.1 e il plugin React di Vite 6.3.1.
- pytest-cov 7.1.0 in `pyproject.toml` e nell'immagine di test; nella CI setup-python 7.1.0 e setup-node 7.2.0.
- TypeScript 6.0.3 (prima 5.9.3) per il controllo dei tipi dell'interfaccia. Non la 7: typescript-eslint non la supporta
  ancora, ed ESLint non partirebbe.

### Corretto
- **Un codice esplicito a tutte le chiamate `AppError`:** 101 errori uscivano con il generico `bad_request`, che
  l'interfaccia non poteva distinguere. Ora ognuno ha il suo codice, le sottoclassi tengono quello di classe e un test
  impedisce i riusi involontari. I codici già pubblicati non cambiano: si traduce il messaggio, mai il codice.

### Sicurezza
- PDB2PQR 3.8.0 (prima 3.7.1): non richiede più docutils, che esce dall'immagine con le sue due vulnerabilità note
  (CVE-2026-144963, CVE-2026-144966). Cariche, raggi e potenziali per residuo sono identici a quelli della 3.7.1 sulle
  sei strutture confrontate (1AKE, 1CRN, 1HHO, 1UBQ, 3PTB, 4INS).
- react-router 7.18.8 (prima 7.18.4), senza le vulnerabilità GHSA-2rq8-3rm6-2w8f e GHSA-qhgm-jj2j-75wj.
- Strumenti di sviluppo dell'interfaccia senza vulnerabilità note: vite 8.4.4 (prima 8.3.4: esecuzione di codice da
  remoto con il server di sviluppo aperto alla rete), cross-spawn 7.1.2, minimatch 11.0.16, zod, parse5 e semver, con
  eslint 10.17.0 e typescript-eslint 8.76.0. Non entrano nell'immagine, quindi chi usa MakPhi non era esposto.

## [5.0.1] - 2026-10-28

Prima versione da archiviare su Zenodo con un DOI (metadati in `.zenodo.json` e `CITATION.cff`).

### Sicurezza
- Messaggi d'errore senza dettagli interni (avvisi CodeQL `py/stack-trace-exposure`): «Esci da tutte le sessioni»,
  quando l'epoca delle sessioni non si salva, e la struttura secondaria dell'editor PIR, quando il file di un template
  non si legge, non riportano più percorsi né il testo dell'eccezione. Il dettaglio va nel log di MakPhi.
- `SECURITY.md`: versioni supportate (solo l'ultima) e segnalazione privata delle vulnerabilità dalla scheda Security
  di GitHub.

### Cambiato
- Licenza MIT intestata a Francesco Fogagnolo (prima foggy02), come nei metadati di citazione: `LICENSE`, README,
  Guida → Licenze e `THIRD_PARTY_NOTICES.md`.
- Come a ogni versione, la cache dei calcoli riparte (la versione è nella chiave).

## [5.0.0] - 2026-10-27

### Cambiato
- **Nuovo nome: MakPhi** (prima BioLoom, nome già usato da un prodotto di bioprinting), per l'archiviazione su Zenodo
  con un DOI. Cambiano l'interfaccia, i report, la Guida, i metadati di citazione (`CITATION.cff`, `.zenodo.json`) e i
  nomi tecnici:
  - avviatori `Avvia MakPhi` / `Arresta MakPhi` e `avvia-makphi.sh`; script in `programma/launcher/makphi*.sh|ps1`;
  - pacchetto Python `makphi` (`python -m makphi`, `python programma/makphi.py rerun`);
  - immagini `makphi:<versione>` e `makphi-qmean:<versione>`, progetto compose e container `makphi`, volumi
    `makphi_*`; file delle immagini in `immagini/makphi-<versione>.tar`;
  - variabili d'ambiente `MAKPHI_*`, database `makphi.db`, cookie `makphi_session`, preferenze del browser `makphi.*`,
    file scaricati `makphi_*`, formato dei pacchetti di riproducibilità `makphi-reproducibility`.

### Compatibilità con BioLoom
- Le variabili `BIOLOOM_*` valgono ancora (quelle `MAKPHI_*` prevalgono). Gli avviatori riscrivono una volta
  `.env.locale` e `server.env` con i nomi nuovi e conservano l'originale in `<file>.bioloom`.
- `bioloom.db` diventa `makphi.db` al primo avvio, con i suoi file `-wal`/`-shm`/`-journal`.
- I container di BioLoom si rimuovono prima dell'avvio (se sono in esecuzione, con il consenso, come un'altra copia);
  su Podman si tolgono anche le loro unità systemd. I volumi con l'indice MMseqs2, le copie di UniClust e i profili
  HHblits (`bioloom_cache`, `bioloom_qmean_cache`) si riusano con il nome vecchio finché non ne esiste uno nuovo.
- Restano validi i cookie di sessione già emessi e la chiave di firma dei pacchetti (stesso identificativo); i
  pacchetti di riproducibilità di BioLoom si verificano e si rieseguono come prima.
- Le preferenze salvate nel browser (`bioloom.*`: tema, progetto attivo, pannelli, editor PIR) passano alle chiavi
  `makphi.*` alla prima apertura.
- Come a ogni versione, la cache dei calcoli riparte (la versione è nella chiave).

## [4.4.0] - 2026-10-27

### Aggiunto
- ZIP dei modelli in background: **Prepara ZIP modelli** avvia un job `pipeline_export` con l'avanzamento, e
  l'archivio si scarica quando è pronto. I report si generano in più processi. Rotte `POST` e
  `GET /api/pipeline/{id}/export`.
- `POST /api/jobs/{id}/qmean-auto/retry`: rimette in coda i QMEAN automatici falliti o annullati di una modellazione o
  pipeline. Riprende gli stessi job, quindi restano automatici e i conteggi tornano giusti, e salta i modelli che
  hanno già un QMEAN valido. Serve dopo un guasto del servizio QMEAN, quando la pipeline è completata e non si può
  riprendere.

### Corretto
- GA341 cambiava con il numero di worker di MODELLER, a modelli identici: nella tesi 31 coppie su 876 avevano valori
  diversi fra due pipeline (fino a 0,18). In MODELLER 10.8 il primo GA341 calcolato in un processo è diverso dai
  successivi, quindi il modello 1 prendeva sempre il valore del primo calcolo e i modelli seguenti solo se avevano un
  worker tutto per sé. Ora il primo calcolo di ogni processo si fa a vuoto: ogni modello ha lo stesso GA341 con 1 o
  più worker e in qualsiasi ordine. I GA341 calcolati prima di questa versione possono differire da quelli nuovi.
- Lo ZIP della pipeline `seq_con_dominio` (139.296 coppie) restava in caricamento: si generava dentro la richiesta, a
  una coppia ogni 3 s (circa 5 giorni prima del primo byte). Inoltre i report non avevano il QMEAN, perché la ricerca
  per struttura guardava solo i 200 QMEAN più recenti di tutto BioLoom. Lo stesso difetto valeva per la pagina
  Qualità e per il report del modello. Ora la ricerca filtra per job e file, con un indice nel database.
- QMEAN locale con un servizio occupato o bloccato. Sul server una pipeline ha perso 107.918 QMEAN in 5 ore: il
  worker apriva un thread per richiesta e ogni calcolo gli faceva rifare la scansione dei database. A 1096 thread
  non rispondeva più, e ogni calcolo falliva in 4 s con "QMEAN locale non attivo".
  - Worker: 16 thread fissi con una coda (`QMEAN_HTTP_THREADS`), e le richieste scadute si chiudono senza lavoro.
    Le scansioni dei database e i conteggi dei profili sono uno alla volta e condivisi, e l'invio di un modello non
    rifà la scansione.
  - BioLoom: lo stato viene dalla cache di 15 s, con una richiesta al worker alla volta. Se il servizio non risponde
    il calcolo aspetta e riprova ogni 15 s per al più 30 minuti, invece di fallire. Un calcolo perso da un servizio
    riavviato si invia di nuovo.
  - Messaggio distinto per un servizio che non risponde ("Il servizio QMEAN locale non risponde"), invece di quello
    del disco mancante.

## [4.3.1] - 2026-10-21

### Modificato
- Strumenti di sviluppo dell'interfaccia: Vite 8 (rolldown; `manualChunks` nella forma a funzione), plugin React 6,
  vitest 5 con `@vitest/coverage-v8` 5, jsdom 30.1.2. `npm audit` non trova più vulnerabilità, nemmeno nelle
  dipendenze di sviluppo. Stessi blocchi del bundle, 818 test e 29 test nel browser superati.
- GitHub Actions: checkout 7.0.1, setup-node 7.1.0, setup-python 7.0.0, setup-buildx 4.4.1, build-push 7.4.0 (SHA
  verificati con `git ls-remote`).

### Corretto
- Riesecuzione dei pacchetti: anche il campo `workers` di `models.json` (numero di worker della modalità parallela di
  MODELLER) esce dal confronto; nella 4.3.0 ne usciva solo `modeller_workers` del risultato, e una riesecuzione con un
  altro numero di worker risultava ancora «diversa».
- Integrazione continua: avviso di shellcheck in `bioloom-podman.sh` e test di annullamento della pipeline instabile
  sui runner con pochi core (rossi dal 12 e dal 14 ottobre).

## [4.3.0] - 2026-10-21

Contiene anche le modifiche arrivate in `main` dopo 4.2.0 senza aumentare la versione (dall'11 al 21 ottobre 2026):
le immagini costruite in quel periodo si chiamano tutte `bioloom:4.2.0` ma hanno impronte diverse.

### Aggiunto
- Pipeline fino a 100.000 sequenze, anche da file; scala delle pipeline a centinaia di migliaia di elementi
  (`6a3dfa0`).
- QMEAN su tutte le coppie della pipeline, nei report dello ZIP; l'avviso email aspetta la fine dei QMEAN (`5450d20`).
- Monomero, omo- o etero-oligomero nella Libreria template (`8f58453`).
- Lunghezza massima della sequenza come impostazione (`d17803c`).
- ZIP della pipeline con una cartella per sequenza e QMEAN nei CSV (`bb979f2`).
- QMEAN automatico a fine modellazione e pipeline (`e26dcb1`).
- MODELLER in parallelo: i modelli di un job costruiti da più processi (`95b9b91`).
- Impronta del codice in `versions.bioloom()`, nel manifest di riproducibilità, nell'ambiente dei job e nelle voci
  della cache; avviso `rerun_version_code` quando la riesecuzione usa la stessa versione con codice diverso.
- Ambiente di calcolo (versioni di BioLoom, impronta, strumenti, Python, librerie) registrato all'avvio di ogni job
  in `.environment.json`; il manifest lo usa al posto di quello rilevato all'esportazione.
- Copertura dei test misurata in CI (pytest-cov nel job docker, `@vitest/coverage-v8` nel job frontend); al 21 ottobre
  2026 il backend è al 91,4 % delle righe (1533 test), il frontend al 52,3 % delle istruzioni (818 test).
- Firma HMAC-SHA256 facoltativa del manifest di riproducibilità (`data/licenses/firma-manifest.key`): firma non valida
  = rifiuto, chiave assente o diversa = avviso.
- Le pipeline registrano la modalità di MODELLER nei parametri e in ogni elemento; quelle create prima della modalità
  parallela, riprese, restano in serie.
- Test dell'interfaccia in Chromium (Playwright) con audit di accessibilità axe-core (WCAG 2.1 A/AA) su tutte le pagine
  in tema scuro e chiaro, anche in CI; avviatore Podman provato in CI; scansione delle dipendenze (pip-audit, npm audit).
- Avviso sotto la scelta del motore nelle pagine Ricerca e Pipeline: RCSB e NCBI ricevono la sequenza.
- Esperimento serie contro parallelo con lo stesso seme (`tests/perf_serial_parallel.py`) e test rigoroso: stessa
  struttura in un altro sistema di riferimento.
- Script di misura `benchmark_tempi.py`, `benchmark_qmean.py`, `misure_tempi.sh` e `analisi_tempi.py`.
- `CITATION.cff` e `.zenodo.json`; `versione.sh` tiene allineata anche la loro versione.
- Questo registro delle modifiche e i tag `v4.1.0` e `v4.2.0`.

### Modificato
- QMEAN: tutti i posti del servizio e una sola ricerca HHblits per sequenza (`2f7c633`); calcoli contemporanei e
  profili HHblits riusati (`aecb75a`).
- Podman: rimozione dei container con attesa, `aggiorna` non lascia BioLoom spento (`6d4a6e3`); profilo seccomp su
  misura per Podman 2.x (`6467acd`) e MMseqs2 con Podman 2.x e libseccomp 2.4 (`7a286cc`).
- Il numero di worker di MODELLER (`modeller_workers`) non entra più nel confronto delle riesecuzioni.
- Stima del tempo di costruzione lineare più quadratica nei residui, dalle misure ripetute fino a 4000 residui: prima
  era lineare e sottostimava di 13 volte a 4000 residui, e l'avviso `timeout_risk` non scattava sui job lunghi.
- Pacchetti di Ubuntu dell'immagine da un'istantanea fissata dell'archivio (`UBUNTU_SNAPSHOT`).
- `certifi` 2026.10.19 (PYSEC-2026-4320).

### Corretto
- Accessibilità: nome accessibile del pulsante della ricerca globale e dei select dei selettori di struttura, sequenza
  e template (trovati da axe-core).

## [4.2.0] - 2026-10-11

Merge `9ee1474` (versione portata a 4.2.0 in `dc0f976`, 10 ottobre).

### Aggiunto
- Versione unica (`programma/launcher/VERSION` e `versione.sh`), impronta del codice nell'immagine, comando
  `aggiorna` dell'avviatore, licenza MIT (`dc0f976`, `9ee1474`).
- Avvio su server Linux con Podman senza compose (`3015cc1`).
- Avviso per email alla fine delle pipeline, con il server di posta solo da file (`80b711b`, `a3c7e6c`).
- Acque catalitiche scelte una per una ed esempi con HETATM (`e5d4d34`).
- Grafici PostScript di PROCHECK come impostazione (`376d7c9`).
- Pipeline grandi, fino a 50.000 sequenze e 256 in parallelo (`c0e627b`).
- Editor PIR interattivo, allineamento sequenza-struttura, pannelli richiudibili (`e326e5a`, `e159886`).
- Report completo e pipeline sequenze × template; un'unica tabella delle metriche nello ZIP (`9d985e4`, `4d2e769`).
- Eliminazione dei progetti e pulizia di massa dei job (`fe7a5df`).
- Risorse di HHblits nell'uscita del QMEAN locale (`482a001`).

### Modificato
- Cartella più chiara: codice in `programma/`, manuale in `Guida/` (`d523966`).
- ProSA un computer alla volta (licenza legata all'indirizzo di rete) (`dc0f976`).

### Corretto
- Cookie `Secure` dietro proxy e documentazione allineata al codice (`fdaff88`).
- L'avviso del disordine coperto cita anche l'errore del predittore (`a1779d4`).
- Avviatore Windows: avvio anche senza il disco di UniClust collegato (`b23279f`).

## [4.1.0] - 2026-09-29

Prima versione di BioLoom v4 (`ac0a352`), riscrittura in Docker, e piano di evoluzione F0–F9 completato fra il 30
settembre e il 2 ottobre 2026: integrazione continua e test nel container (F0); cache di ricerca e allineamento,
ripresa delle pipeline (F1.1, F2.1); profilazione dei tempi, budget di CPU, coda con priorità e stima del tempo
residuo (F1.2–F1.4, F2.2–F2.4); qualità per residuo e consenso (F3, F6); confronto strutturale e report HTML (F4);
modelli AlphaFold DB, scelta dei template, complessi, ligandi e regioni disordinate (F5); analisi strutturale,
tasche ed elettrostatica (F7, F7b); procedura guidata, controlli preventivi e ricerca globale (F8); rifinitura,
mutagenesi, confronto con ESMFold e pacchetti di riproducibilità (F9).

[4.4.0]: https://github.com/foggy-code/BioLoom/compare/v4.3.1...v4.4.0
[4.3.1]: https://github.com/foggy-code/BioLoom/compare/v4.3.0...v4.3.1
[4.3.0]: https://github.com/foggy-code/BioLoom/compare/v4.2.0...v4.3.0
[4.2.0]: https://github.com/foggy-code/BioLoom/compare/v4.1.0...v4.2.0
[4.1.0]: https://github.com/foggy-code/BioLoom/releases/tag/v4.1.0
