"""Agendamento de boletos e parcelas — API FastAPI + interface web."""

import asyncio
import calendar
import logging
import os
import uuid
from contextlib import asynccontextmanager
from datetime import UTC, date, datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from enum import Enum
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator, model_validator

from . import lembretes
from .db import conexao, iniciar_banco
from .linha_digitavel import LinhaDigitavelInvalida, ler_linha_digitavel

STATIC = Path(__file__).parent / "static"
log = logging.getLogger("agendamento_boletos")


@asynccontextmanager
async def lifespan(_: FastAPI):
    iniciar_banco()
    tarefa = None
    if lembretes.carregar_config().ativo:
        tarefa = asyncio.create_task(agendador_lembretes())
    yield
    if tarefa:
        tarefa.cancel()


app = FastAPI(
    title="Agendamento de Boletos e Parcelas",
    description="Cadastre boletos, gere parcelamentos e agende pagamentos.",
    version="1.0.0",
    lifespan=lifespan,
)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


# ---------------------------------------------------------------- utilidades

def hoje() -> date:
    return datetime.now(lembretes.carregar_config().fuso).date()


def para_centavos(valor: Decimal) -> int:
    return int((valor * 100).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def para_reais(centavos: int) -> Decimal:
    return (Decimal(centavos) / 100).quantize(Decimal("0.01"))


def somar_meses(data: date, meses: int, dia: int | None = None) -> date:
    dia = dia or data.day
    total = data.month - 1 + meses
    ano, mes = data.year + total // 12, total % 12 + 1
    return date(ano, mes, min(dia, calendar.monthrange(ano, mes)[1]))


def intervalo_mes(mes: str) -> tuple[date, date]:
    try:
        inicio = datetime.strptime(mes, "%Y-%m").date()
    except ValueError:
        raise HTTPException(422, "Use o formato AAAA-MM para o mês.") from None
    return inicio, somar_meses(inicio, 1) - timedelta(days=1)


# ------------------------------------------------------------------ modelos

class Status(str, Enum):
    pago = "pago"
    atrasado = "atrasado"
    vence_hoje = "vence_hoje"
    agendado = "agendado"
    a_vencer = "a_vencer"


Valor = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]


class ContaBase(BaseModel):
    descricao: str = Field(min_length=1, max_length=120)
    beneficiario: str | None = Field(default=None, max_length=120)
    categoria: str | None = Field(default=None, max_length=60)
    observacao: str | None = Field(default=None, max_length=500)


