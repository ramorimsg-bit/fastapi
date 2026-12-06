"""Lembrete diário de contas: monta a mensagem e envia por e-mail e/ou Telegram.

Configuração por variáveis de ambiente (veja o README):

    LEMBRETE_ATIVO        1 (padrão) liga o envio automático; 0 desliga
    LEMBRETE_HORA         horário do envio diário, HH:MM (padrão 08:00)
    LEMBRETE_FUSO         fuso horário (padrão America/Sao_Paulo)
    LEMBRETE_DIAS_ANTES   avisar contas que vencem em até N dias (padrão 3)
    LEMBRETE_SEMPRE       1 envia mesmo sem contas a lembrar (padrão 0)

    SMTP_HOST, SMTP_PORT (587), SMTP_USUARIO, SMTP_SENHA,
    LEMBRETE_EMAIL_DE (padrão = SMTP_USUARIO), LEMBRETE_EMAIL_PARA (vírgulas)

    TELEGRAM_TOKEN, TELEGRAM_CHAT_ID
"""

import json
import os
import smtplib
import ssl
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import date, time, timedelta
from decimal import Decimal
from email.message import EmailMessage
from html import escape
from zoneinfo import ZoneInfo


# ----------------------------------------------------------- configuração

@dataclass
class Config:
    ativo: bool = True
    hora: time = time(8, 0)
    fuso: ZoneInfo = field(default_factory=lambda: ZoneInfo("America/Sao_Paulo"))
    dias_antes: int = 3
    sempre: bool = False
    smtp_host: str | None = None
    smtp_porta: int = 587
    smtp_usuario: str | None = None
    smtp_senha: str | None = None
    email_de: str | None = None
    email_para: list[str] = field(default_factory=list)
    telegram_token: str | None = None
    telegram_chat_id: str | None = None

    @property
    def email_configurado(self) -> bool:
        return bool(self.smtp_host and self.email_para)

    @property
    def telegram_configurado(self) -> bool:
        return bool(self.telegram_token and self.telegram_chat_id)

    @property
    def canais(self) -> list[str]:
        return ([*(["email"] if self.email_configurado else []),
                 *(["telegram"] if self.telegram_configurado else [])])


def carregar_config(env: dict[str, str] | None = None) -> Config:
    env = os.environ if env is None else env
    h, m = (env.get("LEMBRETE_HORA") or "08:00").split(":")
    usuario = env.get("SMTP_USUARIO") or None
    return Config(
        ativo=env.get("LEMBRETE_ATIVO", "1") != "0",
        hora=time(int(h), int(m)),
        fuso=ZoneInfo(env.get("LEMBRETE_FUSO") or "America/Sao_Paulo"),
        dias_antes=int(env.get("LEMBRETE_DIAS_ANTES") or 3),
        sempre=env.get("LEMBRETE_SEMPRE", "0") == "1",
        smtp_host=env.get("SMTP_HOST") or None,
        smtp_porta=int(env.get("SMTP_PORT") or 587),
        smtp_usuario=usuario,
        smtp_senha=env.get("SMTP_SENHA") or None,
        email_de=env.get("LEMBRETE_EMAIL_DE") or usuario,
        email_para=[e.strip() for e in (env.get("LEMBRETE_EMAIL_PARA") or "").split(",")
                    if e.strip()],
        telegram_token=env.get("TELEGRAM_TOKEN") or None,
        telegram_chat_id=env.get("TELEGRAM_CHAT_ID") or None,
    )


# ---------------------------------------------------------------- mensagem

GRUPOS = [
    ("atrasadas", "🔴 Atrasadas"),
    ("pagar_hoje", "🟠 Pagar hoje"),
    ("proximas", "🔵 Próximos dias"),
]


@dataclass
class Lembrete:
    data: date
    grupos: dict[str, list]  # chave do grupo -> contas
    total: Decimal

    @property
    def vazio(self) -> bool:
        return not any(self.grupos.values())

    @property
    def quantidade(self) -> int:
        return sum(len(v) for v in self.grupos.values())

    @property
    def assunto(self) -> str:
        if self.vazio:
            return f"Boletos {self.data:%d/%m}: nada a pagar nos próximos dias"
        partes = []
        if n := len(self.grupos["atrasadas"]):
            partes.append(f"{n} atrasada(s)")
        if n := len(self.grupos["pagar_hoje"]):
            partes.append(f"{n} para hoje")
        if n := len(self.grupos["proximas"]):
            partes.append(f"{n} nos próximos dias")
        return f"Boletos {self.data:%d/%m}: " + ", ".join(partes)


def reais(valor) -> str:
    texto = f"{valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return f"R$ {texto}"


def montar_lembrete(contas, hoje: date, dias_antes: int) -> Lembrete:
    """Separa as contas em aberto em atrasadas, para hoje e próximas."""
    limite = hoje + timedelta(days=dias_antes)
    grupos = {"atrasadas": [], "pagar_hoje": [], "proximas": []}
    for c in contas:
        if c.pago_em:
            continue
        if c.vencimento < hoje:
            grupos["atrasadas"].append(c)
        elif c.vencimento == hoje or c.agendado_para == hoje:
            grupos["pagar_hoje"].append(c)
        elif c.vencimento <= limite:
            grupos["proximas"].append(c)
    for lista in grupos.values():
        lista.sort(key=lambda c: (c.vencimento, c.id))
    total = sum((c.valor for lista in grupos.values() for c in lista), Decimal("0.00"))
    return Lembrete(data=hoje, grupos=grupos, total=total)


