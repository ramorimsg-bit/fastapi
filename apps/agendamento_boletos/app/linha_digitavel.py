"""Leitura da linha digitável de boletos bancários (47 dígitos).

Extrai valor e vencimento e confere os dígitos verificadores dos campos.
"""

from dataclasses import dataclass
from datetime import date, timedelta

# Base do fator de vencimento. Em 22/02/2025 o fator chegou a 9999 e
# reiniciou em 1000; por isso há duas bases possíveis.
BASE_ANTIGA = date(1997, 10, 7)
BASE_NOVA = date(2025, 2, 22)  # fator 1000


class LinhaDigitavelInvalida(ValueError):
    pass


@dataclass
class DadosBoleto:
    linha_digitavel: str
    banco: str
    valor_centavos: int
    vencimento: date | None


def _modulo10(numero: str) -> int:
    soma = 0
    peso = 2
    for digito in reversed(numero):
        parcial = int(digito) * peso
        soma += parcial // 10 + parcial % 10
        peso = 1 if peso == 2 else 2
    resto = soma % 10
    return 0 if resto == 0 else 10 - resto


def _vencimento(fator: int, referencia: date) -> date | None:
    if fator == 0:
        return None
    candidatos = [BASE_ANTIGA + timedelta(days=fator)]
    if fator >= 1000:
        candidatos.append(BASE_NOVA + timedelta(days=fator - 1000))
    # Escolhe a data mais próxima da data de referência.
    return min(candidatos, key=lambda d: abs((d - referencia).days))


def ler_linha_digitavel(texto: str, referencia: date | None = None) -> DadosBoleto:
    numeros = "".join(c for c in texto if c.isdigit())
    if len(numeros) != 47:
        raise LinhaDigitavelInvalida(
            "A linha digitável de boleto bancário deve ter 47 dígitos."
        )

    campos = [(numeros[0:9], numeros[9]), (numeros[10:20], numeros[20]),
              (numeros[21:31], numeros[31])]
    for indice, (campo, dv) in enumerate(campos, start=1):
        if _modulo10(campo) != int(dv):
            raise LinhaDigitavelInvalida(
                f"Dígito verificador do campo {indice} não confere."
            )

    fator = int(numeros[33:37])
    valor = int(numeros[37:47])
    return DadosBoleto(
        linha_digitavel=numeros,
        banco=numeros[0:3],
        valor_centavos=valor,
        vencimento=_vencimento(fator, referencia or date.today()),
    )
