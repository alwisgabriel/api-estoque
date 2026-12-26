# Entre Prateleiras — API de Estoque e Pedidos

API REST para pequenos comércios, construída como projeto de portfólio e aprendizagem. O foco do MVP é manter o saldo consistente enquanto produtos recebem movimentações e pedidos são criados ou cancelados.

**English:** A TypeScript REST API for small retailers. It demonstrates transactional inventory updates, order creation and cancellation, PostgreSQL persistence, and JWT authentication.

![Diagrama da arquitetura](docs/architecture.svg)

## O que demonstra

- Cadastro e busca de produtos, com SKU único.
- Histórico permanente de entradas e saídas; o saldo é calculado a partir dessas movimentações.
- Pedidos com cópia do nome, SKU e preço dos produtos no momento da compra.
- Transações PostgreSQL com bloqueio de linhas para evitar vendas acima do saldo disponível.
- Cancelamento idempotente: a primeira chamada repõe o estoque; chamadas repetidas não duplicam a reposição.
- Login com senhas armazenadas em hash scrypt, JWT de 15 minutos e limite de tentativas.
- Testes de validação, rotas e fluxo transacional.

## Tecnologias

`Node.js 24` · `TypeScript` · `Fastify 5` · `PostgreSQL 17` · `Zod` · `JWT` · `Docker Compose`

## Rotas principais

| Método | Rota | Acesso |
| --- | --- | --- |
| `GET` | `/health` | Público |
| `POST` | `/auth/login` | Público; até 5 tentativas por minuto |
| `GET`, `POST` | `/products` | Bearer token |
| `POST`, `GET` | `/products/:productId/movements` | Bearer token |
| `GET` | `/products/:productId/stock` | Bearer token |
| `POST`, `GET` | `/orders` | Bearer token |
| `GET` | `/orders/:orderId` | Bearer token |
| `POST` | `/orders/:orderId/cancel` | Bearer token |

As listagens de produtos e pedidos aceitam filtros e paginação. Consulte os parâmetros e a arquitetura em [`docs/architecture.md`](docs/architecture.md).

## Rodar localmente

1. Instale Node.js 24 e Docker.
2. Copie `.env.example` para `.env`. Defina `POSTGRES_PASSWORD` e `DATABASE_URL` com a mesma senha aleatória; `openssl rand -hex 24` gera uma senha hexadecimal. Gere `JWT_SECRET` com `openssl rand -hex 32`.
3. Inicie o PostgreSQL e aplique as migrações:

   ```bash
   docker compose up -d database
   npm run db:migrate
   ```

4. Crie a primeira conta. A senha é digitada sem aparecer no terminal:

   ```bash
   read -r -p "E-mail: " NEW_USER_EMAIL
   read -r -s -p "Senha (mínimo 12 caracteres): " NEW_USER_PASSWORD
   printf '\n'
   export NEW_USER_EMAIL NEW_USER_PASSWORD
   npm run users:create
   unset NEW_USER_EMAIL NEW_USER_PASSWORD
   ```

5. Inicie a API:

   ```bash
   npm run dev
   ```

A API local fica em `http://127.0.0.1:3001`. Faça `POST /auth/login` com e-mail e senha; envie o token retornado em `Authorization: Bearer <token>` nas demais rotas.

## Verificações

```bash
npm test
npm run build
```

O teste de integração PostgreSQL pode ser executado com `npm run test:integration` quando `TEST_DATABASE_URL` aponta para um banco migrado de testes. Ele cria e remove registros temporários.

## Contêiner de produção

O `Dockerfile` gera uma imagem multi-stage e roda como usuário sem privilégios. O Compose mantém o banco sem porta pública e publica a API no loopback do servidor. Os passos de migração, criação de conta e inicialização estão em [`compose.production.yaml`](compose.production.yaml) e no guia de arquitetura.

Este é um projeto de demonstração, sem clientes, pagamento ou interface de loja. O Compose não configura backups; não use dados reais sem preparar backups e HTTPS.

## Links

- [Portfólio](https://alwisgabriel.vercel.app)
- [Arquitetura detalhada](docs/architecture.md)
- [Repositório no GitHub](https://github.com/alwisgabriel/api-estoque)
