# Fase 5.6 — Homologação autenticada parcial (Web × API)

**Ambiente:** Railway develop · motor **`0f523ab`** (doc develop `d112bf1`)  
**Data:** 20 dez 2026  
**Escopo:** comparação parcial (histórico) — homologação final: [PHASE5_6_HOMOLOG_SALDO_FINAL.md](./PHASE5_6_HOMOLOG_SALDO_FINAL.md). **Sem PII versionado**.

## Resultado por indicador

| Indicador | Amostras | Resultado |
|-----------|----------|-----------|
| Fluxo diário (Nov/Dez 2026, Jan/2027) | 9/9 | **OK** |
| Fluxo anual (2026 / 2027) | 5/5 | **OK** |
| Projeções, categorias, faturas, Cofrinhos, balanço (net) | amostra | **OK** |
| Série opcional `balanceEnd` (`includeBalanceSeries=1`) | 5/5 competências | **Divergente** (web × API) |

Competências onde `balanceEnd` foi confrontado: **Nov/2026**, **Dez/2026**, **Jan/2027**, **Jun/2027**, **Dez/2027**.

## Achado principal (saldo no gráfico)

- **Web:** a linha «Saldo em conta» no gráfico anual **repete o mesmo valor** em vários meses históricos de 2026 (efeito “saldo plano”).
- **API (`balanceEnd`):** saldo **distinto por competência**, consistente com **Resumo** e **Extrato** homologados (nov/dez 2026).
- **Conclusão:** a divergência **não** invalida a homologação de **fluxo** (entradas/saídas/net); restringe a **reprovação da série de saldo web** até convergência com a fonte canônica.

## Item em aberto (dez/2026)

Diferença de **R$ 13,89** entre a **soma das saídas diárias** do gráfico mensal e o **agregado anual de dezembro** (mesmo ano). Ver [PHASE5_6_SALDO_FLUX_DIAGNOSIS.md](./PHASE5_6_SALDO_FLUX_DIAGNOSIS.md) §4.

## Latência (titular — anotar sem versionar valores)

| Etapa | Como medir | Notas |
|-------|------------|-------|
| **Bundle read-only** | DevTools → rede → TTFB − (estimativa motor) ou logs Railway `calendar-read-only-timing.bundleDbMs` no mesmo deploy | Mesmo `buildFinanceDataPayloadReadOnlyInContext` para flux |
| **Montagem fluxo** | Tempo total − saldo − bundle; ou script sintético `bench-flux-read.mjs` (só motor) | Rota flux **ainda sem** `flux-read-only-timing` (proposta no diagnóstico) |
| **`includeBalanceSeries`** | Diferença `year+balance` − `year` (sintético ~95% do custo motor em n alto) | Homolog real: repetir chamada com/sem flag |

Registro qualitativo esperado na homolog completa: bundle costuma dominar em contas grandes; saldo opcional domina o **motor** quando o bundle já está em memória (ver bench sintético na entrega 5.6).

## Implementação local (Opção C — aguarda deploy)

- Web: saldo do gráfico → `/api/finance/flux/read-only?includeBalanceSeries=1` — ver [PHASE5_6_WEB_BALANCE_OPTION_C.md](./PHASE5_6_WEB_BALANCE_OPTION_C.md)
- Diário × mensal: script `platform/scripts/flux-daily-month-reconcile.mjs` — ver [FLUX_DAILY_VS_ANNUAL_SEMANTICS.md](./FLUX_DAILY_VS_ANNUAL_SEMANTICS.md)

## Próximos passos (bloqueados até deploy + re-homolog)

1. Publicar develop e re-homologar **balanceEnd** Web × API (5/5).
2. Rodar reconcile com export local para IDs do delta R$ 13,89 (dez/2026).
3. **Integração Apple:** bloqueada até homolog completa.

## Referências

- Diagnóstico técnico: [PHASE5_6_SALDO_FLUX_DIAGNOSIS.md](./PHASE5_6_SALDO_FLUX_DIAGNOSIS.md)
- Contrato API: [PHASE5_6_BACKEND_DELIVERY.md](./PHASE5_6_BACKEND_DELIVERY.md)
- Deploy: [PHASE5_6_DEPLOY_HOMOLOG.md](./PHASE5_6_DEPLOY_HOMOLOG.md)