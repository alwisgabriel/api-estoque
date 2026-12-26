# Arquitetura da API de estoque e pedidos

## Visão geral

![Diagrama da arquitetura da API de estoque e pedidos](./architecture.svg)

## Componentes e responsabilidades

| Componente | Responsabilidade |
| --- | --- |
| Cliente | Postman, painel administrativo ou aplicativo que envia uma requisição HTTP. |
| Rotas HTTP | Recebem o método e o endereço, validam a entrada e traduzem resultados em respostas HTTP. |
| Autenticação | Valida credenciais, emite JWT e exige token nas rotas de produto, estoque e pedido. |
| Serviços | Coordenam os casos de uso; não conhecem HTTP nem detalhes de SQL. |
| Repositórios | Implementam a leitura e escrita no PostgreSQL. O repositório de estoque também mantém a transação de saldo e saída atômica. |
| PostgreSQL | Persiste produtos, movimentações e pedidos. |

## Fluxo de uma requisição

1. Um cliente envia uma requisição HTTP para uma rota.
2. A rota valida os dados recebidos.
3. Um serviço aplica as regras do sistema.
4. O repositório consulta ou altera o banco de dados.
5. A API responde com um código HTTP e dados JSON.

## Movimentações e saldo

Cada movimentação pertence a um produto, tem tipo `IN` ou `OUT`, quantidade inteira positiva e data de criação. Movimentações são registros permanentes. Uma correção futura será feita com outra movimentação, preservando o histórico.

O saldo é calculado como a soma das entradas menos a soma das saídas. Não há uma segunda quantidade independente no produto.

Para registrar uma saída, o repositório inicia uma transação, bloqueia a linha do produto, calcula o saldo e só grava a movimentação se houver unidades suficientes. O bloqueio serializa operações simultâneas sobre o mesmo produto. A consulta do saldo e a gravação da saída ficam na mesma transação. O serviço coordena a operação e a rota converte o resultado para HTTP.

Rotas implementadas neste módulo:

| Método e endereço | Resultado |
| --- | --- |
| `POST /products/:productId/movements` | Registra entrada ou saída. |
| `GET /products/:productId/movements` | Lista o histórico do produto. |
| `GET /products/:productId/stock` | Calcula e retorna o saldo atual. |

## Listagem de produtos

`GET /products` aceita `search` (trecho do nome ou SKU), `active=true|false`, `page` e `pageSize`. A página começa em 1; o tamanho padrão é 20 e o máximo é 100.

```json
{
  "items": [],
  "page": 1,
  "pageSize": 20,
  "total": 0,
  "totalPages": 0
}
```

## Autenticação

`GET /health` e `POST /auth/login` são públicos. As demais rotas exigem `Authorization: Bearer <token>`. O login emite um JWT com validade de 15 minutos e limita tentativas a cinco por minuto. Senhas são armazenadas como hashes scrypt com salt aleatório; não existe cadastro público.

Para criar uma conta local, use `npm run users:create` com `NEW_USER_EMAIL` e `NEW_USER_PASSWORD` definidos somente no ambiente do processo. `JWT_SECRET` fica no `.env` local, precisa ter pelo menos 32 bytes e não deve ser enviado ao Git. A configuração local não cria automaticamente uma conta.

```mermaid
sequenceDiagram
    participant C as Cliente
    participant A as Rota de autenticação
    participant S as Serviço de autenticação
    participant DB as PostgreSQL
    C->>A: POST /auth/login com e-mail e senha
    A->>S: valida formato e solicita login
    S->>DB: busca usuário pelo e-mail
    S->>S: verifica hash da senha
    alt credenciais válidas
        A-->>C: JWT Bearer com validade de 15 minutos
        C->>A: requisição protegida com token
        A->>A: verifica assinatura e expiração
    else credenciais inválidas
        A-->>C: 401 sem revelar qual campo falhou
    end
```

## Pedidos

Um pedido recebe de 1 a 50 produtos distintos, com quantidade de até 1.000 unidades por item. A API consulta os preços atuais e grava uma cópia do nome, SKU e preço em cada item. Assim, alterações futuras no cadastro do produto não reescrevem o recibo antigo.

Ao criar o pedido, o repositório bloqueia as linhas de produto em ordem estável, valida existência, status ativo e saldo. Se qualquer item falhar, a transação é desfeita inteira. Se todos passarem, grava cabeçalho e itens do pedido e registra uma saída de estoque ligada ao pedido. A criação do pedido e a baixa do estoque confirmam juntas ou não confirmam.

Pedidos começam com status `CONFIRMED`. O cancelamento muda o status para `CANCELLED`, registra quando ocorreu e cria movimentações de entrada vinculadas ao pedido. A rota bloqueia o pedido durante a transação; chamadas repetidas retornam o estado cancelado sem devolver unidades outra vez. Ainda não há cliente, pagamento ou cancelamento parcial.

