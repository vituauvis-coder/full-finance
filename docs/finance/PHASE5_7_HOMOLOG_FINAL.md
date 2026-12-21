# Fase 5.7 — Homologação autenticada final (develop)

**SHA backend:** `96931a0` · **Ambiente:** Railway develop · **Sem PII**

## Resultado titular (aprovado)

| Critério | Web | API |
|----------|-----|-----|
| Contador bandeja / sino | 27 | 27 (`bellCount`) |
| Persistidas | incluídas | 27 (26 `unread`) |
| Rateios históricos | sem alertas ativos | sem derivados ACCEPTED/DECLINED |
| Cash-out | 2 a confirmar | `actionRequired` agregado |
| Data civil Recife | correta | `createdAt` civil |
| Próximos (Home) | 4 itens jan | `upcomingCommitments` |
| Faturas horizonte 30d | — | 5 faturas jan alinhadas 5.4 |

## Entregas pós-homolog (esta rodada)

| Trilha | Entrega |
|--------|---------|
| **B.5** | `HeaderNotifications` → `GET /api/finance/notifications/read-only`, cache + invalidação |
| **A.1–A.5** | DTO/mapper/store Apple, `bellCount`, bandeja, Home upcoming, navegação |
| **5.8** | Ressalvas preservadas (R$ 13,89 fluxo, gráficos) — **não iniciada** |

## Próximo gate

- ~~Simulator iPhone 17~~ ✅ homolog final titular (21 dez 2026).
- Develop B.5 publicado (`0b94581`).
- **5.8** homolog integrada (R$ 13,89, gráficos) — **não iniciada**.
- Apple **V0.1 físico** — instalação aguarda confirmação titular (`MeuMundoApple/Docs/PHYSICAL_V0_1.md`).