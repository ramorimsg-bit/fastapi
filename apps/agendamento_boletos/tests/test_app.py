from datetime import date

import pytest
from fastapi.testclient import TestClient

from app import main
from app.linha_digitavel import _modulo10


def montar_linha(fator: int, valor_centavos: int) -> str:
    """Gera uma linha digitável com DVs de campo válidos."""
    c1 = "001900000"
    c2 = "0000000000"
    c3 = "0000000000"
    return (c1 + str(_modulo10(c1)) + c2 + str(_modulo10(c2)) + c3 +
            str(_modulo10(c3)) + "1" + f"{fator:04d}" + f"{valor_centavos:010d}")


@pytest.fixture
def cliente(tmp_path, monkeypatch):
    monkeypatch.setenv("BOLETOS_DB", str(tmp_path / "teste.db"))
    monkeypatch.setenv("LEMBRETE_ATIVO", "0")
    for var in ["SMTP_HOST", "SMTP_USUARIO", "SMTP_SENHA", "LEMBRETE_EMAIL_PARA",
                "TELEGRAM_TOKEN", "TELEGRAM_CHAT_ID", "LEMBRETE_SEMPRE",
                "LEMBRETE_HORA", "LEMBRETE_DIAS_ANTES", "APP_URL"]:
        monkeypatch.delenv(var, raising=False)
    monkeypatch.setattr(main, "hoje", lambda: date(2026, 12, 6))
    with TestClient(main.app) as c:
        yield c


def test_criar_e_listar_boleto(cliente):
    r = cliente.post("/api/contas", json={
        "descricao": "Luz", "valor": "187.43", "vencimento": "2026-12-10",
        "categoria": "Energia",
    })
    assert r.status_code == 201
    conta = r.json()
    assert conta["valor"] == "187.43"
    assert conta["status"] == "a_vencer"
    assert conta["dias_para_vencer"] == 4

    lista = cliente.get("/api/contas", params={"mes": "2026-12"}).json()
    assert [c["descricao"] for c in lista] == ["Luz"]
    assert cliente.get("/api/contas", params={"mes": "2027-01"}).json() == []


def test_status_atrasado_hoje_agendado_pago(cliente):
    ids = {}
    for nome, venc in [("atrasada", "2026-12-01"), ("hoje", "2026-12-06"),
                       ("futura", "2026-12-20")]:
        ids[nome] = cliente.post("/api/contas", json={
            "descricao": nome, "valor": "10", "vencimento": venc}).json()["id"]

    assert cliente.get(f"/api/contas/{ids['atrasada']}").json()["status"] == "atrasado"
    assert cliente.get(f"/api/contas/{ids['hoje']}").json()["status"] == "vence_hoje"

    r = cliente.post(f"/api/contas/{ids['futura']}/agendar", json={"data": "2026-12-18"})
    assert r.json()["status"] == "agendado"
    assert r.json()["agendado_para"] == "2026-12-18"

    r = cliente.post(f"/api/contas/{ids['futura']}/pagar", json={"data": "2026-12-18"})
    assert r.json()["status"] == "pago"
    assert cliente.post(f"/api/contas/{ids['futura']}/agendar",
                        json={"data": "2026-12-19"}).status_code == 409

    r = cliente.delete(f"/api/contas/{ids['futura']}/pagar")
    assert r.json()["status"] == "agendado"
    r = cliente.delete(f"/api/contas/{ids['futura']}/agendar")
    assert r.json()["status"] == "a_vencer"

    atrasadas = cliente.get("/api/contas", params={"status": "atrasado"}).json()
    assert [c["descricao"] for c in atrasadas] == ["atrasada"]


def test_parcelamento_valor_total_divide_centavos(cliente):
    r = cliente.post("/api/parcelamentos", json={
        "descricao": "Geladeira", "valor_total": "1000.00", "quantidade": 3,
        "primeiro_vencimento": "2027-01-31", "agendar_no_vencimento": True,
    })
    assert r.status_code == 201
    p = r.json()
    valores = [c["valor"] for c in p["parcelas"]]
    assert valores == ["333.34", "333.33", "333.33"]
    assert p["valor_total"] == "1000.00"
    # 31/01 → 28/02 → 31/03 (mantém o dia original quando possível)
    assert [c["vencimento"] for c in p["parcelas"]] == [
        "2027-01-31", "2027-02-28", "2027-03-31"]
    assert all(c["status"] == "agendado" for c in p["parcelas"])
    assert [c["parcela_numero"] for c in p["parcelas"]] == [1, 2, 3]

    cliente.post(f"/api/contas/{p['parcelas'][0]['id']}/pagar")
    p2 = cliente.get(f"/api/parcelamentos/{p['id']}").json()
    assert p2["pagas"] == 1
    assert p2["valor_pago"] == "333.34"
    assert p2["proximo_vencimento"] == "2027-02-28"

    assert len(cliente.get("/api/parcelamentos").json()) == 1
    assert cliente.delete(f"/api/parcelamentos/{p['id']}").status_code == 204
    assert cliente.get("/api/contas").json() == []


