# V0.2 — Homologação integrada local (21 dez 2026)

Checkpoints de referência: backend **`e977a76`** · Apple baseline **`540df5a`** (correções de homolog em working tree, **sem commit** nesta rodada).

## Resultado: **APROVADO** (homologação integrada local)

| Critério | Status |
|----------|--------|
| Auth real Simulator (splash → login, sem mock de auth) | **OK** |
| 6 fluxos UI (`testSixMovementFlowsOnSimulator`) | **OK** |
| Sincronização web → Apple (PUT entrada + refresh) | **OK** |
| `homolog-v02-security-checks.mjs` | **OK** |
| `testConsultationModeBlocksWriteWhenFlagOff` | **OK** |
| Testes unitários remotos (`FinanceRemoteWritePolicyTests`, `FinanceRemoteMovementWriteServiceTests`) | **OK** |
| Migrations remotas / Railway / iPhone físico | **Não executado** |

## Execução

```bash
cd ~/full-finance/.worktrees/finance-core-read-only
./platform/scripts/homolog-v02-integrated.sh
```

- **Run final:** `homolog-v02-evidence-20261221-184629/`
- **xcresult:** `docs/finance/homolog-v02-evidence-20261221-184629/MeuMundoApple.xcresult`
- **Screenshots + a11y:** `.../screenshots/manifest.json` (passos `auth-*`, `gain-*`, `gain-web-sync`, `gain-deleted`, `expense-*`, `flag-off-*`)

Credenciais sintéticas: `millena.synth@example.test` / `SynthTest!123` · API `http://127.0.0.1:3001`.

### Fluxos validados

| Fluxo | UI | API | DB (`/homolog-only/row`) |
|--------|:--:|:---:|:--:|
| Criar / editar / excluir entrada | OK | OK | OK (criação) |
| PUT web → refresh Apple (entrada) | OK | OK | — |
| Criar / editar / excluir saída | OK | OK | OK (criação + exclusão) |

### Correção que desbloqueou saídas (MVP)

Na criação remota avulsa, a validação de conta própria usava `financeHome.userId` desalinhado da sessão autenticada em alguns momentos do fluxo UI. Passou a usar `mvpActingUserId` (`GlobalMockSession` + fallback do ViewModel) e conta padrão filtrada por titular permitido.

## Segurança e regressão

- Checks HTTP do script integrado: **OK** (inclui cenários MVP rejeitados, ex. parcelamento em POST negativo).
- Flag OFF: chip **Só consulta** + alerta ao tentar nova entrada — **OK** (evidência `flag-off-*`).
- Escopo: sem ampliação funcional V0.2; dados apenas sintéticos.

## Working tree (para commit quando autorizar)

**Backend** @ `e977a76`: scripts homolog, seed categorias, doc.

**Apple** @ `540df5a`: auth homolog, UITest `FinanceV02HomologUITests`, canônico pós-escrita, `FinanceExpenseFormSheet` (MVP conta/usuário), cards/tab a11y, etc.

## Pendências fora deste aceite

- **PF-101 / PF-102** e homolog Fase 6 completa — continuam pendentes.
- **Publicação** (Railway, migrations remotas, device físico) — **aguardando sua aprovação explícita** ([`PHASE7_DEPLOY_PREP.md`](./PHASE7_DEPLOY_PREP.md)).