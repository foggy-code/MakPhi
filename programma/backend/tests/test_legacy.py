"""Risultati salvati prima di MakPhi 6.0.0: i valori enumerati in italiano si leggono con quelli inglesi di oggi."""

from __future__ import annotations

import json

import pytest

from makphi.core.db import Database
from makphi.core.storage import atomic_write_json
from makphi.domain import legacy
from makphi.domain import reproducibility as repro


@pytest.mark.parametrize("key, old, new", [
    ("band", "buona", "good"), ("band", "intermedia", "intermediate"), ("band", "scarsa", "poor"),
    ("status", "da controllare", "to be checked"), ("status", "non riprodotta", "not reproduced"),
    ("dockq_class", "media", "medium"), ("confidence", "molto incerta", "very uncertain"),
    ("level", "bassa", "low"), ("verdict", "meglio", "better"), ("role", "complementare", "complementary"),
    ("level", "probabile", "probable"), ("verdict", "identico", "identical"),
    # hot spot di una scansione e fascia di un template salvata nel risultato di una ricerca
    ("hotspot", "probabile", "probable"), ("hotspot", "possibile", "possible"), ("rank_band", "buona", "good"),
])
def test_valori_vecchi_convertiti(key, old, new):
    assert json.loads(legacy.modern_text(json.dumps({"a": [{key: old}]}))) == {"a": [{key: new}]}


def test_testi_e_nomi_restano_come_sono():
    # un nome scelto dall'utente uguale a un vecchio valore, una frase, un testo che contiene JSON
    data = {"name": "media", "text": "buona", "note": '{"band": "buona"}', "band": "good", "status": "completed"}
    assert json.loads(legacy.modern_text(json.dumps(data))) == data


def test_risultato_di_un_job_vecchio_letto_dal_database(tmp_path):
    db = Database(tmp_path / "t.db")
    try:
        row = db.query_one("SELECT ? AS result, ? AS params", (json.dumps({"consensus": {"band": "scarsa"}}),
                                                               json.dumps({"band": "scarsa"})))
    finally:
        db.close()
    assert row["result"]["consensus"]["band"] == "poor"
    assert row["params"]["band"] == "scarsa"  # i parametri dell'utente non si toccano


def test_rapporto_di_qualita_vecchio_letto_da_file(tmp_path):
    path = tmp_path / "m.quality.json"
    atomic_write_json(path, {"ligands": {"groups": [{"status": "problematico"}]}})
    assert legacy.read_json(path) == {"ligands": {"groups": [{"status": "problematic"}]}}
    assert legacy.read_json(tmp_path / "manca.json") is None
    path.write_text("{", encoding="utf-8")
    assert legacy.read_json(path) is None


def test_conteggi_con_chiavi_italiane():
    old = {"counts": {"buono": 2, "da controllare": 1, "problematico": 0}, "percent": {"apolari": 50, "altri": 50}}
    assert json.loads(legacy.modern_text(json.dumps(old))) == {
        "counts": {"good": 2, "to be checked": 1, "problematic": 0}, "percent": {"apolar": 50, "other": 50}}


def test_metadati_dei_template_registrati_in_italiano():
    old = {"source": "caricamento utente", "method": "Modello predetto (ESMFold)", "title": "caricamento utente",
           "note": "modello predetto, non struttura sperimentale"}
    assert legacy.template_meta(old) == {"source": "user upload", "method": "Predicted model (ESMFold)",
                                         "title": "caricamento utente",
                                         "note": "predicted model, not an experimental structure"}
    assert legacy.template_meta({"source": "assemblaggio 1 di 4HHB"})["source"] == "assembly 1 of 4HHB"
    assert legacy.template_meta({"source": "RCSB PDB"}) == {"source": "RCSB PDB"}


# ---------------------------------------------------------------- pacchetti riproducibili precedenti alla 6.0.0
def _json(value) -> bytes:
    return json.dumps(value, ensure_ascii=False).encode()


