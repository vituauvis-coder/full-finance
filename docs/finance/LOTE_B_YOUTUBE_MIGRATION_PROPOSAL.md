# Lote B — Proposta: migração de recorrência entre conta e cartão

**Contexto (ETAPA 02.1):** dois registros reais (Itaú `reference_only` vs Inter cartão) para a mesma assinatura; risco de dupla projeção, sem encerramento automático da origem.

## Objetivo

Ao mover uma despesa recorrente de **conta** para **cartão** (ou inverso), o sistema deve:

1. **Encerrar** a série na origem (data de corte explícita ou `recurring_monthly = false` + última competência materializada).
2. **Preservar histórico** e confirmações já liquidadas no extrato (sem DELETE em massa).
3. **Evitar deduplicação** por descrição/valor — usar `recurrence_group_id`, `related_expense_id` ou evento de migração auditável.
4. **Não** alterar rateios aceitos nem revisões já publicadas no App.

## Implementação sugerida (futuro)

- Nova ação de API / escrita: `migrationKind: 'recurrence_account_to_card'` com `effectiveFrom` (competência).
- Origem: marca `reference_only` após corte **ou** remove projeções futuras via motor de lista (sem apagar linhas passadas liquidadas).
- Destino: nova série ou linha recorrente no cartão a partir de `effectiveFrom`.
- Testes sintéticos: competência dez só no cartão; jan só na conta legada read-only; extrato sem dupla fixa em conta + fatura.

## Fora do escopo do Lote A

Sem ALTER em dados reais; sem mudança nas rotas REST neste lote.