class ContaNova(ContaBase):
    valor: Valor
    vencimento: date
    linha_digitavel: str | None = None
    agendado_para: date | None = None

    @field_validator("linha_digitavel")
    @classmethod
    def so_digitos(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return "".join(c for c in v if c.isdigit()) or None


class ContaAlteracao(BaseModel):
    descricao: str | None = Field(default=None, min_length=1, max_length=120)
    beneficiario: str | None = Field(default=None, max_length=120)
    categoria: str | None = Field(default=None, max_length=60)
    observacao: str | None = Field(default=None, max_length=500)
    valor: Valor | None = None
    vencimento: date | None = None
    linha_digitavel: str | None = None


class Conta(ContaBase):
    id: int
    valor: Decimal
    vencimento: date
    linha_digitavel: str | None
    agendado_para: date | None
    pago_em: date | None
    parcelamento_id: str | None
    parcela_numero: int | None
    parcela_total: int | None
    status: Status
    dias_para_vencer: int


class ParcelamentoNovo(ContaBase):
    quantidade: int = Field(ge=1, le=120, description="Número de parcelas")
    valor_total: Valor | None = Field(
        default=None, description="Valor total, dividido entre as parcelas"
    )
    valor_parcela: Valor | None = Field(
        default=None, description="Valor fixo de cada parcela"
    )
    primeiro_vencimento: date
    intervalo_meses: int = Field(default=1, ge=1, le=12)
    agendar_no_vencimento: bool = Field(
        default=False, description="Agenda cada parcela para o dia do vencimento"
    )

    @model_validator(mode="after")
    def um_valor(self):
        if (self.valor_total is None) == (self.valor_parcela is None):
            raise ValueError("Informe valor_total ou valor_parcela (apenas um).")
        return self


class Parcelamento(BaseModel):
    id: str
    descricao: str
    beneficiario: str | None
    quantidade: int
    pagas: int
    valor_total: Decimal
    valor_pago: Decimal
    proximo_vencimento: date | None
    parcelas: list[Conta]


class Agendamento(BaseModel):
    data: date


class Pagamento(BaseModel):
    data: date | None = None


class LeituraBoleto(BaseModel):
    linha_digitavel: str


class DadosLidos(BaseModel):
    linha_digitavel: str
    banco: str
    valor: Decimal
    vencimento: date | None


class Resumo(BaseModel):
    mes: str
    total_mes: Decimal
    pago_mes: Decimal
    em_aberto_mes: Decimal
    agendado_mes: Decimal
    atrasados_quantidade: int
    atrasados_valor: Decimal
    proximos_7_dias_quantidade: int
    proximos_7_dias_valor: Decimal
    por_categoria: dict[str, Decimal]


# ------------------------------------------------------------------- regras

def calcular_status(linha) -> Status:
    if linha["pago_em"]:
        return Status.pago
    vencimento = date.fromisoformat(linha["vencimento"])
    if vencimento < hoje():
        return Status.atrasado
    if linha["agendado_para"]:
        return Status.agendado
    if vencimento == hoje():
        return Status.vence_hoje
    return Status.a_vencer


def montar_conta(linha) -> Conta:
    vencimento = date.fromisoformat(linha["vencimento"])
    return Conta(
        id=linha["id"],
        descricao=linha["descricao"],
        beneficiario=linha["beneficiario"],
        categoria=linha["categoria"],
        observacao=linha["observacao"],
        valor=para_reais(linha["valor_centavos"]),
        vencimento=vencimento,
        linha_digitavel=linha["linha_digitavel"],
        agendado_para=linha["agendado_para"],
        pago_em=linha["pago_em"],
        parcelamento_id=linha["parcelamento_id"],
        parcela_numero=linha["parcela_numero"],
        parcela_total=linha["parcela_total"],
        status=calcular_status(linha),
        dias_para_vencer=(vencimento - hoje()).days,
    )


def buscar(con, conta_id: int):
    linha = con.execute("SELECT * FROM contas WHERE id = ?", (conta_id,)).fetchone()
    if linha is None:
        raise HTTPException(404, "Conta não encontrada.")
    return linha


def dividir(total_centavos: int, quantidade: int) -> list[int]:
    """Divide em parcelas iguais; os centavos que sobram vão para a 1ª parcela."""
    base, resto = divmod(total_centavos, quantidade)
    return [base + resto] + [base] * (quantidade - 1)


# ------------------------------------------------------------------- rotas

@app.get("/", include_in_schema=False)
def pagina_inicial():
    return FileResponse(STATIC / "index.html")


@app.get("/api/contas", response_model=list[Conta], tags=["contas"])
def listar_contas(
    status: Status | None = None,
    mes: Annotated[str | None, Query(description="AAAA-MM")] = None,
    busca: str | None = None,
    categoria: str | None = None,
    parcelamento_id: str | None = None,
):
    sql, args = "SELECT * FROM contas WHERE 1=1", []
    if mes:
        inicio, fim = intervalo_mes(mes)
        sql += " AND vencimento BETWEEN ? AND ?"
        args += [inicio.isoformat(), fim.isoformat()]
    if busca:
        sql += " AND (descricao LIKE ? OR beneficiario LIKE ? OR observacao LIKE ?)"
        args += [f"%{busca}%"] * 3
    if categoria:
        sql += " AND categoria = ?"
        args.append(categoria)
    if parcelamento_id:
        sql += " AND parcelamento_id = ?"
        args.append(parcelamento_id)
    sql += " ORDER BY vencimento, id"
    with conexao() as con:
        contas = [montar_conta(l) for l in con.execute(sql, args).fetchall()]
    if status:
        contas = [c for c in contas if c.status == status]
    return contas


@app.post("/api/contas", response_model=Conta, status_code=201, tags=["contas"])
def criar_conta(dados: ContaNova):
    with conexao() as con:
        cur = con.execute(
            """INSERT INTO contas (descricao, beneficiario, categoria, observacao,
               valor_centavos, vencimento, linha_digitavel, agendado_para)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (dados.descricao, dados.beneficiario, dados.categoria, dados.observacao,
             para_centavos(dados.valor), dados.vencimento.isoformat(),
             dados.linha_digitavel,
             dados.agendado_para.isoformat() if dados.agendado_para else None),
        )
        return montar_conta(buscar(con, cur.lastrowid))


@app.get("/api/contas/{conta_id}", response_model=Conta, tags=["contas"])
def obter_conta(conta_id: int):
    with conexao() as con:
        return montar_conta(buscar(con, conta_id))


@app.patch("/api/contas/{conta_id}", response_model=Conta, tags=["contas"])
def alterar_conta(conta_id: int, dados: ContaAlteracao):
    campos = dados.model_dump(exclude_unset=True)
    if "valor" in campos:
        campos["valor_centavos"] = para_centavos(campos.pop("valor"))
    if "vencimento" in campos:
        campos["vencimento"] = campos["vencimento"].isoformat()
    with conexao() as con:
        buscar(con, conta_id)
        if campos:
            sets = ", ".join(f"{k} = ?" for k in campos)
            con.execute(f"UPDATE contas SET {sets} WHERE id = ?",
                        [*campos.values(), conta_id])
        return montar_conta(buscar(con, conta_id))


@app.delete("/api/contas/{conta_id}", status_code=204, tags=["contas"])
def excluir_conta(conta_id: int):
    with conexao() as con:
        buscar(con, conta_id)
        con.execute("DELETE FROM contas WHERE id = ?", (conta_id,))


@app.post("/api/contas/{conta_id}/agendar", response_model=Conta, tags=["pagamentos"])
def agendar(conta_id: int, dados: Agendamento):
    with conexao() as con:
        if buscar(con, conta_id)["pago_em"]:
            raise HTTPException(409, "Esta conta já foi paga.")
        con.execute("UPDATE contas SET agendado_para = ? WHERE id = ?",
                    (dados.data.isoformat(), conta_id))
        return montar_conta(buscar(con, conta_id))


@app.delete("/api/contas/{conta_id}/agendar", response_model=Conta, tags=["pagamentos"])
def cancelar_agendamento(conta_id: int):
    with conexao() as con:
        buscar(con, conta_id)
        con.execute("UPDATE contas SET agendado_para = NULL WHERE id = ?", (conta_id,))
        return montar_conta(buscar(con, conta_id))


@app.post("/api/contas/{conta_id}/pagar", response_model=Conta, tags=["pagamentos"])
def pagar(conta_id: int, dados: Pagamento | None = None):
    data = (dados.data if dados and dados.data else hoje()).isoformat()
    with conexao() as con:
        buscar(con, conta_id)
        con.execute("UPDATE contas SET pago_em = ? WHERE id = ?", (data, conta_id))
        return montar_conta(buscar(con, conta_id))


@app.delete("/api/contas/{conta_id}/pagar", response_model=Conta, tags=["pagamentos"])
def desfazer_pagamento(conta_id: int):
    with conexao() as con:
        buscar(con, conta_id)
        con.execute("UPDATE contas SET pago_em = NULL WHERE id = ?", (conta_id,))
        return montar_conta(buscar(con, conta_id))


@app.post("/api/parcelamentos", response_model=Parcelamento, status_code=201,
          tags=["parcelamentos"])
def criar_parcelamento(dados: ParcelamentoNovo):
    if dados.valor_total is not None:
        total = para_centavos(dados.valor_total)
        if total < dados.quantidade:
            raise HTTPException(422, "Valor total menor que o número de parcelas.")
        valores = dividir(total, dados.quantidade)
    else:
        valores = [para_centavos(dados.valor_parcela)] * dados.quantidade

    grupo = uuid.uuid4().hex[:12]
    dia = dados.primeiro_vencimento.day
    with conexao() as con:
        for i, valor in enumerate(valores):
            venc = somar_meses(dados.primeiro_vencimento, i * dados.intervalo_meses, dia)
            con.execute(
                """INSERT INTO contas (descricao, beneficiario, categoria, observacao,
                   valor_centavos, vencimento, agendado_para, parcelamento_id,
                   parcela_numero, parcela_total)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (dados.descricao, dados.beneficiario, dados.categoria,
                 dados.observacao, valor, venc.isoformat(),
                 venc.isoformat() if dados.agendar_no_vencimento else None,
                 grupo, i + 1, dados.quantidade),
            )
    return obter_parcelamento(grupo)


def _montar_parcelamento(grupo: str, parcelas: list[Conta]) -> Parcelamento:
    abertas = [p for p in parcelas if p.status != Status.pago]
    return Parcelamento(
        id=grupo,
        descricao=parcelas[0].descricao,
        beneficiario=parcelas[0].beneficiario,
        quantidade=len(parcelas),
        pagas=len(parcelas) - len(abertas),
        valor_total=sum((p.valor for p in parcelas), Decimal("0.00")),
        valor_pago=sum((p.valor for p in parcelas if p.status == Status.pago),
                       Decimal("0.00")),
        proximo_vencimento=abertas[0].vencimento if abertas else None,
        parcelas=parcelas,
    )


@app.get("/api/parcelamentos", response_model=list[Parcelamento], tags=["parcelamentos"])
def listar_parcelamentos():
    grupos: dict[str, list[Conta]] = {}
    for conta in listar_contas(parcelamento_id=None):
        if conta.parcelamento_id:
            grupos.setdefault(conta.parcelamento_id, []).append(conta)
    for parcelas in grupos.values():
        parcelas.sort(key=lambda p: p.parcela_numero or 0)
    return [_montar_parcelamento(g, p) for g, p in grupos.items()]


@app.get("/api/parcelamentos/{grupo}", response_model=Parcelamento,
         tags=["parcelamentos"])
def obter_parcelamento(grupo: str):
    parcelas = listar_contas(parcelamento_id=grupo)
    if not parcelas:
        raise HTTPException(404, "Parcelamento não encontrado.")
    parcelas.sort(key=lambda p: p.parcela_numero or 0)
    return _montar_parcelamento(grupo, parcelas)


@app.delete("/api/parcelamentos/{grupo}", status_code=204, tags=["parcelamentos"])
def excluir_parcelamento(grupo: str):
    with conexao() as con:
        cur = con.execute("DELETE FROM contas WHERE parcelamento_id = ?", (grupo,))
        if cur.rowcount == 0:
            raise HTTPException(404, "Parcelamento não encontrado.")


@app.post("/api/boletos/ler", response_model=DadosLidos, tags=["boletos"])
def ler_boleto(dados: LeituraBoleto):
    """Lê a linha digitável e devolve banco, valor e vencimento."""
    try:
        lido = ler_linha_digitavel(dados.linha_digitavel, hoje())
    except LinhaDigitavelInvalida as erro:
        raise HTTPException(422, str(erro)) from None
    return DadosLidos(linha_digitavel=lido.linha_digitavel, banco=lido.banco,
                      valor=para_reais(lido.valor_centavos),
                      vencimento=lido.vencimento)


@app.get("/api/resumo", response_model=Resumo, tags=["resumo"])
def resumo(mes: Annotated[str | None, Query(description="AAAA-MM")] = None):
    mes = mes or hoje().strftime("%Y-%m")
    do_mes = listar_contas(mes=mes)
    todas = listar_contas()
    limite = hoje() + timedelta(days=7)
    atrasados = [c for c in todas if c.status == Status.atrasado]
    proximos = [c for c in todas if c.status != Status.pago
                and hoje() <= c.vencimento <= limite]

    def soma(contas):
        return sum((c.valor for c in contas), Decimal("0.00"))

    categorias: dict[str, Decimal] = {}
    for c in do_mes:
        chave = c.categoria or "Sem categoria"
        categorias[chave] = categorias.get(chave, Decimal("0.00")) + c.valor

    return Resumo(
        mes=mes,
        total_mes=soma(do_mes),
        pago_mes=soma(c for c in do_mes if c.status == Status.pago),
        em_aberto_mes=soma(c for c in do_mes if c.status != Status.pago),
        agendado_mes=soma(c for c in do_mes if c.status == Status.agendado),
        atrasados_quantidade=len(atrasados),
        atrasados_valor=soma(atrasados),
        proximos_7_dias_quantidade=len(proximos),
        proximos_7_dias_valor=soma(proximos),
        por_categoria=categorias,
    )


@app.get("/api/calendario.ics", tags=["resumo"])
def calendario():
    """Contas em aberto no formato iCalendar, com lembrete 1 dia antes."""
    def esc(texto: str) -> str:
        return (texto.replace("\\", "\\\\").replace(";", "\\;")
                .replace(",", "\\,").replace("\n", "\\n"))

    carimbo = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    linhas = ["BEGIN:VCALENDAR", "VERSION:2.0",
              "PRODID:-//agendamento-boletos//PT-BR", "CALSCALE:GREGORIAN"]
    for c in listar_contas():
        if c.status == Status.pago:
            continue
        dia = c.agendado_para or c.vencimento
        titulo = f"Pagar: {c.descricao}"
        if c.parcela_total:
            titulo += f" ({c.parcela_numero}/{c.parcela_total})"
        valor = f"R$ {c.valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
        linhas += [
            "BEGIN:VEVENT",
            f"UID:conta-{c.id}@agendamento-boletos",
            f"DTSTAMP:{carimbo}",
            f"DTSTART;VALUE=DATE:{dia:%Y%m%d}",
            f"DTEND;VALUE=DATE:{dia + timedelta(days=1):%Y%m%d}",
            f"SUMMARY:{esc(titulo + ' — ' + valor)}",
            f"DESCRIPTION:{esc(f'Vencimento {c.vencimento:%d/%m/%Y}')}",
            "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY",
            f"DESCRIPTION:{esc(titulo)}", "END:VALARM",
            "END:VEVENT",
        ]
    linhas.append("END:VCALENDAR")
    return Response("\r\n".join(linhas) + "\r\n", media_type="text/calendar",
                    headers={"Content-Disposition":
                             'attachment; filename="boletos.ics"'})


# --------------------------------------------------------------- lembretes

class EnvioLembrete(BaseModel):
    data: date
    canal: str
    sucesso: bool
    detalhe: str | None
    automatico: bool
    criado_em: str


class ConfigLembrete(BaseModel):
    ativo: bool
    hora: str
    fuso: str
    dias_antes: int
    sempre: bool
    canais: list[str]
    email_para: list[str]


class PreviaLembrete(BaseModel):
    assunto: str
    texto: str
    quantidade: int
    total: Decimal
    sera_enviado: bool


class SituacaoLembretes(BaseModel):
    configuracao: ConfigLembrete
    previa: PreviaLembrete
    enviado_hoje: bool
    ultimos_envios: list[EnvioLembrete]


def lembrete_ja_enviado(dia: date) -> bool:
    """Há envio automático bem-sucedido (ou dispensado) para o dia?"""
    with conexao() as con:
        return con.execute(
            "SELECT 1 FROM lembretes_envios WHERE data = ? AND sucesso = 1 "
            "AND automatico = 1", (dia.isoformat(),)).fetchone() is not None


def _registrar(dia: date, canal: str, sucesso: bool, detalhe: str | None,
               automatico: bool) -> EnvioLembrete:
    with conexao() as con:
        cur = con.execute(
            "INSERT INTO lembretes_envios (data, canal, sucesso, detalhe, automatico) "
            "VALUES (?, ?, ?, ?, ?)",
            (dia.isoformat(), canal, int(sucesso), detalhe, int(automatico)))
        linha = con.execute("SELECT * FROM lembretes_envios WHERE id = ?",
                            (cur.lastrowid,)).fetchone()
    return EnvioLembrete(**{k: linha[k] for k in linha.keys() if k != "id"})


def enviar_lembretes(automatico: bool = True) -> list[EnvioLembrete]:
    """Monta o lembrete do dia e envia por todos os canais configurados."""
    cfg = lembretes.carregar_config()
    dia = hoje()
    if not cfg.canais:
        return [_registrar(dia, "-", False, "Nenhum canal configurado.", automatico)]
    lem = lembretes.montar_lembrete(listar_contas(), dia, cfg.dias_antes)
    if automatico and lem.vazio and not cfg.sempre:
        return [_registrar(dia, "-", True, "Nada a lembrar hoje; envio dispensado.",
                           automatico)]
    resultados = []
    for canal in cfg.canais:
        try:
            lembretes.CANAIS[canal](cfg, lem, os.environ.get("APP_URL"))
            resultados.append(_registrar(dia, canal, True, lem.assunto, automatico))
        except Exception as erro:  # registra e segue para o próximo canal
            log.exception("Falha ao enviar lembrete por %s", canal)
            resultados.append(_registrar(dia, canal, False, str(erro)[:300], automatico))
    return resultados


async def agendador_lembretes() -> None:
    """Envia o lembrete uma vez por dia no horário configurado.

    Se o app estiver desligado no horário, envia assim que voltar (no mesmo dia).
    Se o envio falhar, tenta de novo a cada hora até dar certo.
    """
    while True:
        try:
            cfg = lembretes.carregar_config()
            agora = datetime.now(cfg.fuso)
            alvo = datetime.combine(agora.date(), cfg.hora, tzinfo=cfg.fuso)
            if agora >= alvo:
                if cfg.canais and not lembrete_ja_enviado(agora.date()):
                    await asyncio.to_thread(enviar_lembretes)
                alvo += timedelta(days=1)
            espera = (alvo - datetime.now(cfg.fuso)).total_seconds()
        except Exception:
            log.exception("Erro no agendador de lembretes")
            espera = 3600
        await asyncio.sleep(max(30, min(espera, 3600)))


@app.get("/api/lembretes", response_model=SituacaoLembretes, tags=["lembretes"])
def situacao_lembretes():
    cfg = lembretes.carregar_config()
    lem = lembretes.montar_lembrete(listar_contas(), hoje(), cfg.dias_antes)
    with conexao() as con:
        envios = con.execute(
            "SELECT * FROM lembretes_envios ORDER BY id DESC LIMIT 10").fetchall()
    return SituacaoLembretes(
        configuracao=ConfigLembrete(
            ativo=cfg.ativo, hora=cfg.hora.strftime("%H:%M"), fuso=str(cfg.fuso),
            dias_antes=cfg.dias_antes, sempre=cfg.sempre, canais=cfg.canais,
            email_para=cfg.email_para),
        previa=PreviaLembrete(
            assunto=lem.assunto, texto=lembretes.texto_simples(lem),
            quantidade=lem.quantidade, total=lem.total,
            sera_enviado=bool(cfg.canais) and (not lem.vazio or cfg.sempre)),
        enviado_hoje=lembrete_ja_enviado(hoje()),
        ultimos_envios=[EnvioLembrete(**{k: e[k] for k in e.keys() if k != "id"})
                        for e in envios],
    )


@app.post("/api/lembretes/enviar", response_model=list[EnvioLembrete],
          tags=["lembretes"])
def enviar_lembrete_agora():
    """Envia o lembrete de hoje agora (teste ou reenvio)."""
    if not lembretes.carregar_config().canais:
        raise HTTPException(409, "Configure e-mail ou Telegram para enviar lembretes.")
    return enviar_lembretes(automatico=False)
