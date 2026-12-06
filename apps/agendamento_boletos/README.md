# Agendamento de Boletos e Parcelas

Aplicativo web (FastAPI + SQLite) para organizar boletos e compras parceladas:
cadastrar contas, gerar parcelas automaticamente, agendar e registrar pagamentos.

![Tela principal](docs/tela.png)

## Funcionalidades

- **Boletos**: descrição, beneficiário, categoria, valor, vencimento, observação e linha digitável.
- **Leitura da linha digitável** (47 dígitos): confere os dígitos verificadores e preenche
  valor e vencimento sozinho (já considera a mudança do fator de vencimento de 22/02/2025).
- **Parcelamentos**: informe o valor total (dividido entre as parcelas, centavos de sobra
  na 1ª) ou o valor de cada parcela; quantidade de 1 a 120; intervalo de 1, 2, 3, 6 ou
  12 meses. Vencimentos em dia 29–31 se ajustam ao último dia do mês. Prévia antes de gerar.
- **Agendamento**: agende a data de pagamento de cada conta (ou de todas as parcelas
  de uma vez), cancele, registre o pagamento e desfaça se precisar.
- **Situação automática**: atrasada, vence hoje, agendada, a vencer, paga.
- **Resumo do mês**: total, pago, em aberto, agendado, próximos 7 dias e atrasadas.
- **Exportar calendário (.ics)**: contas em aberto com lembrete 1 dia antes, para
  Google Agenda, Outlook ou o calendário do celular.
- Filtros por situação, busca por texto, navegação entre meses e modo escuro automático.

## Como rodar

```bash
cd apps/agendamento_boletos
pip install "fastapi[standard]"
fastapi dev app/main.py        # ou: uvicorn app.main:app --reload
```

Abra <http://localhost:8000>. A documentação interativa da API fica em
<http://localhost:8000/docs>.

O banco é o arquivo `boletos.db` na pasta atual; para usar outro caminho, defina
`BOLETOS_DB=/caminho/arquivo.db`.

## Testes

```bash
pip install pytest httpx
python -m pytest
```

## API

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/contas?mes=AAAA-MM&status=&busca=&categoria=` | Lista contas |
| POST | `/api/contas` | Cria boleto |
| GET / PATCH / DELETE | `/api/contas/{id}` | Consulta, altera, exclui |
| POST / DELETE | `/api/contas/{id}/agendar` | Agenda (`{"data": "AAAA-MM-DD"}`) / cancela |
| POST / DELETE | `/api/contas/{id}/pagar` | Registra pagamento / desfaz |
| GET / POST | `/api/parcelamentos` | Lista / gera parcelas |
| GET / DELETE | `/api/parcelamentos/{id}` | Consulta / exclui com todas as parcelas |
| POST | `/api/boletos/ler` | Lê a linha digitável |
| GET | `/api/resumo?mes=AAAA-MM` | Totais do mês |
| GET | `/api/calendario.ics` | Exporta calendário |

> O app **organiza e lembra** os pagamentos; ele não se conecta ao banco nem paga
> boletos sozinho. "Agendar" aqui registra a data em que você pretende pagar.
