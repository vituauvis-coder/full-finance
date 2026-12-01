import type { ReactNode } from 'react';

type Props = {
    children: ReactNode;
    className?: string;
};

export function TarefasPageShell({ children, className }: Props) {
    const extra = className?.trim() ?? '';
    return (
        <section
            id="tarefas-page"
            className={`page active tarefas-page tarefas-page--modern movements-page--modern movements-page--compact${extra ? ` ${extra}` : ''}`}
            aria-label="Agenda"
        >
            {children}
        </section>
    );
}