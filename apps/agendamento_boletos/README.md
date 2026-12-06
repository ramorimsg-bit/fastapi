# Agendamento de Boletos e Parcelas

Aplicativo web (FastAPI + SQLite) para organizar boletos e compras parceladas:
cadastrar contas, gerar parcelas automaticamente, agendar e registrar pagamentos.

![Tela principal](docs/tela.png)

## Versão web publicada

A pasta `versao_web/` tem uma versão do app em um único arquivo HTML, publicada como
página do Claude (os dados ficam salvos na conta Claude). Ela não envia lembretes
automáticos: mostra o lembrete do dia ao abrir e tem o botão "Copiar lembrete".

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
- **Lembrete diário por e-mail e/ou Telegram**: todo dia, no horário escolhido, envia
  as contas atrasadas, as que vencem (ou estão agendadas) hoje e as que vencem nos
  próximos dias, com valor e linha digitável para copiar. Veja [Lembretes](#lembretes).
- **Exportar calendário (.ics)**: contas em aberto com lembrete 1 dia antes, para
  Google Agenda, Outlook ou o calendário do celular.
- Filtros por situação, busca por texto, navegação entre meses e modo escuro automático.

## Como rodar

```bash
cd apps/agendamento_boletos
pip install "fastapi[standard]" tzdata
fastapi dev app/main.py        # ou: uvicorn app.main:app --reload
```

Abra <http://localhost:8000>. A documentação interativa da API fica em
<http://localhost:8000/docs>.

O banco é o arquivo `boletos.db` na pasta atual; para usar outro caminho, defina
`BOLETOS_DB=/caminho/arquivo.db`.

## Lembretes

O app envia **um lembrete por dia** no horário definido (padrão 08:00, horário de Brasília).

- Se não houver nada para lembrar, o envio do dia é pulado (para enviar sempre, use `LEMBRETE_SEMPRE=1`).
- Se o app estiver desligado no horário, o lembrete sai assim que ele for ligado no mesmo dia.
- Se o envio falhar (sem internet, senha errada), o app tenta de novo a cada hora.
- O botão **🔔 Lembretes** mostra a prévia de hoje e o histórico de envios, e tem a opção **Enviar agora** para testar.

> ⚠️ O app precisa estar **rodando** para enviar os lembretes. Para receber todo dia sem
> depender do seu computador, hospede o app num servidor (VPS, Render, Railway, etc.).

### E-mail (ex.: Gmail)

1. Ative a verificação em duas etapas na conta Google.
2. Crie uma **senha de app** em <https://myaccount.google.com/apppasswords>.
3. Defina as variáveis:

```bash
export SMTP_HOST=smtp.gmail.com
export SMTP_PORT=587
export SMTP_USUARIO=seu.email@gmail.com
export SMTP_SENHA="senha de app de 16 letras"
export LEMBRETE_EMAIL_PARA=seu.email@gmail.com   # vários: separados por vírgula
```

Outros provedores: Outlook/Hotmail `smtp.office365.com` (587); Yahoo `smtp.mail.yahoo.com` (465).

### Telegram

1. No Telegram, fale com **@BotFather**, envie `/newbot` e copie o token.
2. Mande qualquer mensagem para o seu bot novo.
3. Abra `https://api.telegram.org/bot<TOKEN>/getUpdates` e copie o número em `"chat":{"id": ...}`.

```bash
export TELEGRAM_TOKEN=123456:ABC...
export TELEGRAM_CHAT_ID=987654321
```

Se os dois estiverem configurados, o lembrete vai pelos dois.

### Outras opções

| Variável | Padrão | Para que serve |
|---|---|---|
| `LEMBRETE_HORA` | `08:00` | Horário do envio diário |
| `LEMBRETE_FUSO` | `America/Sao_Paulo` | Fuso horário |
| `LEMBRETE_DIAS_ANTES` | `3` | Avisar contas que vencem em até N dias |
| `LEMBRETE_SEMPRE` | `0` | `1` envia mesmo nos dias sem contas |
| `LEMBRETE_ATIVO` | `1` | `0` desliga o envio automático |
| `APP_URL` | — | Link do app incluído na mensagem |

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
| GET | `/api/lembretes` | Configuração, prévia de hoje e histórico de envios |
| POST | `/api/lembretes/enviar` | Envia o lembrete de hoje agora |

> O app **organiza e lembra** os pagamentos; ele não se conecta ao banco nem paga
> boletos sozinho. "Agendar" aqui registra a data em que você pretende pagar, e o
> lembrete diário avisa no dia.
