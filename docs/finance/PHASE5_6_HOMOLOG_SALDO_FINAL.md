# Fase 5.6 — Homologação final série de saldo Web × API

**Status:** ✅ Aprovado pelo titular (20 dez 2026)  
**Develop:** `f80d527` (motor `5849554` + Opção C web)

## Resultado

| Item | Resultado |
|------|-----------|
| Série `balanceEnd` (5 competências) | **5/5** alinhadas Web × API |
| Indicadores de fluxo amostrados | **Preservados** |

### Ressalva de referência (titular)

| Competência | Referência da comparação |
|-------------|---------------------------|
| Nov/Dez 2026 | API **já homologada** anteriormente (Extrato/Resumo) |
| Jan/Jun/Dez 2027 | **Deploy atual** develop |

## Métricas registradas (`meta.perf` — titular, sem PII)

| Etapa | 2027 (amostra) |
|-------|----------------|
| Motor fluxo anual (`fluxSeriesMs`) | ~**47 ms** |
| Saldo opcional (`balanceSeriesMs`) | ~**358 ms** |

Demais etapas (bundle DB, serialização, bytes): logs Railway `flux-read-only-timing` — preencher na sessão autenticada:

| Campo log | Anotar |
|-----------|--------|
| `bundleDbMs` | |
| `presentationMs` | |
| `serializeMs` | |
| `payloadBytes` | |

## Pré-Apple — auditoria

| Tópico | Documento |
|--------|-----------|
| `sumProjectedGains` × recorrência não persistida | [PHASE5_6_PROJECTION_BALANCE_AUDIT.md](./PHASE5_6_PROJECTION_BALANCE_AUDIT.md) |
| Reconciliação R$ 13,89 dez/2026 | [FLUX_DAILY_VS_ANNUAL_SEMANTICS.md](./FLUX_DAILY_VS_ANNUAL_SEMANTICS.md) |
| Gate integração Apple | [PHASE5_6_APPLE_INTEGRATION_GATE.md](./PHASE5_6_APPLE_INTEGRATION_GATE.md) |

## Escopo fechado nesta fase

- Sem escrita financeira, produção, Fase 5.7.
- Correção pontual de projeção (se aprovada) é escopo **separado** antes de alterar valores homologados.