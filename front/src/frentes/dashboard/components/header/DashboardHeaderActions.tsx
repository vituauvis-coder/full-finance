type Props = {
    hidden: boolean;
};

/** Filtros de facetas saíram do header — gráficos e cards não dependem mais dessa faixa. */
export function DashboardHeaderActions({ hidden }: Props) {
    if (hidden) return null;
    return null;
}