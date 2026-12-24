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

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "controlla_lingua.py"


def _modulo():
    """Importa lo script come modulo (sta in programma/scripts/, fuori dal pacchetto makphi)."""
    sys.path.insert(0, str(SCRIPT.parent))
    import controlla_lingua

    return controlla_lingua


def test_trova_parole_italiane():
    cl = _modulo()
    assert cl.trova_italiano("Il modello non è stato trovato") == ["il", "non"]
    assert cl.trova_italiano("The model was not found") == []


def test_non_segnala_parole_inglesi_simili():
    cl = _modulo()
    # "e" dentro una frase inglese, "a" articolo inglese, "come" verbo inglese: nessun falso positivo
    assert cl.trova_italiano("Come and see a value where e is used") == []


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


def test_i_markdown_si_controllano_interi(tmp_path):
    """In un .md non ci sono commenti: è tutto testo rivolto all'utente."""
    cl = _modulo()
    md = tmp_path / "g.md"
    md.write_text("# Guida\n\nQuesto capitolo non serve.\n", encoding="utf-8")
    assert cl.main([str(md)]) == 1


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
