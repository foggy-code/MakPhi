# MakPhi programma inglese — piano di esecuzione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trasformare MakPhi in un programma a lingua unica inglese, con un controllo automatico che impedisca il ritorno dell'italiano nel testo rivolto all'utente.

**Architecture:** Si procede dal basso verso l'alto. Il primo compito costruisce il controllo automatico con un elenco di percorsi coperti inizialmente vuoto; ogni compito successivo converte un'area **e aggiunge i suoi percorsi a quell'elenco**. Così nessuna area già convertita può regredire e lo stato di avanzamento è misurato dal controllo stesso, non dichiarato. Nel frontend i testi non restano sparsi nei componenti ma si raccolgono in moduli `src/text/<area>.ts`: non è un catalogo di traduzione, è la condizione per poter aggiungere una seconda lingua in futuro senza ripercorrere 85 file.

**Tech Stack:** Python 3 (FastAPI, pytest, ruff), React 19 + TypeScript (vitest, eslint, Playwright), Bash e PowerShell per gli avviatori. Nessuna dipendenza nuova.

**Spec:** `docs/superpowers/specs/2026-12-24-makphi-programma-inglese-design.md`

## Global Constraints

- Nessuna regressione dei valori scientifici di riferimento: questo è un lavoro di testo, se cambia un numero è un errore.
- I **codici** d'errore di `core/errors.py` sono la parte pubblica dell'API e non cambiano mai: si traduce `message`, mai `code`.
- `domain/` resta senza dipendenze da job, database o rete.
- Inglese **americano**.
- Restano in italiano: commenti del codice, nomi di moduli e variabili, vault, `CLAUDE.md`, `CHANGELOG.md` storico, tesi e report Word.
- I messaggi già salvati in `jobs.error` e `pipeline_items.error` non si migrano.
- La versione si cambia solo con `bash programma/scripts/versione.sh 6.0.0`.
- I file della `Guida/` si rinominano **senza lasciare file-rimando ai vecchi nomi**.
- Test: `programma/scripts/test.sh backend [args]`, `programma/scripts/test.sh frontend`, `programma/scripts/test.sh lint`.
- Nessuna libreria di internazionalizzazione, nessun catalogo, nessun selettore di lingua.

## Review Focus

Classi d'ingresso che la specifica implica ma che nessun compito proverebbe da sé. Ognuna ha il suo test nel compito che possiede il codice.

1. **Valore interpolato perso nella traduzione.** `AppError(f"Etichetta troppo lunga: al massimo {TAG_MAX_LENGTH} caratteri.")` tradotto senza il segnaposto lascia l'utente senza il limite superato. → test nel compito 3.
2. **Ancora di sezione non aggiornata.** Markdown non fallisce su un collegamento rotto: `#installare-e-attivare-procheck-e-prosa` resta valido come testo e punta nel vuoto. → test nel compito 8.
3. **Codice d'errore duplicato con significato diverso.** Aggiungendo `code=` a 258 chiamate è facile riusare un codice esistente: i test che asseriscono su `error.code` passerebbero per la ragione sbagliata. → test nel compito 2.
4. **Test end-to-end che cercano testo italiano.** `programma/frontend/e2e/pagine.spec.ts` usa `getByText("Caricamento")` e `getByRole("navigation", { name: "Pagine" })`: non sono fra i test unitari e `test.sh frontend` non li esegue. → test nel compito 7.
5. **Testo rivolto all'utente fuori dai moduli raccolti.** Un letterale italiano scritto direttamente in un componente nuovo sfugge se il controllo guarda solo `src/text/`. → test nel compito 1.

---

### Task 1: Il controllo automatico della lingua

**Files:**
- Create: `programma/scripts/controlla_lingua.py`
- Create: `programma/backend/tests/test_lingua.py`

**Interfaces:**
- Produces: `controlla_lingua.trova_italiano(testo: str) -> list[str]` (parole italiane trovate, in ordine di comparsa, senza duplicati) e `controlla_lingua.main(argv: list[str]) -> int` (0 = pulito, 1 = trovato italiano). L'elenco dei percorsi coperti è la costante `PERCORSI: tuple[str, ...]`, inizialmente **vuota**; ogni compito successivo vi aggiunge i propri.

