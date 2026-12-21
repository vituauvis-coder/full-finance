# Fase 7 — Especificação técnica: concorrência otimista, idempotência e autorização (MVP escrita)

**Rodada:** 21 dez 2026 — consolidação com estabilização Fase 6  
**Escopo MVP escrita (Apple piloto + web):** CRUD de **entradas e despesas avulsas** do **próprio usuário** (`gains.user_id` / `expenses.user_id = sessão`).  
**Fora do MVP:** faturas, rateios, cofrinhos, recorrência complexa, offline queue, edição de movimento de parceiro no Apple.

---

## 1. Revisão otimista (HTTP 412)

| Item | Especificação |
|------|----------------|
| Coluna | Expor `revision` (inteiro monotônico ou `updated_at` epoch ms normalizado) em GET bundle / read responses usados antes de editar |
| Cliente | Enviar `If-Match: "<revision>"` em `PUT`/`PATCH`/`DELETE` |
| Servidor | Comparar com valor persistido; **mismatch → 412 Precondition Failed** com corpo `{ code: "STALE_REVISION", serverRevision, updatedAt }` |
| UX | **Sem merge silencioso.** Modal: recarregar dados ou descartar alterações locais e reabrir formulário |
| Apple | Mesmo contrato; Swift não pode “confiar” só na UI — tratar 412 como fluxo obrigatório |

**Implementação local iniciada 21 dez 2026** — **não** publicar no Railway até gate pós homolog Fase 6 + testes write.

## H-03 (titular, V0.2)

| Canal | Escrita | Leitura household |
|-------|---------|-------------------|
| **Web (cookie)** | Regras atuais (parceiro edita saída em conta compartilhada; delete próprio) | Inalterado |
| **Apple / agente (`authVia=agent`)** | **Somente** `user_id = sessão` em PUT/DELETE despesa e gains | Visível conforme RO existente |

Garantia server-side: escopo do token agente + `assertAgentOwnExpenseRow` / `user_id` em gains — **sem** header de user arbitrário.

---

## 2. Idempotência

| Operação | Header | Persistência |
|----------|--------|--------------|
| `POST /api/gains`, `POST /api/expenses` | `Idempotency-Key: <uuid v4>` | Tabela `write_idempotency` (`user_id`, `key`, `route`, `response_hash`, `created_at`), TTL 24h |
| Retry cliente | Mesma key em timeout/rede | Retornar **mesma** resposta 201 anterior (200 aceitável se documentado) |
| Apple | Gerar key por tentativa de salvar na UI | Evita duplicata em double-tap |

`externalRef` existente em gains permanece regra de negócio; idempotência cobre transporte.

---

## 3. Autorização server-side (Apple não pode ser única barreira)

| Verbo | Regra MVP Apple |
|-------|-----------------|
| POST | `userId` no payload **ignorado**; forçar `req.session.userId` |
| PUT/PATCH | `SELECT … WHERE id = $1 AND user_id = $uid`; senão **404** (não 403, evita enumeração) |
| DELETE | **Idem** — piloto Apple **não** deleta despesa `user_id` de parceiro mesmo em conta household |
| Contas | `assertAccountAccessible(uid, accountId)` antes de persistir |

Web household (parceiro edita saída em conta compartilhada) permanece até decisão H-03; **Apple V0.2 não replica** edição alheia.

Testes de isolamento: usuários sintéticos A/B + outsider; nenhum `PUT` cross-user.

---

## 4. Sequência de implementação sugerida (Fase 7)

1. Migration `revision` + índices; popular a partir de `updated_at`.
2. Middleware `requireRevisionMatch` nos handlers `putGain` / `putExpense` / `delete*`.
3. Idempotency store + middleware POST.
4. Fixtures compartilhadas Apple ↔ web (JSON Schema mínimo).
5. Suite `test:finance-write-mvp` (412, idempotency, auth).

---

## 5. Relação com Fase 6

Após escrita, `invalidatePresentationReadCache(userId)` + evento `finance:data-changed` (já usado na web) devem disparar refetch nas telas com flags `finance.web.presentation.*`.