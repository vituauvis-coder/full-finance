# Consulta financeira somente leitura

**Branch:** `feat/finance-core-read-only`  
**Worktree:** `/Users/millenasantos/full-finance/.worktrees/finance-core-read-only`  
**Base:** `origin/develop` (`11c7bcc`)  
**Status:** implementação local. Sem deploy.

## Rotas

Todas exigem sessão autenticada (`requireAuth`).

| Método | Rota | Função |
|--------|------|--------|
| GET | `/api/data/core/read-only` | Bundle financeiro no contrato de `/api/data/core`, sem manutenção |
| GET | `/api/trips/read-only` | Viagens visíveis ao usuário |
| GET | `/api/trips/:id/read-only` | Ficha da viagem, se autorizada |
| GET | `/api/trips/:id/finance-movements/read-only` | Movimentos da viagem, se autorizada |

As rotas web existentes (`/api/data`, `/api/data/core`, `/api/trips`, demais) permanecem iguais.

## Isolamento de escrita

1. Cada consulta abre `BEGIN` + `SET TRANSACTION READ ONLY`.
2. `AsyncLocalStorage` faz todas as `query()` daquela consulta usarem o mesmo client.
3. `withTransaction` recusa escrita enquanto o contexto somente leitura estiver ativo.
4. Helpers de montagem usam variantes só de SELECT: household, contas, cofrinhos, viagens, movimentos.
5. Conta principal é reconciliada só em memória.
6. Postgres recusa `INSERT`/`UPDATE`/`DELETE` na transação.

`runMaintenance: false` sozinho não é usado como garantia.

## Autorização de viagens

A consulta somente leitura libera a viagem se o usuário for dono, membro do household, compartilhar household com o dono quando `household_id` estiver vazio, ou constar em `payload.participants`.

A rota web atual continua com `canAccessTrip`, que hoje libera qualquer login autenticado.

## Limitações de equivalência

A rota nova não cria household, não repara recorrências, não religa cartões, não grava snapshot de saldo, não cria caixinhas padrão nem subcategoria Pool, não faz backfill e não sincroniza movimentos de viagem. Quando isso importar para a apresentação, o payload inclui `readOnlyMeta.notes`.

A sessão HTTP ainda pode renovar o cookie/store de autenticação. Isso não altera tabelas financeiras.

## Testes

```bash
node --test platform/tests/back/finance-read-only.test.js
```

Usa Postgres embutido isolado e fixtures sintéticas. Não usa o banco real.
