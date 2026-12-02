import { MaterialIcon } from '../../../components/icons/MaterialIcon';

type Props = {
    total: number;
    emAndamento: number;
    concluidas: number;
    planejadas: number;
};

export function MetasKpiStrip({ total, emAndamento, concluidas, planejadas }: Props) {
    return (
        <div className="metas-kpi-strip" role="list" aria-label="Resumo das metas">
            <article className="metas-kpi" role="listitem">
                <span className="metas-kpi__icon" aria-hidden="true">
                    <MaterialIcon name="track_changes" variant="app" opticalSize={20} />
                </span>
                <div>
                    <span className="metas-kpi__label">Total</span>
                    <strong className="metas-kpi__value">{total}</strong>
                </div>
            </article>
            <article className="metas-kpi" role="listitem">
                <span className="metas-kpi__icon metas-kpi__icon--bolt" aria-hidden="true">
                    <MaterialIcon name="bolt" variant="app" opticalSize={20} />
                </span>
                <div>
                    <span className="metas-kpi__label">Em andamento</span>
                    <strong className="metas-kpi__value">{emAndamento}</strong>
                </div>
            </article>
            <article className="metas-kpi metas-kpi--done" role="listitem">
                <span className="metas-kpi__icon metas-kpi__icon--done" aria-hidden="true">
                    <MaterialIcon name="check_circle" variant="app" opticalSize={20} />
                </span>
                <div>
                    <span className="metas-kpi__label">Concluídas</span>
                    <strong className="metas-kpi__value">{concluidas}</strong>
                </div>
            </article>
            <article className="metas-kpi" role="listitem">
                <span className="metas-kpi__icon" aria-hidden="true">
                    <MaterialIcon name="inventory_2" variant="app" opticalSize={20} />
                </span>
                <div>
                    <span className="metas-kpi__label">Planejadas</span>
                    <strong className="metas-kpi__value">{planejadas}</strong>
                </div>
            </article>
        </div>
    );
}