| Método e endereço | Resultado |
| --- | --- |
| `POST /orders` | Cria pedido e baixa estoque na mesma transação. |
| `GET /orders?status=CONFIRMED&page=1&pageSize=20` | Filtra por status e lista resumos em páginas de até 100 itens. |
| `GET /orders/:orderId` | Retorna pedido e itens com preços registrados. |
| `POST /orders/:orderId/cancel` | Cancela o pedido e repõe todas as unidades em uma transação. |

## Fluxo de uma saída

```mermaid
sequenceDiagram
    participant C as Cliente
    participant R as Rota HTTP
    participant S as Serviço de estoque
    participant Repo as Repositório PostgreSQL
    participant DB as PostgreSQL
    C->>R: POST movimentação OUT
    R->>R: valida tipo e quantidade
    R->>S: registra saída do produto
    S->>Repo: inicia operação transacional
    Repo->>DB: bloqueia produto e calcula saldo
    DB-->>Repo: saldo atual
    alt saldo suficiente
        Repo->>DB: grava movimentação
        DB-->>Repo: movimentação criada
        Repo-->>S: saldo atualizado
        S-->>R: sucesso
        R-->>C: 201 Created
    else saldo insuficiente
        Repo-->>S: saldo insuficiente
        S-->>R: conflito de estoque
        R-->>C: 409 Conflict
    end
```

## Fluxo de cancelamento

```mermaid
sequenceDiagram
    participant C as Cliente
    participant R as Rota HTTP
    participant S as Serviço de pedidos
    participant Repo as Repositório PostgreSQL
    participant DB as PostgreSQL
    C->>R: POST /orders/:orderId/cancel
    R->>S: solicita cancelamento
    S->>Repo: cancela pedido
    Repo->>DB: bloqueia pedido
    alt pedido confirmado
        Repo->>DB: bloqueia produtos em ordem estável
        Repo->>DB: registra entradas de devolução
        Repo->>DB: atualiza status e horário
        Repo->>DB: COMMIT
        R-->>C: 200 CANCELLED
    else pedido já cancelado
        Repo->>DB: ROLLBACK sem novas movimentações
        R-->>C: 200 CANCELLED
    else pedido inexistente
        Repo->>DB: ROLLBACK
        R-->>C: 404 Not Found
    end
```

## Fluxo de criação de pedido

```mermaid
sequenceDiagram
    participant C as Cliente
    participant R as Rota HTTP
    participant S as Serviço de pedidos
    participant Repo as Repositório PostgreSQL
    participant DB as PostgreSQL
    C->>R: POST /orders com itens
    R->>R: valida IDs, quantidades e duplicados
    R->>S: cria pedido
    S->>Repo: solicita criação atômica
    Repo->>DB: bloqueia produtos em ordem estável
    Repo->>DB: calcula saldo e verifica produtos ativos
    alt todos os itens são válidos e têm saldo
        Repo->>DB: grava pedido e snapshots dos itens
        Repo->>DB: grava saídas vinculadas ao pedido
        Repo->>DB: COMMIT
        Repo-->>R: pedido criado
        R-->>C: 201 Created
    else produto inválido ou saldo insuficiente
        Repo->>DB: ROLLBACK
        R-->>C: 404 ou 409
    end
```

## Estrutura de pastas

```text
src/
  auth/               usuários, hash de senha, login e emissão de JWT
  db/                 conexão compartilhada com PostgreSQL
  products/           modelo, rotas e repositório de produtos
  stock/              modelo, rotas, serviço e repositório de estoque
  orders/             modelo, rotas, serviço e repositório de pedidos
  server.ts           composição das dependências e inicialização HTTP
  db/migrate.ts       executor de migrações para desenvolvimento e produção
  auth/create-user.ts criação local de contas sem rota pública de cadastro
migrations/           mudanças versionadas do esquema do banco
docs/                 documentação e diagramas
Dockerfile            imagem Node de produção
compose.production.yaml API e PostgreSQL em uma rede privada
```

O fluxo de dependências aponta para dentro: a rota depende do serviço e o serviço depende de uma interface de repositório. `PostgresStockRepository` implementa essa interface com SQL. `server.ts` conecta as implementações concretas. Assim, regras de resposta HTTP ficam fora do acesso ao banco.

## Estado atual e próximos módulos

A implementação atual tem autenticação, cadastro e listagem de produtos, movimentações de entrada e saída, consulta do saldo e histórico, criação, consulta, listagem e cancelamento de pedidos, além de `GET /health`.

Os testes permanentes de validação, autenticação e contrato HTTP rodam com `npm test`. O teste de integração das transações roda com `npm run test:integration` quando `TEST_DATABASE_URL` aponta para um PostgreSQL migrado. Use um banco separado para essa variável; o teste cria e remove registros temporários.

## Operação e publicação

`compose.production.yaml` publica a API no loopback do servidor e não publica a porta do PostgreSQL. Um proxy HTTPS deve ficar na frente da API para tráfego público. As migrações e a criação da conta inicial usam os arquivos compilados no contêiner. Backups do volume PostgreSQL precisam ser configurados separadamente.

Próximas decisões de produto e arquitetura: escolher o servidor e configurar proxy HTTPS, backups e monitoramento antes de usar dados reais; clientes e pagamentos podem ser definidos depois.
