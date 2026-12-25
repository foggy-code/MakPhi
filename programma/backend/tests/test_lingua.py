"""Controllo della lingua del testo rivolto all'utente (programma/scripts/controlla_lingua.py).

MakPhi è un programma a lingua unica inglese: questo test prova lo strumento che impedisce all'italiano di
rientrare nel testo che l'utente legge. Il criterio dello strumento è una lista di parole funzionali italiane che
l'inglese non usa: nessun falso positivo, perché il controllo blocca la build.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "controlla_lingua.py"


# Nel container di test.sh è montata solo programma/ (come /src): lì i percorsi del repository non esistono e il
# controllo non troverebbe alcun file. Sull'host lo esegue comunque `test.sh lint`.
REPOSITORY = pytest.mark.skipif(not (SCRIPT.parents[2] / "programma" / "backend").is_dir(),
                                reason="repository completo non montato: lo controlla test.sh lint sull'host")


def _modulo():
    """Importa lo script come modulo (sta in programma/scripts/, fuori dal pacchetto makphi)."""
    sys.path.insert(0, str(SCRIPT.parent))
    import controlla_lingua

    return controlla_lingua


def test_trova_le_frasi_brevi_senza_parole_funzionali():
    """Messaggi brevi come quelli degli avviatori: l'articolo è elided o manca, restano i nomi."""
    cl = _modulo()
    assert cl.trova_italiano("Costruzione dell'immagine $1 (serve internet, 10-20 minuti).")
    assert cl.trova_italiano("Per spostarla qui rilancia con --move-prosa.")
    assert cl.trova_italiano("Controlla cartella dati, UniClust30 e porta, poi rilancia: $0 start")
    assert cl.trova_italiano("Chiave d'accesso generata: $key")
    assert cl.trova_italiano("Arrestarlo e continuare? [y/N]")
    assert cl.trova_italiano("uso: sh impronta.sh <cartella programma>")
    # e non segnala l'inglese che somiglia a quelle parole
    assert cl.trova_italiano("Image build in progress (internet needed, 10-20 minutes).") == []
    assert cl.trova_italiano("The access key is in server.env") == []


def test_trova_parole_italiane():
    cl = _modulo()
    assert cl.trova_italiano("Il modello non è stato trovato") == ["il", "modello", "non", "è", "trovato"]
    assert cl.trova_italiano("Massimo 10 template per modello.")  # nessuna parola funzionale: bastano i termini
    assert cl.trova_italiano("The model was not found") == []


def test_non_segnala_parole_inglesi_simili():
    cl = _modulo()
    # "e" dentro una frase inglese, "a" articolo inglese, "come" verbo inglese: nessun falso positivo
    assert cl.trova_italiano("Come and see a value where e is used") == []
    # il prefisso inglese "non-" non è la negazione italiana
    assert cl.trova_italiano("Non-standard residues, non-covalent contacts") == []
    assert cl.trova_italiano("non installato") == ["non"]
    # le chiavi in snake_case sono identificatori, non testo
    assert cl.trova_italiano("cis_non_proline") == []
    # le opzioni dei comandi sono identificatori: "id -un", "--no-menu", "ss -ltnp"
    assert cl.trova_italiano("loginctl show-user $USER -p Linger") == []
    assert cl.trova_italiano("id -un") == []
    assert cl.trova_italiano("rilancia il comando") == ["rilancia", "il"]
    # "all" e "serve" sono anche inglesi: non stanno nella lista
    assert cl.trova_italiano("PDB2PQR (con PROPKA)") == ["con"] and cl.trova_italiano("pros and cons") == []
    assert cl.trova_italiano("all chains") == [] and cl.trova_italiano("serve the page") == []
    # i collegamenti sono identificatori: il nome del file e l'ancora non sono testo da leggere
    assert cl.trova_italiano("see [Architecture](programma/docs/ARCHITETTURA.md#aggiornamento-delle-immagini)") == []
    assert cl.trova_italiano("<https://salilab.org/modeller/della-prova>") == []
    assert cl.trova_italiano("[Il modello non parte](a.md)") == ["il", "modello", "non"]


@REPOSITORY
def test_mappa_dei_vecchi_valori_esclusa_dal_controllo():
    # domain/legacy.py contiene per forza le parole italiane dei risultati salvati prima della 6.0.0
    cl = _modulo()
    nomi = {p.relative_to(cl.RADICE).as_posix() for p in cl._file_da_controllare([])}
    assert "programma/backend/makphi/domain/legacy.py" not in nomi
    assert "programma/backend/makphi/core/db.py" in nomi


@REPOSITORY
def test_percorsi_coperti_sono_puliti():
    assert _modulo().main([]) == 0


def test_main_su_file_pulito_e_sporco(tmp_path):
    cl = _modulo()
    pulito = tmp_path / "ok.ts"
    pulito.write_text("export const T = { title: 'Pockets' }", encoding="utf-8")
    sporco = tmp_path / "ko.ts"
    sporco.write_text("export const T = { title: 'Le tasche della proteina' }", encoding="utf-8")
    assert cl.main([str(pulito)]) == 0
    assert cl.main([str(sporco)]) == 1


