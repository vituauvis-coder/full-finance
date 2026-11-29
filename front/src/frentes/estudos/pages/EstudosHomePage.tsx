import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { EstudoCard } from '../components/EstudoCard';
import { EstudosHomeHero } from '../components/EstudosHomeHero';
import { EstudosNameModal } from '../components/EstudosNameModal';
import { EstudosPageShell } from '../components/EstudosPageShell';
import { appendDiscipline, createStudyDraft, readEstudosStore, writeEstudosStore } from '../domain/estudosStorage';
import { estudosHomeStats } from '../domain/estudosHomeStats';
import { useEstudosHeaderRegistration } from '../context/EstudosHeaderSlotContext';
import { useEstudosStore } from '../hooks/useEstudosStore';
import '../../dashboard/styles/dashboard-tokens.css';
import '../styles/estudos.css';

export function EstudosHomePage() {
    const store = useEstudosStore();
    const navigate = useNavigate();
    const [creating, setCreating] = useState(false);
    const [courseModalOpen, setCourseModalOpen] = useState(false);

    const disciplineMap = useMemo(() => {
        return new Map(store.disciplines.map((d) => [d.id, d] as const));
    }, [store.disciplines]);

    const sortedStudies = useMemo(
        () => [...store.studies].sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
        [store.studies]
    );

    const stats = useMemo(() => estudosHomeStats(store), [store]);

    const openCourseModal = useCallback(() => {
        setCourseModalOpen(true);
    }, []);

    const confirmNewCourse = useCallback(
        (title: string) => {
            setCourseModalOpen(false);
            setCreating(true);
            const { study } = createStudyDraft(title);
            const current = readEstudosStore();
            writeEstudosStore({
                version: 1,
                studies: [...current.studies, study],
                disciplines: current.disciplines,
                exercises: current.exercises ?? []
            });
            appendDiscipline(study.id, { title: 'Primeira disciplina' });
            setCreating(false);
            navigate(`/estudos/${study.id}`);
        },
        [navigate]
    );

    useEstudosHeaderRegistration(openCourseModal);

    return (
        <EstudosPageShell variant="home">
            <EstudosHomeHero stats={stats} />

            {sortedStudies.length > 0 ? (
                <section className="estudos-home-catalog" aria-labelledby="estudos-catalog-title">
                    <header className="estudos-home-catalog__head">
                        <h2 id="estudos-catalog-title">Meus cursos</h2>
                        <p>Abra um card para ver disciplinas, exercícios e anotações.</p>
                    </header>
                    <div className="estudos-card-grid">
                        {sortedStudies.map((study) => {
                            const disciplines = study.disciplineIds
                                .map((id) => disciplineMap.get(id))
                                .filter((d): d is NonNullable<typeof d> => Boolean(d));
                            return <EstudoCard key={study.id} study={study} disciplines={disciplines} />;
                        })}
                    </div>
                </section>
            ) : null}

            {creating ? (
                <p className="skeleton-visually-hidden" aria-live="polite">
                    Criando curso…
                </p>
            ) : null}

            <EstudosNameModal
                open={courseModalOpen}
                eyebrow="Novo curso"
                title="Nome da formação"
                fieldLabel="Curso / formação"
                placeholder="Ex.: Analytics, MBA, Inglês"
                initialValue="Novo curso"
                submitLabel="Criar curso"
                onClose={() => setCourseModalOpen(false)}
                onSubmit={confirmNewCourse}
            />
        </EstudosPageShell>
    );
}