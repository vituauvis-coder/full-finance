# Fase 5.3 Carteira — deploy, rollback e homologação

**Host develop:** https://portal-financeiro-develop.up.railway.app  
**Produção:** não alterada.

## Revisões

| Papel | SHA | Notas |
|-------|-----|-------|
| Rollback imediato | `006b465` | develop antes da 5.3 (`9735343` calendário + docs) |
| Publicado | _(preencher após push)_ | wallet read-only v1 + testes pré-deploy |

## Pré-deploy

| Verificação | Resultado |
|-------------|-----------|
| `npm run build:finance-canonical` | OK |
| `npm run build:front` | OK |
| wallet presentation | 11/11 |
| `test:finance-canonical` | 50/50 |
| `test:finance-read-only` | 8/8 |

## Smoke pós-deploy (sem sessão)

401 nas rotas autenticadas **não** conta como homologação financeira.

## Rollback develop

```text
git push origin 006b465:develop
```

## Homologação autenticada

Pendente — comparar Web × API em Nov/2026, Dez/2026 e Jan/2027 com sessão.