- [ ] **Step 1: Write the failing test**

```python
# programma/backend/tests/test_lingua.py
from pathlib import Path
import subprocess, sys

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "controlla_lingua.py"

def test_trova_parole_italiane():
    sys.path.insert(0, str(SCRIPT.parent))
    import controlla_lingua as cl
    assert cl.trova_italiano("Il modello non è stato trovato") == ["il", "non"]
    assert cl.trova_italiano("The model was not found") == []

def test_non_segnala_parole_inglesi_simili():
    sys.path.insert(0, str(SCRIPT.parent))
    import controlla_lingua as cl
    # "e" dentro una parola inglese, "a" articolo inglese, "come" verbo inglese: nessun falso positivo
    assert cl.trova_italiano("Come and see a value where e is used") == []

def test_main_su_file_pulito_e_sporco(tmp_path):
    pulito = tmp_path / "ok.ts"; pulito.write_text("export const T = { title: 'Pockets' }", encoding="utf-8")
    sporco = tmp_path / "ko.ts"; sporco.write_text("export const T = { title: 'Le tasche della proteina' }", encoding="utf-8")
    sys.path.insert(0, str(SCRIPT.parent))
    import controlla_lingua as cl
    assert cl.main([str(pulito)]) == 0
    assert cl.main([str(sporco)]) == 1
```

- [ ] **Step 2: Run test to verify it fails**

Run: `programma/scripts/test.sh backend -k lingua -v`
Expected: FAIL, `ModuleNotFoundError: No module named 'controlla_lingua'`

- [ ] **Step 3: Implement `controlla_lingua.py`**

`trova_italiano` confronta le parole del testo (minuscole, separate da non-lettere) con una lista di parole funzionali italiane che l'inglese non contiene: `il, lo, la, gli, della, dello, delle, dei, degli, non, più, perché, con, senza, sono, viene, vengono, questo, questa, quello, nessun, nessuna, ogni, già, anche, solo, oppure, quindi, fra, tra, dove, quando, come` — **escluse** quelle che sono anche parole inglesi (`come`, `a`, `e`, `i`, `o`, `in`, `me`, `no`, `non` va tenuto perché inglese non lo usa da solo: verificare ogni voce contro questo criterio prima di aggiungerla). `main` legge i file passati come argomenti, o i glob di `PERCORSI` se non ne riceve, e stampa percorso, riga e parole trovate.

- [ ] **Step 4: Run test to verify it passes**

Run: `programma/scripts/test.sh backend -k lingua -v`
Expected: PASS (3 test)

- [ ] **Step 5: Aggiungere il controllo a `test.sh lint`**

In `programma/scripts/test.sh`, nel comando `lint`, dopo ruff: `python3 programma/scripts/controlla_lingua.py` (senza argomenti, usa `PERCORSI`). Con `PERCORSI` vuota deve uscire 0.

- [ ] **Step 6: Run `programma/scripts/test.sh lint`**

Expected: PASS, ruff pulito e nessun file controllato.

- [ ] **Step 7: Commit**

```bash
git add programma/scripts/controlla_lingua.py programma/backend/tests/test_lingua.py programma/scripts/test.sh
git commit -m "controllo automatico della lingua del testo rivolto all'utente"
```

---

### Task 2: Codici mancanti alle chiamate `AppError`

**Files:**
- Modify: ogni file sotto `programma/backend/makphi/` con una chiamata `AppError(...)` senza `code=` (258 su 349)
- Create: `programma/backend/tests/test_codici_errore.py`

**Interfaces:**
- Consumes: niente.
- Produces: nessuna firma nuova; l'invariante «ogni `AppError` ha un `code=` esplicito e ogni codice ha un significato solo» diventa verificata.

