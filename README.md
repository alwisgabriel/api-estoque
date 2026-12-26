# API de estoque e pedidos

Projeto de aprendizagem para organizar produtos, registrar movimentações de estoque e validar pedidos.

## Arquitetura

O desenho da arquitetura, o papel de cada camada e o fluxo de uma requisição estão em [`docs/architecture.md`](docs/architecture.md). O diagrama visual está em [`docs/architecture.svg`](docs/architecture.svg).

## Iniciar em desenvolvimento

```bash
npm run dev
```

O servidor inicia em `http://127.0.0.1:3001`. A primeira rota, `GET /health`, responde com `{ "status": "ok" }` para indicar que a API está em execução.

## Banco de dados local

O PostgreSQL do projeto usa a porta local `5433` para coexistir com outros bancos na porta padrão. Copie `.env.example` para `.env` e substitua `POSTGRES_PASSWORD` e a senha em `DATABASE_URL` por uma senha local aleatória igual nos dois campos. Gere uma com `openssl rand -hex 24`. Inicie o PostgreSQL com `docker compose up -d` e aplique a estrutura com `npm run db:migrate`. Depois, inicie a API com `npm run dev`.

## Criar a versão compilada

```bash
npm run build
npm start
```
