import { Skeleton } from '../ui/Skeleton';

export function TarefasPageSkeleton() {
    return (
        <div className="tarefas-page__inner" aria-hidden="true">
            <Skeleton className="estudos-skel-line estudos-skel-line--lg" />
            <div className="tarefas-board">
                {Array.from({ length: 5 }, (_, i) => (
                    <Skeleton key={i} style={{ minHeight: '10rem', borderRadius: '14px' }} />
                ))}
            </div>
        </div>
    );
}