Questo compito **non** traduce: dà solo i codici. Separarlo dalla traduzione tiene il diff leggibile e dà ai compiti 3 e 4 un appiglio stabile per i test.

- [ ] **Step 1: Write the failing test**

```python
# programma/backend/tests/test_codici_errore.py
import ast
from pathlib import Path

MAKPHI = Path(__file__).resolve().parents[1] / "makphi"
CLASSI = {"AppError", "NotFound", "Conflict", "ToolUnavailable", "RemoteServiceError"}

def chiamate_senza_codice() -> list[str]:
    """'<file>:<riga>' per ogni costruzione di un errore senza la parola chiave `code`."""
    ...

def test_ogni_errore_ha_un_codice():
    assert chiamate_senza_codice() == []

# Review Focus 3: un codice riusato per una causa diversa
CODICI_CONDIVISI = {"not_found", "bad_request", "invalid_source"}  # volutamente usati da più moduli

def test_nessun_codice_condiviso_per_sbaglio():
    """Un codice usato in più di un modulo è o dichiarato in CODICI_CONDIVISI, o un errore."""
    assert [c for c, moduli in codici_per_modulo().items()
            if len(moduli) > 1 and c not in CODICI_CONDIVISI] == []
```

- [ ] **Step 2: Run test to verify it fails**

Run: `programma/scripts/test.sh backend -k codici_errore -v`
Expected: FAIL, 258 chiamate senza codice.

- [ ] **Step 3: Aggiungere `code=` alle 258 chiamate**

Il codice è `snake_case`, descrive la **causa** non il messaggio, e riusa un codice esistente solo se la causa è davvero la stessa (i 104 codici attuali si ottengono con `grep -rohE 'code="[a-z0-9_.]+"' programma/backend/makphi`). Dove un codice nuovo servirebbe a un solo punto, va bene: la specificità è il valore.

- [ ] **Step 4: Run test to verify it passes**

Run: `programma/scripts/test.sh backend -k codici_errore -v` → PASS
Poi l'intera suite: `programma/scripts/test.sh backend` → nessuna regressione (i 224 assert esistenti su `error.code` devono restare veri).

- [ ] **Step 5: Commit**

```bash
git add programma/backend/makphi programma/backend/tests/test_codici_errore.py
git commit -m "un codice esplicito a tutte le chiamate AppError"
```

---

### Task 3: Messaggi di `core/` e `services/` in inglese

**Files:**
- Modify: `programma/backend/makphi/core/*.py`, `programma/backend/makphi/services/*.py`
- Modify: `programma/scripts/controlla_lingua.py` (aggiungere i due percorsi a `PERCORSI`)
- Modify: `programma/backend/tests/test_lingua.py`

**Interfaces:**
- Consumes: i codici del compito 2.
- Produces: `PERCORSI` contiene `programma/backend/makphi/core/*.py` e `programma/backend/makphi/services/*.py`.

- [ ] **Step 1: Write the failing test**