def _nome(c) -> str:
    nome = c.descricao
    if c.parcela_total:
        nome += f" ({c.parcela_numero}/{c.parcela_total})"
    return nome


def _detalhe(c, hoje: date) -> str:
    dias = (c.vencimento - hoje).days
    if dias < 0:
        prazo = f"venceu {c.vencimento:%d/%m} ({-dias} dia(s) de atraso)"
    elif dias == 0:
        prazo = "vence hoje"
    elif dias == 1:
        prazo = f"vence amanhã ({c.vencimento:%d/%m})"
    else:
        prazo = f"vence {c.vencimento:%d/%m} (em {dias} dias)"
    if c.agendado_para:
        prazo += (" · agendada para hoje" if c.agendado_para == hoje
                  else f" · agendada {c.agendado_para:%d/%m}")
    return prazo


def texto_simples(lem: Lembrete) -> str:
    if lem.vazio:
        return "Nenhuma conta atrasada ou vencendo nos próximos dias. 👍"
    linhas = []
    for chave, titulo in GRUPOS:
        if not lem.grupos[chave]:
            continue
        linhas.append(titulo)
        for c in lem.grupos[chave]:
            linhas.append(f"• {_nome(c)} — {reais(c.valor)} — {_detalhe(c, lem.data)}")
            if c.linha_digitavel:
                linhas.append(f"  Código: {c.linha_digitavel}")
        linhas.append("")
    linhas.append(f"Total: {reais(lem.total)}")
    return "\n".join(linhas)


def texto_html(lem: Lembrete, link: str | None = None) -> str:
    partes = [f"<h2 style='margin:0 0 12px'>{escape(lem.assunto)}</h2>"]
    if lem.vazio:
        partes.append("<p>Nenhuma conta atrasada ou vencendo nos próximos dias. 👍</p>")
    for chave, titulo in GRUPOS:
        if not lem.grupos[chave]:
            continue
        partes.append(f"<h3 style='margin:16px 0 6px'>{titulo}</h3><table cellpadding='6' "
                      "style='border-collapse:collapse;font-size:14px'>")
        for c in lem.grupos[chave]:
            codigo = (f"<br><code style='font-size:12px'>{c.linha_digitavel}</code>"
                      if c.linha_digitavel else "")
            partes.append(
                f"<tr style='border-bottom:1px solid #eee'><td><b>{escape(_nome(c))}</b>"
                f"<br><span style='color:#666'>{escape(_detalhe(c, lem.data))}</span>"
                f"{codigo}</td><td align='right'><b>{reais(c.valor)}</b></td></tr>")
        partes.append("</table>")
    if not lem.vazio:
        partes.append(f"<p><b>Total: {reais(lem.total)}</b></p>")
    if link:
        partes.append(f"<p><a href='{escape(link)}'>Abrir o app</a></p>")
    return ("<div style='font-family:system-ui,Arial,sans-serif;color:#1d2330'>"
            + "".join(partes) + "</div>")


# ------------------------------------------------------------------ canais

def enviar_email(cfg: Config, lem: Lembrete, link: str | None = None) -> None:
    msg = EmailMessage()
    msg["Subject"] = lem.assunto
    msg["From"] = cfg.email_de or cfg.email_para[0]
    msg["To"] = ", ".join(cfg.email_para)
    msg.set_content(texto_simples(lem) + (f"\n\nAbrir o app: {link}" if link else ""))
    msg.add_alternative(texto_html(lem, link), subtype="html")
    contexto = ssl.create_default_context()
    if cfg.smtp_porta == 465:
        servidor = smtplib.SMTP_SSL(cfg.smtp_host, cfg.smtp_porta, context=contexto,
                                    timeout=30)
    else:
        servidor = smtplib.SMTP(cfg.smtp_host, cfg.smtp_porta, timeout=30)
        servidor.starttls(context=contexto)
    with servidor:
        if cfg.smtp_usuario:
            servidor.login(cfg.smtp_usuario, cfg.smtp_senha or "")
        servidor.send_message(msg)


def enviar_telegram(cfg: Config, lem: Lembrete, link: str | None = None) -> None:
    texto = f"{lem.assunto}\n\n{texto_simples(lem)}"
    if link:
        texto += f"\n\n{link}"
    dados = urllib.parse.urlencode({"chat_id": cfg.telegram_chat_id,
                                    "text": texto[:4000]}).encode()
    url = f"https://api.telegram.org/bot{cfg.telegram_token}/sendMessage"
    with urllib.request.urlopen(url, data=dados, timeout=30) as resp:
        if not json.load(resp).get("ok"):
            raise RuntimeError("O Telegram recusou a mensagem.")


CANAIS = {"email": enviar_email, "telegram": enviar_telegram}
