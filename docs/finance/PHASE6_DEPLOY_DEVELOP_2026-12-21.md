# Fase 6 — Deploy Railway develop (21 dez 2026)

**Ambiente:** https://portal-financeiro-develop.up.railway.app  
**Branch Railway:** `develop`

## SHA e rollback

| Papel | SHA | Notas |
|-------|-----|--------|
| **Deploy Fase 6 (atual)** | **`f746825`** | Publicado develop 21 dez 2026 (`0b94581` → `f746825`; inclui `a46ed2f`) |
| **Rollback imediato (pré-Fase 6 web)** | **`0b94581`** | Develop imediatamente anterior a `f746825` |
| **Rollback extended** | `96931a0` | Sem presentation web (5.7) |
| **Rollback por checkpoint** | `b15e171` / `59b22be` / `7588df4` | 6.1 / 6.2 / 6.3 isolados |

```bash
# Rollback develop (titular)
git push origin 0b94581:develop
```

## Flags (default OFF em produção develop)

Build **não** define `VITE_FINANCE_WEB_PRESENTATION_*`. Homolog por superfície:

```js
localStorage.setItem('finance.web.presentation.resumo', '1');   // ou entradas / saidas
location.reload();
// Rollback: removeItem ou '0'
```

## Smoke (sem sessão)

```bash
BASE=https://portal-financeiro-develop.up.railway.app
for p in \
  "/api/health" \
  "/api/finance/presentation/read-only?period=month-12&civilYear=2026" \
  "/api/finance/notifications/read-only" \
  "/api/data/core/read-only"
do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE$p")
  echo "$code $p"
done
# presentation/core/notifications → 401 sem cookie (esperado)
```

## Homolog Web × API × Apple

Ver `PHASE6_HOMOLOG_CHECKLIST_WEB_API_APPLE.md`.

## Fase 7

Commits locais **não** incluídos neste deploy. Migration revision/idempotency **não** aplicar no Railway até gate Fase 7.