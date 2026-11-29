import { useLocation } from 'react-router-dom';
import { useEstudosRequestNewCourse } from '../context/EstudosHeaderSlotContext';

type Props = { hidden?: boolean };

export function EstudosHeaderActions({ hidden }: Props) {
    const { pathname } = useLocation();
    const requestNew = useEstudosRequestNewCourse();
    const isHome = pathname === '/estudos' || pathname === '/estudos/';

    if (hidden || !isHome) return null;

    return (
        <div
            id="estudos-header-actions"
            className="page-toolbar header-page-actions"
            data-toolbar-accent="estudos"
            aria-label="Ações de estudos"
        >
            <div className="page-toolbar__tools">
                <button
                    type="button"
                    id="estudos-add-course-btn"
                    className="page-toolbar__cta btn-primary header-action-btn"
                    aria-label="Novo curso"
                    onClick={(e) => {
                        e.stopPropagation();
                        requestNew();
                    }}
                >
                    <i className="fas fa-plus" aria-hidden="true"></i>
                    <span>Novo curso</span>
                </button>
            </div>
        </div>
    );
}