def test_versione_del_pacchetto():
    assert repro.is_italian({"makphi": {"version": "5.0.1"}}) and repro.is_italian({"makphi": {"version": "4.3.1"}})
    assert not repro.is_italian({"makphi": {"version": "6.0.0"}}) and not repro.is_italian({"makphi": {}})


@pytest.mark.parametrize("old, new", [
    ("1UBQ_K48R_selvatico.pdb", "1UBQ_K48R_wild_type.pdb"), ("siti/I30A/I30A_wt.pdb", "sites/I30A/I30A_wt.pdb"),
    ("openmm_selvatico/x_min.pdb", "openmm_wild_type/x_min.pdb"), ("openmm_mutante/x.pdb", "openmm_mutant/x.pdb"),
    ("openmm_rif_mutante/rif_min.pdb", "openmm_ref_mutant/ref_min.pdb"),
    ("frammenti_selvatico.pdb", "fragments_wild_type.pdb"), ("qa_prima/x.json", "qa_before/x.json"),
    ("result.json", "result.json"), ("parasiti/a.pdb", "parasiti/a.pdb"),
])
def test_file_rinominati(old, new):
    assert repro.legacy_path(old) == new


def test_testi_italiani_di_un_pacchetto_vecchio_non_contano():
    old = _json({"band": "buona", "score": 81.2, "summary": "Il modello è affidabile.", "file": "m.B99990001.pdb",
                 "files": {"wild_type": "openmm_selvatico/a.pdb"}, "counts": {"buono": 1}})
    new = _json({"band": "good", "score": 81.2, "summary": "The model is reliable.", "file": "m.B99990001.pdb",
                 "files": {"wild_type": "openmm_wild_type/a.pdb"}, "counts": {"good": 1}})
    assert repro.compare_file("result.json", old, new)["status"] == "different"
    res = repro.compare_file("result.json", old, new, italian=True)
    assert res["status"] == "equivalent" and "language" in res["detail"]


@pytest.mark.parametrize("change", [
    {"score": 70.0}, {"summary": "The model is reliable over 75 residues."}, {"file": "m.B99990002.pdb"}, {"sequence": "MKTAYIAA"}, {"extra": 1},
])
def test_differenze_vere_di_un_pacchetto_vecchio_contano_ancora(change):
    base = {"score": 81.2, "file": "m.B99990001.pdb", "sequence": "MKTAYIAK", "summary": "Il modello è affidabile per 76 residui."}
    new = {**base, "summary": "The model is reliable over 76 residues.", **change}
    assert repro.compare_file("result.json", _json(base), _json(new), italian=True)["status"] == "different"


def test_tabella_csv_con_intestazioni_italiane():
    old = "residuo;esito;delta\nA:30;probabilmente destabilizzante;-1,50\nA:31;incerta;2\n"
    new = "residue;outcome;delta\nA:30;probably destabilizing;-1,50\nA:31;uncertain;2\n"
    assert repro.compare_file("alascan.csv", old.encode(), new.encode(), italian=True)["status"] == "equivalent"
    changed = new.replace("-1,50", "-1,60")
    assert repro.compare_file("alascan.csv", old.encode(), changed.encode(), italian=True)["status"] == "different"
    # un allineamento non è un testo da tradurre: una lettera diversa resta una differenza
    assert repro.compare_file("a.ali", b"MKTAYI*\n", b"MKTAYV*\n", italian=True)["status"] == "different"


def test_avviso_per_un_pacchetto_in_italiano():
    codes = [w["code"] for w in repro.environment_warnings({"makphi": {"version": "5.0.1"}},
                                                           {"makphi": {"version": "6.0.0"}})]
    assert codes == ["rerun_version_makphi", "rerun_language"]
    codes = [w["code"] for w in repro.environment_warnings({"makphi": {"version": "6.0.0"}},
                                                           {"makphi": {"version": "6.1.0"}})]
    assert codes == ["rerun_version_makphi"]
