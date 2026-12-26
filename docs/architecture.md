# Arquitetura da API de estoque e pedidos

## Visão geral

![Diagrama da arquitetura da API de estoque e pedidos](./architecture.svg)

## Componentes e responsabilidades

| Componente | Responsabilidade |
| --- | --- |
| Cliente | Postman, painel administrativo ou aplicativo que envia uma requisição HTTP. |
| Rotas HTTP | Recebem o método e o endereço, como `GET /products`, e encaminham a operação. |
| Validação | Confere formato, tipos e campos obrigatórios antes de executar uma operação. |
| Serviços | Aplicam as regras do negócio, como impedir um pedido maior que o saldo disponível. |
| Repositórios | Leem e gravam registros no banco de dados. |
| PostgreSQL | Persiste produtos, movimentações e pedidos. |

## Fluxo de uma requisição

1. Um cliente envia uma requisição HTTP para uma rota.
2. A rota valida os dados recebidos.
3. Um serviço aplica as regras do sistema.
4. O repositório consulta ou altera o banco de dados.
5. A API responde com um código HTTP e dados JSON.

## Regra central de estoque

O saldo de um produto deve ser explicado por movimentações registradas. Entradas aumentam a quantidade e saídas diminuem. A confirmação de um pedido precisa verificar e reservar o saldo de forma consistente, mesmo quando dois pedidos chegam ao mesmo tempo.

## Estado atual e próximos módulos

A implementação atual inicia o Fastify e oferece `GET /health`. A arquitetura descreve o destino do MVP. Os módulos de produtos, movimentações, pedidos, serviços, repositórios e PostgreSQL ainda serão construídos.

Ordem prevista: produtos, movimentações, consulta de saldo, pedidos, persistência, validações, testes e publicação.
