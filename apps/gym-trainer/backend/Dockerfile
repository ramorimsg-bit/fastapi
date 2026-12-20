# Imagem para hospedar a API GymTrainer (Render, Railway, Fly.io, Cloud Run...).
FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir "fastapi[standard]>=0.115" "pydantic>=2.7" "anthropic>=0.40"
COPY app ./app
# Banco SQLite em volume persistente: monte um disco em /data para não perder os dados.
ENV GYM_DB=/data/gym_trainer.db
EXPOSE 8000
CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
