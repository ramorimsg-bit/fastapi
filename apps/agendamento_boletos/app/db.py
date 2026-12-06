import os
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager

SCHEMA = """
CREATE TABLE IF NOT EXISTS contas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    descricao TEXT NOT NULL,
    beneficiario TEXT,
    categoria TEXT,
    valor_centavos INTEGER NOT NULL,
    vencimento TEXT NOT NULL,
    linha_digitavel TEXT,
    observacao TEXT,
    agendado_para TEXT,
    pago_em TEXT,
    parcelamento_id TEXT,
    parcela_numero INTEGER,
    parcela_total INTEGER,
    criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_contas_vencimento ON contas (vencimento);
CREATE INDEX IF NOT EXISTS idx_contas_parcelamento ON contas (parcelamento_id);
CREATE TABLE IF NOT EXISTS lembretes_envios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    data TEXT NOT NULL,
    canal TEXT NOT NULL,
    sucesso INTEGER NOT NULL,
    detalhe TEXT,
    automatico INTEGER NOT NULL DEFAULT 1,
    criado_em TEXT NOT NULL DEFAULT (datetime('now'))
);
"""


def caminho_banco() -> str:
    return os.environ.get("BOLETOS_DB", "boletos.db")


@contextmanager
def conexao() -> Iterator[sqlite3.Connection]:
    con = sqlite3.connect(caminho_banco())
    con.row_factory = sqlite3.Row
    try:
        yield con
        con.commit()
    finally:
        con.close()


def iniciar_banco() -> None:
    with conexao() as con:
        con.executescript(SCHEMA)
