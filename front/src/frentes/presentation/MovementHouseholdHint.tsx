/** H-01 — identificação discreta de lançamento de outro membro da casa (lista household). */
export function MovementHouseholdHint(props: { visible: boolean }) {
    if (!props.visible) return null;
    return (
        <span
            className="movement-household-hint"
            title="Lançamento em conta compartilhada registrado por outro membro da casa"
        >
            casa
        </span>
    );
}

export function movementIsHouseholdPeer(
    movement: { userId?: string } | null | undefined,
    sessionUserId: string | null | undefined
): boolean {
    const uid = String(sessionUserId ?? '').trim();
    const author = String(movement?.userId ?? '').trim();
    if (!uid || !author) return false;
    return author !== uid;
}