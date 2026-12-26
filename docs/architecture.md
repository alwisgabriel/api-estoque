# Arquitetura da API de estoque e pedidos

## Visão geral

![Diagrama da arquitetura da API de estoque e pedidos](./architecture.svg)

## Componentes e responsabilidades

| Componente | Responsabilidade |
| --- | --- |
| Cliente | Postman, painel administrativo ou aplicativo que envia uma requisição HTTP. |
| Rotas HTTP | Recebem o método e o endereço, validam a entrada e traduzem resultados em respostas HTTP. |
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

## Estrutura de pastas

```text
src/
  db/                 conexão compartilhada com PostgreSQL
  products/           modelo, rotas e repositório de produtos
  stock/              modelo, rotas, serviço e repositório de estoque
  server.ts           composição das dependências e inicialização HTTP
migrations/           mudanças versionadas do esquema do banco
scripts/migrate.ts    aplica migrações ainda não registradas
docs/                 documentação e diagramas
```

O fluxo de dependências aponta para dentro: a rota depende do serviço e o serviço depende de uma interface de repositório. `PostgresStockRepository` implementa essa interface com SQL. `server.ts` conecta as implementações concretas. Assim, regras de resposta HTTP ficam fora do acesso ao banco.

## Estado atual e próximos módulos

A implementação atual tem cadastro e listagem de produtos, movimentações de entrada e saída, consulta do saldo e histórico, além de `GET /health`. Pedidos ainda serão implementados.

Ordem prevista: movimentações e saldo, pedidos integrados ao estoque, validações, testes e publicação.
