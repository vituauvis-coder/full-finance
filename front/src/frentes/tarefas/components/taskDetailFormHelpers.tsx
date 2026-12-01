import { MaterialIcon } from '../../../components/icons/MaterialIcon';
import { lifeTaskCategoryKind } from '../domain/fixedCategories';
import { TASK_PRIORITIES, TASK_PRIORITY_KEYS } from '../domain/taskPriority';
import type { TarefaPriority } from '../types';
import type { LifeTaskCategory } from '../types';
import type { DetailSelectOption } from './DetailColorSelect';

export function priorityAccent(key: TarefaPriority): string {
    if (key === 'alta') return '#e85c5c';
    if (key === 'media') return '#c9a84a';
    if (key === 'baixa') return '#6bcf8f';
    return '#8a9098';
}

export function priorityIcon(key: TarefaPriority) {
    const color = priorityAccent(key);
    const style = { color };
    switch (key) {
        case 'alta':
            return <MaterialIcon name="priority_high" variant="app" opticalSize={16} filled style={style} />;
        case 'media':
            return <MaterialIcon name="flag" variant="app" opticalSize={16} style={style} />;
        case 'baixa':
            return <MaterialIcon name="low_priority" variant="app" opticalSize={16} style={style} />;
        default:
            return <MaterialIcon name="remove" variant="app" opticalSize={16} style={style} />;
    }
}

export function buildTaskCategoryOptions(categories: LifeTaskCategory[]): DetailSelectOption[] {
    return [...categories]
        .filter((c) => lifeTaskCategoryKind(c) !== 'projetos')
        .sort((a, b) => a.sortOrder - b.sortOrder || a.label.localeCompare(b.label, 'pt-BR'))
        .map((c) => ({ id: c.id, label: c.label, color: c.color }));
}

export function buildTaskPriorityOptions(): DetailSelectOption[] {
    return TASK_PRIORITY_KEYS.map((key) => ({
        id: key,
        label: TASK_PRIORITIES[key].label,
        color: priorityAccent(key as TarefaPriority),
        icon: priorityIcon(key as TarefaPriority)
    }));
}