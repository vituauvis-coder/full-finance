/** Tipo de meta — define como medir progresso na ficha (tarefas, contagem, cofrinho, desejos). */
export const META_GOAL_KINDS = {
    fazer_algo: {
        label: 'Fazer algo',
        description: 'Progresso por tarefas e marcos',
        icon: 'task_alt',
        moduleKey: null
    },
    contagem: {
        label: 'Contagem',
        description: 'Contar itens — ex: ler 20 livros',
        icon: 'tag',
        moduleKey: null
    },
    juntar_dinheiro: {
        label: 'Juntar valor',
        description: 'Acumular valor em reais',
        icon: 'savings',
        moduleKey: 'cofrinho'
    },
    lista_desejos: {
        label: 'Lista de desejos',
        description: 'Coisas para comprar no ano — checklist com valor e urgência',
        icon: 'card_giftcard',
        moduleKey: null
    }
};

export const META_GOAL_KIND_KEYS = Object.keys(META_GOAL_KINDS);

const LEGACY_GOAL_KIND_ALIASES = {
    juntar_valor: 'juntar_dinheiro',
    habitos: 'fazer_algo',
    aprender: 'fazer_algo',
    outro: 'fazer_algo'
};

export function normalizeMetaGoalKind(raw) {
    const k = String(raw ?? 'fazer_algo').trim();
    const resolved = LEGACY_GOAL_KIND_ALIASES[k] ?? k;
    return META_GOAL_KIND_KEYS.includes(resolved) ? resolved : 'fazer_algo';
}

export function metaGoalKindMeta(raw) {
    return META_GOAL_KINDS[normalizeMetaGoalKind(raw)];
}

export const META_QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];

export function normalizeMetaQuarter(raw) {
    if (raw == null || raw === '') return '';
    const q = String(raw).trim().toUpperCase();
    return META_QUARTERS.includes(q) ? q : '';
}