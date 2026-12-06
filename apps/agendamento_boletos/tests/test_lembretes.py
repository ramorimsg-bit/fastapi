import asyncio
from datetime import date

import pytest

from app import lembretes, main
from tests.test_app import cliente  # noqa: F401  (fixture)

HOJE_REAL = main.hoje


def nova(cliente, desc, venc, valor="100", **extra):
    return cliente.post("/api/contas", json={
        "descricao": desc, "valor": valor, "vencimento": venc, **extra}).json()["id"]


@pytest.fixture
def telegram(monkeypatch):
    monkeypatch.setenv("TELEGRAM_TOKEN", "abc")
    monkeypatch.setenv("TELEGRAM_CHAT_ID", "123")
    enviados = []
    monkeypatch.setitem(lembretes.CANAIS, "telegram",
                        lambda cfg, lem, link: enviados.append(lem))
    return enviados


def test_agrupa_contas(cliente):
    nova(cliente, "Atrasada", "2026-12-01")
    nova(cliente, "Hoje", "2026-12-06")
    nova(cliente, "Agendada hoje", "2026-12-20", agendado_para="2026-12-06")
    nova(cliente, "Em 3 dias", "2026-12-09", linha_digitavel="1" * 47)
    nova(cliente, "Longe", "2026-12-25")
    paga = nova(cliente, "Paga", "2026-12-07")
    cliente.post(f"/api/contas/{paga}/pagar")

    lem = lembretes.montar_lembrete(main.listar_contas(), date(2026, 12, 6), 3)
    nomes = {k: [c.descricao for c in v] for k, v in lem.grupos.items()}
    assert nomes == {"atrasadas": ["Atrasada"],
                     "pagar_hoje": ["Hoje", "Agendada hoje"],
                     "proximas": ["Em 3 dias"]}
    assert str(lem.total) == "400.00"
    assert lem.assunto == ("Boletos 06/12: 1 atrasada(s), 2 para hoje, "
                           "1 nos próximos dias")
    texto = lembretes.texto_simples(lem)
    assert "• Atrasada — R$ 100,00 — venceu 01/12 (5 dia(s) de atraso)" in texto
    assert "vence 09/12 (em 3 dias)" in texto
    assert "Código: " + "1" * 47 in texto
    assert "Total: R$ 400,00" in texto
    assert "agendada para hoje" in lembretes.texto_html(lem)


def test_sem_canal(cliente):
    s = cliente.get("/api/lembretes").json()
    assert s["configuracao"]["canais"] == []
    assert s["previa"]["sera_enviado"] is False
    assert cliente.post("/api/lembretes/enviar").status_code == 409


def test_envio_manual_e_historico(cliente, telegram):
    nova(cliente, "Luz", "2026-12-07", valor="243.17")
    r = cliente.post("/api/lembretes/enviar").json()
    assert [(e["canal"], e["sucesso"], e["automatico"]) for e in r] == [
        ("telegram", True, False)]
    assert telegram[0].grupos["proximas"][0].descricao == "Luz"
    s = cliente.get("/api/lembretes").json()
    assert s["configuracao"]["canais"] == ["telegram"]
    assert s["ultimos_envios"][0]["canal"] == "telegram"
    # envio manual não conta como o envio automático do dia
    assert s["enviado_hoje"] is False


def test_falha_de_canal_e_registrada(cliente, monkeypatch, telegram):
    def falha(cfg, lem, link):
        raise RuntimeError("sem rede")
    monkeypatch.setitem(lembretes.CANAIS, "telegram", falha)
    nova(cliente, "Luz", "2026-12-06")
    r = main.enviar_lembretes()
    assert r[0].sucesso is False and r[0].detalhe == "sem rede"
    assert main.lembrete_ja_enviado(date(2026, 12, 6)) is False  # tentará de novo


def test_dia_sem_contas_dispensa_envio(cliente, telegram, monkeypatch):
    r = main.enviar_lembretes()
    assert r[0].canal == "-" and r[0].sucesso
    assert telegram == []
    assert main.lembrete_ja_enviado(date(2026, 12, 6)) is True

    monkeypatch.setenv("LEMBRETE_SEMPRE", "1")
    main.enviar_lembretes()
    assert telegram[0].vazio


def test_agendador_envia_uma_vez_por_dia(cliente, telegram, monkeypatch):
    nova(cliente, "Luz", "2026-12-06")
    monkeypatch.setenv("LEMBRETE_HORA", "00:00")
    monkeypatch.setattr(main, "hoje", HOJE_REAL)
    voltas = []

    async def dormir(segundos):
        voltas.append(segundos)
        if len(voltas) == 3:
            raise asyncio.CancelledError

    monkeypatch.setattr(main.asyncio, "sleep", dormir)
    with pytest.raises(asyncio.CancelledError):
        asyncio.run(main.agendador_lembretes())
    assert len(telegram) == 1  # três voltas, um único envio
    assert all(30 <= s <= 3600 for s in voltas)


def test_email(cliente, monkeypatch):
    monkeypatch.setenv("SMTP_HOST", "smtp.exemplo.com")
    monkeypatch.setenv("SMTP_USUARIO", "eu@exemplo.com")
    monkeypatch.setenv("SMTP_SENHA", "segredo")
    monkeypatch.setenv("LEMBRETE_EMAIL_PARA", "eu@exemplo.com, outro@exemplo.com")
    monkeypatch.setenv("APP_URL", "http://localhost:8000")
    chamadas = {}

    class SMTPFalso:
        def __init__(self, host, porta, timeout):
            chamadas["servidor"] = (host, porta)
        def starttls(self, context):
            chamadas["tls"] = True
        def login(self, usuario, senha):
            chamadas["login"] = (usuario, senha)
        def send_message(self, msg):
            chamadas["msg"] = msg
        def __enter__(self):
            return self
        def __exit__(self, *a):
            pass

    monkeypatch.setattr(lembretes.smtplib, "SMTP", SMTPFalso)
    nova(cliente, "Aluguel", "2026-12-06", valor="1850")
    r = cliente.post("/api/lembretes/enviar").json()
    assert r[0]["canal"] == "email" and r[0]["sucesso"]
    msg = chamadas["msg"]
    assert chamadas["servidor"] == ("smtp.exemplo.com", 587) and chamadas["tls"]
    assert chamadas["login"] == ("eu@exemplo.com", "segredo")
    assert msg["To"] == "eu@exemplo.com, outro@exemplo.com"
    assert msg["Subject"] == "Boletos 06/12: 1 para hoje"
    corpo = msg.get_body(("plain",)).get_content()
    assert "Aluguel — R$ 1.850,00 — vence hoje" in corpo
    assert "http://localhost:8000" in corpo


def test_config():
    cfg = lembretes.carregar_config({"LEMBRETE_HORA": "07:30", "LEMBRETE_DIAS_ANTES": "5",
                                     "TELEGRAM_TOKEN": "t", "TELEGRAM_CHAT_ID": "1"})
    assert cfg.hora.hour == 7 and cfg.hora.minute == 30
    assert cfg.dias_antes == 5 and cfg.canais == ["telegram"] and cfg.ativo
    assert lembretes.carregar_config({"LEMBRETE_ATIVO": "0"}).ativo is False
