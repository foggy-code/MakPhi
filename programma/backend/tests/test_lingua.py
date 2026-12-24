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