def test_i_commenti_restano_in_italiano_e_non_si_segnalano(tmp_path):
    """I commenti del codice restano in italiano per decisione di progetto: segnalarli renderebbe il controllo
    inutilizzabile su qualunque file sorgente. Il testo che l'utente legge sta nelle stringhe, e lì si controlla."""
    cl = _modulo()
    ts = tmp_path / "a.tsx"
    ts.write_text('// la barra laterale non si chiude\nconst T = { titolo: "Pockets" }; /* nessuna altra nota */\n',
                  encoding="utf-8")
    assert cl.main([str(ts)]) == 0

    sporco = tmp_path / "b.tsx"
    sporco.write_text('// commento qualsiasi\nconst T = { titolo: "Le tasche della proteina" };\n', encoding="utf-8")
    assert cl.main([str(sporco)]) == 1

    py = tmp_path / "c.py"
    py.write_text('"""Docstring in italiano con nessuna conseguenza."""\n# anche questo commento\nX = "Pockets"\n',
                  encoding="utf-8")
    assert cl.main([str(py)]) == 0


def test_i_file_di_test_restano_in_italiano(tmp_path):
    """I test sono per chi sviluppa, non per chi usa: nel progetto le loro descrizioni sono in italiano
    (`describe("normalizzazione delle etichette…")`), quindi il controllo non li guarda."""
    cl = _modulo()
    ts = tmp_path / "a.test.ts"
    ts.write_text('it("non segnala niente", () => {});', encoding="utf-8")
    assert cl.main([str(ts)]) == 0

    py = tmp_path / "tests" / "test_qualcosa.py"
    py.parent.mkdir()
    py.write_text('def test_x():\n    assert "la tasca non c\'è"\n', encoding="utf-8")
    assert cl.main([str(py)]) == 0


def _esito_python(tmp_path, sorgente: str) -> int:
    f = tmp_path / "m.py"
    f.write_text(sorgente, encoding="utf-8")
    return _modulo().main([str(f)])


def test_python_si_leggono_tutte_le_stringhe(tmp_path):
    """Le triple non docstring (email, HTML del report) e il testo dopo un `#` dentro una stringa sono testo per
    l'utente; docstring e commenti no."""
    assert _esito_python(tmp_path, 'T = """\nIl modello non parte\n"""\n') == 1
    assert _esito_python(tmp_path, 'T = "<b style=\'color:#fff\'>Il modello non parte</b>"\n') == 1
    assert _esito_python(tmp_path, 'T = f"{n} sequenze non trovate"\n') == 1
    assert _esito_python(tmp_path, 'def f():\n    """Il modello non parte."""\n    return "ok"  # non serve\n') == 0


def test_sigle_e_commenti_sql_non_sono_italiano(tmp_path):
    assert _esito_python(tmp_path, 'T = ("*.IL", "UN", "residue ILE")\n') == 0
    assert _esito_python(tmp_path, 'T = """\nCREATE TABLE a (b TEXT);\n-- un indice non cambia i dati\n"""\n') == 0


def test_python_si_leggono_le_docstring_pubblicate_dall_api(tmp_path):
    """FastAPI pubblica in /docs le docstring delle rotte e dei modelli Pydantic: sono testo per l'utente."""
    assert _esito_python(tmp_path, '@router.get("")\ndef f():\n    """Elenco dei job."""\n') == 1
    assert _esito_python(tmp_path, 'class CorpoIn(BaseModel):\n    """Corpo della richiesta."""\n') == 1
    assert _esito_python(tmp_path, 'class Servizio:\n    """Corpo della richiesta."""\n') == 0


def test_i_markdown_si_controllano_interi(tmp_path):
    """In un .md non ci sono commenti: è tutto testo rivolto all'utente."""
    cl = _modulo()
    md = tmp_path / "g.md"
    md.write_text("# Guida\n\nQuesto capitolo non serve.\n", encoding="utf-8")
    assert cl.main([str(md)]) == 1


def test_gli_avviatori_del_desktop_hanno_i_loro_commenti(tmp_path):
    """`Start MakPhi.bat` e `Start MakPhi.command` sono testo che l'utente legge (le righe `echo`), ma i loro commenti
    restano in italiano come quelli degli altri sorgenti: `rem` e `::` nel .bat, `#` nel .command."""
    cl = _modulo()
    bat = tmp_path / "Start MakPhi.bat"
    bat.write_text("rem avvia MakPhi dalla cartella del file\r\n:: nessuna finestra in più\r\necho Starting MakPhi\r\n",
                   encoding="utf-8")
    assert cl.main([str(bat)]) == 0

    sporco = tmp_path / "Stop MakPhi.bat"
    sporco.write_text("rem commento qualsiasi\r\necho Il modello non parte\r\n", encoding="utf-8")
    assert cl.main([str(sporco)]) == 1

    command = tmp_path / "Start MakPhi.command"
    command.write_text('#!/bin/sh\n# apre il terminale e avvia MakPhi\necho "Press Enter to close..."\n',
                       encoding="utf-8")
    assert cl.main([str(command)]) == 0


def test_stampa_righe_con_caratteri_fuori_dal_cp1252(tmp_path):
    """La documentazione di MakPhi usa `→` (e altri caratteri che cp1252 non ha): su un terminale Windows la stampa
    non deve morire di UnicodeEncodeError, altrimenti il controllo non riesce a dire che cosa ha trovato.

    Gli accenti non bastano a provarlo: cp1252 li rappresenta, e su una pipe Python usa comunque surrogateescape."""
    sporco = tmp_path / "ko.md"
    sporco.write_text("Il percorso: dalla sequenza → al modello non è pronto.", encoding="utf-8")
    esito = subprocess.run([sys.executable, str(SCRIPT), str(sporco)], capture_output=True, text=True,
                           env={**os.environ, "PYTHONIOENCODING": "cp1252"})
    assert "UnicodeEncodeError" not in esito.stderr
    assert esito.returncode == 1
