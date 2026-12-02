# Tarefas — continuação automática (carry-over)

## Problema

Tarefa com prazo em um dia, trabalho real em vários dias. Sem período manual, some da agenda após o vencimento.

## Comportamento

- **Elegível:** `a_fazer` ou `agora`, com `dueDate` &lt; hoje (fuso `America/Sao_Paulo`).
- **Agenda:** tarefa de **um dia** atrasada aparece só **hoje**; período explícito estica até hoje com teto de **21 dias** na grade (evita meses de chips).
- **Banco:** só empurra `dueDate` para hoje (sem período gigante automático); período explícito é capado.
- **Conclusão:** ao marcar **Feita**, grava período do prazo planejado até o dia da conclusão (salvo se o usuário alterou datas no mesmo save).

Recorrência planejada (ex. toda segunda) fica fora deste escopo.

## Implementação

- Motor: `motor/tarefas/task-carry-over.js`
- Back: `syncLifeTaskCarryOver`, `applyCarryOverOnComplete` em `back/life-tasks.js`
- Front: `tarefasAgenda.ts`, `taskScheduleDates.ts`, indicador `continua` na lista do planner