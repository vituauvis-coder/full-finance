import type { ReactNode } from 'react';

type Props = {
    children: ReactNode;
    variant?: 'home' | 'ficha';
};

export function MetasPageShell({ children, variant = 'home' }: Props) {
    const variantClass = variant === 'ficha' ? 'metas-page--ficha' : 'metas-page--home';
    return (
        <section
            id="metas-page"
            className={`page active metas-page metas-page--modern movements-page--modern movements-page--compact ${variantClass}`}
            aria-label="Metas"
        >
            {children}
        </section>
    );
}