```python
# in programma/backend/tests/test_lingua.py
def test_percorsi_coperti_sono_puliti():
    """main() senza argomenti, cioè su PERCORSI, non trova italiano."""
    assert cl.main([]) == 0

# in programma/backend/tests/test_codici_errore.py — Review Focus 1
def test_i_messaggi_conservano_i_segnaposto():
    """Un messaggio con un valore interpolato lo conserva dopo la traduzione."""
    from makphi.domain.labels import normalize_tag, TAG_MAX_LENGTH
    import pytest
    with pytest.raises(Exception) as e:
        normalize_tag("x" * (TAG_MAX_LENGTH + 1))
    assert str(TAG_MAX_LENGTH) in str(e.value)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `programma/scripts/test.sh backend -k "lingua or codici_errore" -v`
Expected: FAIL su `test_percorsi_coperti_sono_puliti` (i due percorsi non sono ancora in `PERCORSI`, quindi aggiungerli per primi e vedere il fallimento vero sui messaggi italiani).

- [ ] **Step 3: Tradurre i messaggi**

Ogni `message` di `AppError`, `NotFound`, `Conflict`, `ToolUnavailable`, `RemoteServiceError` e ogni testo che l'utente legge, **conservando i segnaposto** (`{...}`, `%s`, f-string) e la precisione: dove il messaggio cita una soglia, un'unità o una fonte, la traduzione le mantiene. Il testo delle email di `services/notify.py` (oggetto e corpo) e i messaggi di `services/selftest.py` rientrano qui.

- [ ] **Step 4: Run test to verify it passes**

Run: `programma/scripts/test.sh backend -k "lingua or codici_errore" -v` → PASS
Poi `programma/scripts/test.sh backend` → nessuna regressione.

- [ ] **Step 5: Commit**

```bash
git add programma/backend/makphi/core programma/backend/makphi/services programma/scripts/controlla_lingua.py programma/backend/tests
git commit -m "messaggi di core e services in inglese"
```

---

### Task 4: Messaggi di `domain/` e `api/` in inglese

**Files:**
- Modify: `programma/backend/makphi/domain/*.py`, `programma/backend/makphi/api/*.py`
- Modify: `programma/scripts/controlla_lingua.py` (`PERCORSI`)

**Interfaces:**
- Consumes: la convenzione e il test del compito 3.
- Produces: `PERCORSI` copre tutto `programma/backend/makphi/`.

Comprende le **75 descrizioni dell'API** (`description="..."`, che finiscono nella documentazione OpenAPI pubblica), le etichette di `domain/labels.py` e i `summary`/`tags` dei router. **Non** comprende `domain/report.py`, che è il compito 5.

- [ ] **Step 1: Aggiungere i due percorsi a `PERCORSI` ed eseguire il controllo**

Run: `programma/scripts/test.sh lint`
Expected: FAIL, elenco dei file con italiano.

- [ ] **Step 2: Tradurre, con le stesse regole del compito 3**

- [ ] **Step 3: Run `programma/scripts/test.sh lint` e `programma/scripts/test.sh backend`**

Expected: PASS entrambi.

- [ ] **Step 4: Commit**

```bash
git add programma/backend/makphi/domain programma/backend/makphi/api programma/scripts/controlla_lingua.py
git commit -m "messaggi di domain e api in inglese, descrizioni OpenAPI comprese"
```

---

### Task 5: Il report in inglese

**Files:**
- Modify: `programma/backend/makphi/domain/report.py` (2906 righe)
- Modify: `programma/scripts/controlla_lingua.py` (`PERCORSI`)

**Interfaces:**
- Consumes: le traduzioni dei compiti 3 e 4, per usare gli stessi termini.
- Produces: nessuna firma nuova.

È un compito a sé perché è il file più grande e perché il report è il prodotto che esce da MakPhi: i suoi termini vanno scelti una volta e poi riusati, non tradotti frase per frase. Comprende le intestazioni dei CSV e le etichette dei grafici generate dal backend.

- [ ] **Step 1: Aggiungere il percorso a `PERCORSI`, eseguire `test.sh lint`** → FAIL atteso
- [ ] **Step 2: Tradurre, tenendo un glossario dei termini scientifici in testa al file** (commento in italiano, come il resto dei commenti)
- [ ] **Step 3: `programma/scripts/test.sh backend -k report -v`** → PASS, e i valori nei test di riferimento invariati
- [ ] **Step 4: `programma/scripts/test.sh lint`** → PASS
- [ ] **Step 5: Commit**

```bash
git add programma/backend/makphi/domain/report.py programma/scripts/controlla_lingua.py
git commit -m "report in inglese"
```

---

### Task 6: Infrastruttura dei testi del frontend

**Files:**
- Create: `programma/frontend/src/text/index.ts`, `programma/frontend/src/text/layout.ts`
- Create: `programma/frontend/src/text/index.test.ts`
- Modify: `programma/frontend/src/components/Layout.tsx` e `programma/frontend/src/components/Layout.dom.test.tsx`
- Modify: `programma/scripts/controlla_lingua.py` (`PERCORSI`: `programma/frontend/src/text/*.ts`)

**Interfaces:**
- Produces: la convenzione che tutti i compiti del frontend seguono. Ogni area ha un modulo `src/text/<area>.ts` che esporta un oggetto costante di stringhe letterali (`export const LAYOUT = { pagesNav: "Pages", loading: "Loading", ... } as const`); `src/text/index.ts` li riesporta. Nessuna funzione, nessuna interpolazione nascosta: dove serve un valore si usa una funzione pura tipizzata (`(n: number) => \`${n} models\``).

Converte **una sola area** — il Layout — come riferimento vivo per le successive.

- [ ] **Step 1: Write the failing test**

```ts
// programma/frontend/src/text/index.test.ts
import { LAYOUT } from "./layout";
it("non contiene stringhe vuote", () => {
  for (const [k, v] of Object.entries(LAYOUT)) expect(v, k).not.toBe("");
});
it("espone le voci usate dal Layout", () => {
  expect(LAYOUT.pagesNav).toBe("Pages");
});
```

- [ ] **Step 2: `npm --prefix programma/frontend run test -- text/index` → FAIL** (modulo inesistente)
- [ ] **Step 3: Creare `src/text/layout.ts` e `src/text/index.ts`, e sostituire i letterali in `Layout.tsx` con `LAYOUT.*`**
- [ ] **Step 4: Aggiornare `Layout.dom.test.tsx`** perché cerchi `LAYOUT.*` invece del testo italiano scritto a mano: il test importa il modulo dei testi, così una traduzione futura non lo rompe.
- [ ] **Step 5: `programma/scripts/test.sh frontend` → PASS**
- [ ] **Step 6: Commit**

```bash
git add programma/frontend/src/text programma/frontend/src/components/Layout.tsx programma/frontend/src/components/Layout.dom.test.tsx programma/scripts/controlla_lingua.py
git commit -m "testi del frontend raccolti per area, Layout convertito"
```

---

### Task 7: Pagine e componenti del frontend

**Files:**
- Create: un `programma/frontend/src/text/<area>.ts` per area
- Modify: gli 85 componenti non di test sotto `programma/frontend/src/{pages,components}` e gli 8 file di test che cercano testo visibile
- Modify: `programma/frontend/e2e/pagine.spec.ts`
- Modify: `programma/scripts/controlla_lingua.py` (`PERCORSI`)

**Interfaces:**
- Consumes: la convenzione del compito 6.

Si procede un'area per volta — `pages/`, `components/`, `components/quality/`, `components/charts/` — con un commit per area, non un commit unico da 85 file.

- [ ] **Step 1 (Review Focus 4): Write the failing test**

```ts
// programma/frontend/e2e/pagine.spec.ts
// i selettori non contengono più testo scritto a mano: importano i moduli dei testi
import { LAYOUT } from "../src/text/layout";
page.getByRole("navigation", { name: LAYOUT.pagesNav })
```

- [ ] **Step 2: `npx playwright test` nella cartella del frontend → FAIL** finché l'interfaccia è in italiano
- [ ] **Step 3 (Review Focus 5): estendere il controllo ai componenti**

In `controlla_lingua.py` aggiungere `programma/frontend/src/**/*.tsx`: così un letterale italiano scritto direttamente in un componente nuovo viene trovato anche se non passa da `src/text/`.

- [ ] **Step 4: Convertire area per area**, creando il modulo dei testi dell'area e sostituendo i letterali; a ogni area, `programma/scripts/test.sh frontend` e un commit.
- [ ] **Step 5: `programma/scripts/test.sh frontend`, `npx playwright test` e `programma/scripts/test.sh lint` → PASS**
- [ ] **Step 6: Commit finale dell'area rimanente**

---

### Task 8: Avviatori, `Guida/` e documentazione

**Files:**
- Modify: `programma/launcher/makphi.sh` (13 righe di messaggio), `programma/launcher/makphi.ps1` (11)
- Rename: i 6 file di `Guida/` in nomi inglesi
- Modify: i 24 riferimenti fuori da `Guida/` (`README.md`, `SECURITY.md`, `programma/docs/ARCHITETTURA.md`, `programma/docker/vendor/README.md`, `programma/launcher/makphi.sh`, `programma/launcher/makphi-podman.sh`) e i 13 rimandi fra i capitoli
- Create: `programma/backend/tests/test_collegamenti.py`

**Interfaces:**
- Produces: nessuna firma; l'invariante «ogni collegamento relativo a un file del repository esiste, ancora compresa».

- [ ] **Step 1 (Review Focus 2): Write the failing test**

```python
# programma/backend/tests/test_collegamenti.py
def test_i_collegamenti_relativi_esistono():
    """Ogni [testo](percorso.md) e [testo](percorso.md#ancora) nei .md del repository punta a un file che esiste,
    e l'ancora corrisponde a un titolo di quel file (slug GitHub: minuscole, spazi in -, punteggiatura tolta)."""
    assert rotti == []
