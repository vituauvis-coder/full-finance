/** Tempo mínimo visível do skeleton (F5 e troca de rota). */
export const SKELETON_MIN_MS = 1_000;

/** Viagens — mesma viagem / cache quente: flash mais curto que finanças. */
export const VIAGENS_SKELETON_MIN_MS = 320;

export function prefersReducedSkeletonMotion(): boolean {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}