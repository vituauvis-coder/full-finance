# Fase 7 — Contrato de escrita (Swift / Apple)

## Autenticação (sem token manual)

1. `POST /api/auth/login` com cookie `meumundo.sid` (como hoje).
2. Header público **`X-Meu-Mundo-Client: meumundo-apple-native`** em todas as requisições (`HTTPClient`).
3. Servidor define na sessão `writePolicy=own_movements_only` (H-03).

## Leitura

- Movimentos no bundle (`userGains` / `userExpenses`) incluem **`revision`** (inteiro ≥ 1).

## Criação

- `POST /api/gains` | `/api/expenses`
- Header **`Idempotency-Key`** (UUID) — retry de rede devolve o mesmo `id`.

## Atualização / exclusão

- Headers obrigatórios no cliente Apple: **`If-Match: "<revision>"`**
- Resposta **`412`** `{ code: "STALE_REVISION", serverRevision }` → recarregar bundle e decisão do usuário.
- Escopo MVP: lançamentos avulsos (sem recorrência, rateio, cofrinho, parcelas, viagem) — **400** `MVP_STANDALONE_ONLY` se não elegível.

## Household

- Leitura compartilhada inalterada.
- Escrita: **somente** linhas com `userId` da sessão.