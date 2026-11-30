const RESERVED_TRIP_SLUGS = new Set(['milhas', 'nova', 'voos', 'transporte', 'hospedagens', 'orcamento', 'roteiros']);

export function isNavigableTripSlug(slug) {
    const s = String(slug ?? '').trim();
    if (!s || RESERVED_TRIP_SLUGS.has(s)) return false;
    return true;
}

function tripSlugFromPath(pathname) {
    const match = String(pathname ?? '')
        .replace(/\/+$/, '')
        .match(/^\/viagens\/([^/]+)/);
    if (!match) return null;
    const slug = match[1];
    return isNavigableTripSlug(slug) ? slug : null;
}

/** Voos ↔ terrestre na mesma viagem */
export function isTransporteTabRouteChange(prevPath, nextPath) {
    const m = (p) => {
        const hit = String(p ?? '').match(/^\/viagens\/[^/]+\/transporte\/(voos|terrestre)\/?$/);
        return hit?.[1] ?? null;
    };
    const a = m(prevPath);
    const b = m(nextPath);
    return Boolean(a && b && a !== b);
}

/** Mesma viagem: ficha, módulos, hospedagens, roteiros, transporte — sem véu longo de troca. */
export function isViagensSoftRouteChange(prevPath, nextPath) {
    if (isTransporteTabRouteChange(prevPath, nextPath)) return true;
    const prevSlug = tripSlugFromPath(prevPath);
    const nextSlug = tripSlugFromPath(nextPath);
    if (prevSlug && nextSlug && prevSlug === nextSlug) return true;
    return false;
}