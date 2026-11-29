import { Skeleton } from '../ui/Skeleton';

export function EstudosHomeSkeletonLayout() {
    return (
        <div className="estudos-skeleton-home" aria-hidden="true">
            <div className="movements-treemap-hero movements-treemap-hero--estudos">
                <div className="summary-cards movements-treemap-hero__summary estudos-summary-metrics--stack">
                    <Skeleton className="skeleton-movement-summary-card" />
                    <Skeleton className="skeleton-movement-summary-card" />
                    <Skeleton className="skeleton-movement-summary-card" />
                </div>
                <Skeleton className="treemap-container estudos-home-spotlight" />
            </div>
            <div className="estudos-home-catalog">
                <Skeleton className="estudos-skel-line estudos-skel-line--lg" />
                <div className="estudos-card-grid">
                    <Skeleton className="estudos-skel-card" />
                    <Skeleton className="estudos-skel-card" />
                </div>
            </div>
        </div>
    );
}