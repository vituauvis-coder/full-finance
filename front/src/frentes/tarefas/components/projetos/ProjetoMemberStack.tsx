import type { LifeProjectMember } from '../../types';

type Props = {
    members: LifeProjectMember[];
    limit?: number;
};

function initials(name?: string | null, email?: string | null) {
    const base = String(name ?? email ?? '?').trim();
    const parts = base.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return base.slice(0, 2).toUpperCase();
}

export function ProjetoMemberStack({ members, limit = 5 }: Props) {
    const slice = members.slice(0, limit);
  const extra = members.length - slice.length;
    return (
        <span className="tarefas-projeto-members" aria-label={`${members.length} membros`}>
            {slice.map((m) => (
                <span key={m.id} className="tarefas-projeto-members__avatar" title={m.name ?? m.email ?? ''}>
                    {m.profilePhotoURL ? (
                        <img src={m.profilePhotoURL} alt="" />
                    ) : (
                        <span aria-hidden="true">{initials(m.name, m.email)}</span>
                    )}
                </span>
            ))}
            {extra > 0 ? <span className="tarefas-projeto-members__more">+{extra}</span> : null}
        </span>
    );
}