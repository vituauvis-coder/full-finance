import { Skeleton } from '../ui/Skeleton';

export function MetasPageSkeleton() {
    return (
        <div className="metas-skeleton-home metas-page__inner--dashboard" aria-hidden="true">
            <div className="metas-kpi-strip">
                <Skeleton className="skeleton-movement-summary-card" />
                <Skeleton className="skeleton-movement-summary-card" />
                <Skeleton className="skeleton-movement-summary-card" />
                <Skeleton className="skeleton-movement-summary-card" />
            </div>
            <div className="metas-insights">
                <Skeleton className="metas-panel metas-panel--donut" style={{ minHeight: '12rem' }} />
                <Skeleton className="metas-panel metas-panel--bars" style={{ minHeight: '12rem' }} />
            </div>
            <Skeleton className="estudos-skel-line estudos-skel-line--lg" />
            <div className="metas-matrix">
                <Skeleton className="metas-matrix__quadrant" style={{ minHeight: '10rem' }} />
                <Skeleton className="metas-matrix__quadrant" style={{ minHeight: '10rem' }} />
                <Skeleton className="metas-matrix__quadrant" style={{ minHeight: '10rem' }} />
                <Skeleton className="metas-matrix__quadrant" style={{ minHeight: '10rem' }} />
            </div>
        </div>
    );
}

export function MetasHomeSkeletonLayout() {
    return <MetasPageSkeleton />;
}