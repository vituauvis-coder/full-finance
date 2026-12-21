# Homologação Fase 6 — Web × API × Apple

**Competências:** Nov/2026 (`month-10`), Dez/2026 (`month-11`), Jan/2027 (`month-0`) — período **web**; API usa `month-11` / `month-12` / `month-1`.  
**PF-101 / PF-102:** permanecem pendentes. **Victor:** fora do escopo. **iPhone:** V0.1.1 (read-only).

## Pré-requisitos

- Sessão titular em develop.
- DevTools → Application → localStorage (flags independentes).

## Matriz flags

| # | Flag localStorage | Superfície |
|---|-------------------|------------|
| R | `finance.web.presentation.resumo` | Dashboard KPIs |
| E | `finance.web.presentation.entradas` | Lista + chips entradas |
| S | `finance.web.presentation.saidas` | Lista + chips saídas |

Para cada competência (3 meses × 4 estados de flag = 12 combinações mínimas):

| Estado | Esperado |
|--------|----------|
| Todas off | Comportamento legado (baseline) |
| Só R on | KPIs canônicos; listas legado |
| Só E on | Lista/chips entradas canônicos; resumo legado |
| Só S on | Saídas canônicas; resto legado |
| R+E+S on | Três superfícies canônicas |

## Casos objetivos (por competência)

1. **Resumo (R on):** totais = `presentation.income` / `outflows.summaryTotal` (parse decimal); sem zeros em erro de rede (fallback legado).
2. **Entradas (E on):** contagem lista = `income.ledger.display`; badge casa em linha `userId` ≠ sessão.
3. **Saídas (S on):** chips sem filtro ativo = buckets + `summaryTotal`; com filtro (busca/status único/conta) = agregação local.
4. **throughDay:** mês corrente develop alinha `meta.throughDay` com dia de hoje (se aplicável).
5. **Edição:** após salvar movimento, refresh invalida cache; valores não “voltam” de competência anterior.
6. **Logout / outro usuário:** sem presentation cache cruzado (trocar conta → KPIs/lista do usuário correto).
7. **Apple (V0.1.1):** mesmo período — app RO; comparar ordem de grandeza KPI com web **flags off** (não exige pixel-equal com flags on).

## API curl autenticado (opcional)

Com cookie de sessão exportado do browser:

```bash
curl -s -b "$COOKIE" \
  "$BASE/api/finance/presentation/read-only?period=month-12&civilYear=2026" \
  | jq '.presentation.meta | {version,period,civilYear,civilMonth,monthIndex}'
```

Dez/2026 → `civilMonth: 12`, `monthIndex: 11`.

## H-03 (decisão produto V0.2 — referência)

- Apple write (futuro): só movimentos próprios; servidor via sessão agente (`authVia=agent`).
- Web: permissões household atuais inalteradas.