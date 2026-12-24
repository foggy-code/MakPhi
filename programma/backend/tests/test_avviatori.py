"""Coerenza degli avviatori: azioni e opzioni che uno script passa all'altro, o che la documentazione cita.

Dalla 6.0.0 azioni e opzioni sono in inglese e non hanno alias: un nome vecchio rimasto in uno script o in un
documento non dà un errore chiaro, fa fare all'avviatore un'altra cosa. Questi test confrontano i nomi usati con
quelli che ogni avviatore accetta davvero.
"""

from __future__ import annotations

import re
import subprocess
from pathlib import Path

import pytest

LAUNCHER = Path(__file__).resolve().parents[2] / "launcher"
RADICE = LAUNCHER.parents[1]

# Guida e documenti stanno fuori da programma/, che è l'unica cartella montata nel container di test.sh
REPOSITORY = pytest.mark.skipif(not (RADICE / "Guida").is_dir(),
                                reason="repository completo non montato: lo controlla test.sh lint sull'host")


def _testo(nome: str) -> str:
    return (LAUNCHER / nome).read_text(encoding="utf-8")


def _azioni_accettate(testo: str) -> set[str]:
    """Le azioni del `case "$ACTION"` finale: una riga `start|stop|...)` per ramo."""
    corpo = testo.split('case "$ACTION" in', 1)[1]
    azioni: set[str] = set()
    for riga in corpo.splitlines():
        voce = re.match(r"\s*([a-z][a-z|]*)\)", riga)
        if voce:
            azioni.update(voce.group(1).split("|"))
    return azioni


def _opzioni_accettate(testo: str) -> set[str]:
    """Le opzioni del `while` che legge gli argomenti."""
    return set(re.findall(r"^\s*(--[a-z-]+)\)", testo, re.M))


def test_le_azioni_che_makphi_passa_a_podman_esistono():
    """makphi.sh delega al vero avviatore di Podman: ogni azione e opzione deve essere fra le sue."""
    makphi, podman = _testo("makphi.sh"), _testo("makphi-podman.sh")
    accettate, opzioni = _azioni_accettate(podman), _opzioni_accettate(podman)
    passate = re.findall(r'makphi-podman\.sh" ([a-z]+|"\$ACTION")', makphi)
    assert passate, "nessuna chiamata a makphi-podman.sh trovata: cambiata la forma della riga?"
    for azione in passate:
        if azione != '"$ACTION"':
            assert azione in accettate, f"makphi.sh passa a makphi-podman.sh l'azione sconosciuta '{azione}'"
    for opzione in re.findall(r'podman_opts="(--[a-z-]+)', makphi):
        assert opzione in opzioni, f"makphi.sh passa a makphi-podman.sh l'opzione sconosciuta '{opzione}'"


@pytest.mark.parametrize("nome", ["makphi.sh", "makphi-podman.sh"])
def test_le_domande_si_o_no_accettano_la_risposta_inglese(nome: str):
    """Domande in inglese: la risposta attesa è y/n, non la s italiana (altrimenti 'y' vale 'no')."""
    testo = _testo(nome)
    assert "[sS]*)" not in testo, f"{nome}: un ramo accetta solo la 's' italiana come sì"
    for domanda in re.findall(r'read -r -p "([^"]*)"', testo):
        assert "[S/n]" not in domanda and "[s/N]" not in domanda, f"{nome}: domanda con le lettere italiane: {domanda}"
    for prefissato in re.findall(r'ask="(\[[^"]*\])"', testo):
        assert prefissato in ("[Y/n]", "[y/N]"), f"{nome}: domanda con le lettere italiane: {prefissato}"


@pytest.mark.parametrize("argomenti", [["arresta"], ["prepare", "/tmp/copia", "--senza-dati"]])
def test_un_azione_o_un_opzione_sconosciuta_ferma_l_avviatore(argomenti: list[str]):
    """Un nome vecchio non deve diventare la destinazione di `prepare`: l'avviatore farebbe un'altra cosa."""
    esito = subprocess.run(["bash", "makphi.sh", *argomenti], cwd=LAUNCHER,
                           capture_output=True, text=True, timeout=120)
    uscita = esito.stdout + esito.stderr
    if "No such file or directory" in uscita:  # su Windows il bash trovato può essere quello di WSL
        pytest.skip("bash non vede i file di Windows: lo prova la suite nel container")
    assert esito.returncode != 0, f"l'avviatore ha accettato {argomenti}: {uscita[:300]}"
    assert "Unknown" in uscita, uscita[:300]


def test_gli_stati_della_licenza_prosa_sono_tutti_gestiti():
    """Ogni valore assegnato a PROSA_STATE ha il suo ramo nel riepilogo, e nessun ramo è morto."""
    testo = _testo("makphi.sh")
    assegnati = set(re.findall(r"PROSA_STATE=([a-z-]+)", testo))
    corpo = testo.split('case "$PROSA_STATE" in', 1)[1].split("esac", 1)[0]
    rami = set(re.findall(r"^\s*([a-z][a-z-]*)\)", corpo, re.M))
    assert assegnati - rami == set(), f"stati di ProSA senza un ramo nel riepilogo: {sorted(assegnati - rami)}"
    assert rami - assegnati == set(), f"rami del riepilogo per stati che non esistono: {sorted(rami - assegnati)}"


@REPOSITORY
def test_i_comandi_scritti_nella_documentazione_esistono():
    """Guida e documenti citano azioni e opzioni degli avviatori: devono essere quelle accettate."""
    sh = _azioni_accettate(_testo("makphi.sh")) | _opzioni_accettate(_testo("makphi.sh"))
    podman = _azioni_accettate(_testo("makphi-podman.sh")) | _opzioni_accettate(_testo("makphi-podman.sh"))
    ps1 = _testo("makphi.ps1")
    azioni_ps1 = set(re.findall(r'"([a-z]+)"', ps1.split("[ValidateSet(", 1)[1].split(")]", 1)[0]))
    # opzioni di makphi.ps1 più quelle di powershell.exe, che nella Guida stanno sulla stessa riga
    opzioni_ps1 = {f"-{n}" for n in re.findall(r"^\s*\[(?:switch|string)\]\$(\w+)", ps1, re.M)}
    opzioni_ps1 |= {"-ExecutionPolicy", "-File", "-Command", "-NoProfile"}
    documenti = sorted((RADICE / "Guida").glob("*.md")) + [RADICE / "README.md", RADICE / "SECURITY.md",
                                                           RADICE / "READ ME.txt"]
    errori = []
    for documento in documenti:
        testo = documento.read_text(encoding="utf-8")
        # l'azione è la parola dopo il comando, non un percorso (`chmod +x start-makphi.sh programma/...`)
        for comando, azione in re.findall(r"(start-makphi\.sh|makphi\.sh|makphi-podman\.sh) ([a-z]+)(?![\w/\\.-])",
                                          testo):
            atteso = podman if comando == "makphi-podman.sh" else sh
            if azione not in atteso:
                errori.append(f"{documento.name}: '{comando} {azione}'")
        for azione in re.findall(r"-Action ([a-z]+)", testo):
            if azione not in azioni_ps1:
                errori.append(f"{documento.name}: '-Action {azione}'")
        for riga in testo.splitlines():
            if "makphi.ps1" not in riga:
                continue
            for opzione in re.findall(r"(?<![\w-])(-[A-Z]\w+)", riga):
                if opzione not in opzioni_ps1:
                    errori.append(f"{documento.name}: opzione '{opzione}' di makphi.ps1")
    assert errori == [], "comandi inesistenti nella documentazione: " + "; ".join(errori)
