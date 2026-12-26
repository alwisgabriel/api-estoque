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

O PostgreSQL do projeto usa a porta local `5433` para coexistir com outros bancos na porta padrão. Copie `.env.example` para `.env` e substitua `POSTGRES_PASSWORD` e a senha em `DATABASE_URL` por uma senha local aleatória igual nos dois campos. Gere uma com `openssl rand -hex 24`. Gere também um valor para `JWT_SECRET` com `openssl rand -hex 32`. Inicie o PostgreSQL com `docker compose up -d` e aplique a estrutura com `npm run db:migrate`.

Crie a primeira conta de acesso pelo terminal. O comando abaixo lê a senha sem mostrá-la na tela:

```bash
read -r -p "E-mail: " NEW_USER_EMAIL
read -r -s -p "Senha (mínimo 12 caracteres): " NEW_USER_PASSWORD
printf '\n'
export NEW_USER_EMAIL NEW_USER_PASSWORD
npm run users:create
unset NEW_USER_EMAIL NEW_USER_PASSWORD
```

Depois, inicie a API com `npm run dev`. `GET /health` e `POST /auth/login` são públicos; produtos, estoque e pedidos exigem um token Bearer obtido no login. O token expira em 15 minutos.

## Criar a versão compilada

```bash
npm run build
npm start
```

## Executar em um servidor com Docker

O `Dockerfile` gera uma imagem de produção com dependências de runtime e executa como usuário sem privilégios. O Compose de produção mantém o PostgreSQL em uma rede interna e publica a API apenas em `127.0.0.1:3001`, para um proxy HTTPS no mesmo servidor poder encaminhar as requisições.

Depois de configurar `.env` com senhas aleatórias (a senha PostgreSQL deve ser hexadecimal, conforme a seção anterior), prepare o banco e a conta:

```bash
docker compose -f compose.production.yaml run --rm api npm run db:migrate:prod
read -r -p "E-mail: " NEW_USER_EMAIL
read -r -s -p "Senha (mínimo 12 caracteres): " NEW_USER_PASSWORD
printf '\n'
export NEW_USER_EMAIL NEW_USER_PASSWORD
docker compose -f compose.production.yaml run --rm api npm run users:create:prod
unset NEW_USER_EMAIL NEW_USER_PASSWORD
```

Inicie os serviços:

```bash
docker compose -f compose.production.yaml up -d
```

O endereço publicado fica local por padrão. Para acesso público, configure um proxy HTTPS no servidor. O Compose mantém os dados do PostgreSQL em um volume, mas não configura backups; faça backups antes de usar dados reais.
