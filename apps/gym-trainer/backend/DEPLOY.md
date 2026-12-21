# Hospedar a API GymTrainer

A API precisa estar num endereço público (HTTPS) para o iPhone acessar. Qualquer serviço que rode imagens Docker serve (Render, Railway, Fly.io, Google Cloud Run).

1. Crie um serviço a partir da pasta `apps/gym-trainer/backend` (ela tem o `Dockerfile`).
2. Variáveis de ambiente:
   - `ANTHROPIC_API_KEY`: chave para o Coach responder com IA (opcional; sem ela, o Coach usa respostas padrão).
   - `GYM_DB`: já vem `/data/gym_trainer.db`. Monte um disco persistente em `/data`, senão os dados se perdem a cada deploy.
3. Confira se o serviço responde em `https://SEU-ENDERECO/health` com `{"status":"ok"}`.
4. No app, toque em **Hoje → menu de pessoas → Servidor** e cole o endereço (por exemplo `https://gymtrainer.onrender.com`).
