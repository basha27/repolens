FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && pip install --no-cache-dir "psycopg[binary]>=3.2.0"

COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app
COPY cli ./cli
COPY pyproject.toml ./

RUN useradd -m repolens && chown -R repolens:repolens /app
USER repolens

EXPOSE 8000

CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