def test_parcelamento_valor_parcela_e_intervalo(cliente):
    p = cliente.post("/api/parcelamentos", json={
        "descricao": "Seguro", "valor_parcela": "250", "quantidade": 4,
        "primeiro_vencimento": "2026-12-15", "intervalo_meses": 3,
    }).json()
    assert [c["vencimento"] for c in p["parcelas"]] == [
        "2026-12-15", "2027-03-15", "2027-06-15", "2027-09-15"]
    assert p["valor_total"] == "1000.00"


def test_parcelamento_exige_um_valor(cliente):
    base = {"descricao": "X", "quantidade": 2, "primeiro_vencimento": "2027-01-01"}
    assert cliente.post("/api/parcelamentos", json=base).status_code == 422
    assert cliente.post("/api/parcelamentos", json={
        **base, "valor_total": "10", "valor_parcela": "5"}).status_code == 422


def test_editar_e_excluir(cliente):
    cid = cliente.post("/api/contas", json={
        "descricao": "Net", "valor": "99.9", "vencimento": "2026-12-12"}).json()["id"]
    r = cliente.patch(f"/api/contas/{cid}", json={"valor": "109.90", "categoria": "Internet"})
    assert r.json()["valor"] == "109.90"
    assert r.json()["categoria"] == "Internet"
    assert cliente.delete(f"/api/contas/{cid}").status_code == 204
    assert cliente.get(f"/api/contas/{cid}").status_code == 404


def test_resumo(cliente):
    def nova(desc, valor, venc, cat=None):
        return cliente.post("/api/contas", json={
            "descricao": desc, "valor": valor, "vencimento": venc,
            "categoria": cat}).json()["id"]

    nova("Atrasada", "50", "2026-11-20")
    paga = nova("Aluguel", "1500", "2026-12-05", "Moradia")
    cliente.post(f"/api/contas/{paga}/pagar")
    nova("Luz", "200", "2026-12-10", "Energia")
    ag = nova("Água", "80", "2026-12-28")
    cliente.post(f"/api/contas/{ag}/agendar", json={"data": "2026-12-27"})

    r = cliente.get("/api/resumo", params={"mes": "2026-12"}).json()
    assert r["total_mes"] == "1780.00"
    assert r["pago_mes"] == "1500.00"
    assert r["em_aberto_mes"] == "280.00"
    assert r["agendado_mes"] == "80.00"
    assert r["atrasados_quantidade"] == 1
    assert r["atrasados_valor"] == "50.00"
    assert r["proximos_7_dias_quantidade"] == 1  # Luz
    assert r["por_categoria"]["Moradia"] == "1500.00"
    assert r["por_categoria"]["Sem categoria"] == "80.00"


def test_ler_linha_digitavel(cliente):
    venc = date(2026, 12, 20)
    fator = 1000 + (venc - date(2025, 2, 22)).days
    linha = montar_linha(fator, 15990)
    r = cliente.post("/api/boletos/ler", json={"linha_digitavel": linha})
    assert r.status_code == 200
    assert r.json() == {"linha_digitavel": linha, "banco": "001",
                        "valor": "159.90", "vencimento": "2026-12-20"}

    errada = linha[:9] + str((int(linha[9]) + 1) % 10) + linha[10:]
    r = cliente.post("/api/boletos/ler", json={"linha_digitavel": errada})
    assert r.status_code == 422
    assert "campo 1" in r.json()["detail"]
    assert cliente.post("/api/boletos/ler", json={"linha_digitavel": "123"}).status_code == 422


def test_calendario_ics(cliente):
    cliente.post("/api/parcelamentos", json={
        "descricao": "TV", "valor_total": "300", "quantidade": 2,
        "primeiro_vencimento": "2026-12-20"})
    r = cliente.get("/api/calendario.ics")
    assert r.headers["content-type"].startswith("text/calendar")
    assert r.text.count("BEGIN:VEVENT") == 2
    assert "SUMMARY:Pagar: TV (1/2) — R$ 150\\,00" in r.text
    assert "DTSTART;VALUE=DATE:20261220" in r.text


def test_pagina_inicial(cliente):
    r = cliente.get("/")
    assert r.status_code == 200
    assert "Boletos" in r.text
    assert cliente.get("/static/app.js").status_code == 200


def test_somar_meses():
    assert main.somar_meses(date(2027, 1, 31), 1) == date(2027, 2, 28)
    assert main.somar_meses(date(2026, 12, 15), 1) == date(2027, 1, 15)
    assert main.somar_meses(date(2028, 1, 31), 1) == date(2028, 2, 29)
    assert main.somar_meses(date(2026, 11, 10), 14) == date(2028, 1, 10)
