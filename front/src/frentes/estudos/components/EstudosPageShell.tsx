import type { ReactNode } from 'react';

type Variant = 'home' | 'ficha' | 'workspace';

type Props = {
    variant?: Variant;
    children: ReactNode;
};

export function EstudosPageShell({ variant = 'home', children }: Props) {
    const variantClass =
        variant === 'workspace'
            ? 'estudos-page--workspace'
            : variant === 'ficha'
              ? 'estudos-page--ficha'
              : 'estudos-page--home';

    return (
        <section
            id="estudos-page"
            className={`page active estudos-page estudos-page--modern movements-page--modern movements-page--compact ${variantClass}`}
            aria-label="Estudos"
        >
            {children}
        </section>
    );
}