```

- [ ] **Step 2: `programma/scripts/test.sh backend -k collegamenti -v`** → deve passare **prima** del rinomino (stato attuale sano), così il fallimento dopo il rinomino è informativo. Se fallisce già, correggere i collegamenti rotti preesistenti e committarli a parte.
- [ ] **Step 3: Rinominare i 6 file con `git mv`** (mantiene la storia)
- [ ] **Step 4: `programma/scripts/test.sh backend -k collegamenti -v`** → FAIL con l'elenco dei 37 riferimenti
- [ ] **Step 5: Tradurre il contenuto della `Guida/`, i messaggi dei due avviatori, `README.md` e `SECURITY.md`, e rifare i 37 riferimenti**, ancore comprese: un'ancora cambia quando cambia il titolo tradotto. Nella `Guida/` aggiungere la riga sui messaggi d'errore dei progetti vecchi, che restano in italiano.
- [ ] **Step 6: Aggiungere i percorsi a `PERCORSI`; `programma/scripts/test.sh lint` e `test.sh backend -k collegamenti` → PASS**
- [ ] **Step 7: Commit**

```bash
git add Guida README.md SECURITY.md programma/docs/ARCHITETTURA.md programma/docker/vendor/README.md programma/launcher programma/scripts/controlla_lingua.py programma/backend/tests/test_collegamenti.py
git commit -m "Guida rinominata e tradotta, avviatori e documentazione in inglese"
```

---

### Task 9: Versione 6.0.0

**Files:**
- Modify: `programma/launcher/VERSION` (tramite `versione.sh`), `CHANGELOG.md`, `programma/docs/ARCHITETTURA.md`

- [ ] **Step 1: `bash programma/scripts/versione.sh 6.0.0`**
- [ ] **Step 2: `bash programma/scripts/versione.sh`** → controlla che tutti i punti siano allineati
- [ ] **Step 3: Voce nel `CHANGELOG.md`**: lingua unica inglese, Guida rinominata, i messaggi dei progetti vecchi restano in italiano, codici a tutte le chiamate `AppError`
- [ ] **Step 4: Aggiornare `ARCHITETTURA.md`** dove descrive la lingua dei messaggi e la raccolta dei testi del frontend
- [ ] **Step 5: `programma/scripts/test.sh`** (tutto) → PASS
- [ ] **Step 6: Commit**

```bash
git add programma/launcher/VERSION CHANGELOG.md programma/docs/ARCHITETTURA.md
git commit -m "MakPhi 6.0.0: programma a lingua unica inglese"
```

---

## Note per chi esegue

- L'immagine locale `makphi:<versione>` serve ai test del backend: se manca, `docker compose -f programma/launcher/compose.yml build`. Dopo il compito 9 la versione cambia, quindi l'immagine va ricostruita o si indica `MAKPHI_BASE_IMAGE`.
- Senza chiave di MODELLER i suoi test si saltano: non è un fallimento.
- La traduzione dei messaggi scientifici si fa leggendo la fonte citata nel commento, non parola per parola: i commenti restano in italiano e contengono il riferimento.
