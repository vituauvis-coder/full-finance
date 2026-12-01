import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MaterialIcon } from '../../../../components/icons/MaterialIcon';
import {
    popoverCoordsFromTrigger,
    resolvePopoverPlacement,
    type PopCoords,
    type PopoverPlacement
} from '../../../../components/ui/date-picker/popoverCoords';
import {
    fetchUsersForSplit,
    type SplitUserOption
} from '../../../dinheiro/api/expenseSplits';
import type { LifeProjectMember } from '../../types';

type Props = {
    members: LifeProjectMember[];
    canManage: boolean;
    inviteBusy?: boolean;
    inviteError?: string | null;
    onInvite: (userId: string) => void;
    onRemove?: (userId: string) => void;
};

const MENU_LAYOUT = { widthPx: 280, anchorHeightPx: 240 };

function initials(name?: string | null, email?: string | null) {
    const base = String(name ?? email ?? '?').trim();
    const parts = base.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return base.slice(0, 2).toUpperCase();
}

function MemberAvatar({
    name,
    email,
    photo,
    className = ''
}: {
    name?: string | null;
    email?: string | null;
    photo?: string | null;
    className?: string;
}) {
    return (
        <span className={`projeto-members-field__avatar ${className}`.trim()} aria-hidden="true">
            {photo ? <img src={photo} alt="" /> : <span>{initials(name, email)}</span>}
        </span>
    );
}

export function ProjetoMembersField({
    members,
    canManage,
    inviteBusy,
    inviteError,
    onInvite,
    onRemove
}: Props) {
    const [users, setUsers] = useState<SplitUserOption[]>([]);
    const [usersError, setUsersError] = useState<string | null>(null);
    const [usersLoading, setUsersLoading] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const placementRef = useRef<PopoverPlacement | null>(null);
    const [coords, setCoords] = useState<PopCoords | null>(null);

    const memberIds = useMemo(() => new Set(members.map((m) => m.userId)), [members]);

    const inviteOptions = useMemo(
        () => users.filter((u) => u.id && !memberIds.has(u.id)),
        [users, memberIds]
    );

    const updateCoords = useCallback(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        if (!placementRef.current) {
            placementRef.current = resolvePopoverPlacement(trigger, MENU_LAYOUT.anchorHeightPx);
        }
        setCoords(popoverCoordsFromTrigger(trigger, placementRef.current, MENU_LAYOUT));
    }, []);

    useEffect(() => {
        if (!canManage) return;
        setUsersLoading(true);
        setUsersError(null);
        void fetchUsersForSplit()
            .then((r) => setUsers(r.users ?? []))
            .catch((err) => {
                setUsers([]);
                setUsersError(err instanceof Error ? err.message : 'Erro ao carregar usuários');
            })
            .finally(() => setUsersLoading(false));
    }, [canManage]);

    useLayoutEffect(() => {
        if (!menuOpen) return;
        updateCoords();
        const id = requestAnimationFrame(updateCoords);
        window.addEventListener('resize', updateCoords);
        window.addEventListener('scroll', updateCoords, true);
        return () => {
            cancelAnimationFrame(id);
            window.removeEventListener('resize', updateCoords);
            window.removeEventListener('scroll', updateCoords, true);
        };
    }, [menuOpen, updateCoords]);

    useEffect(() => {
        if (!menuOpen) placementRef.current = null;
    }, [menuOpen]);

    useEffect(() => {
        if (!menuOpen) return;
        const onPointer = (e: MouseEvent) => {
            const t = e.target as Node;
            if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return;
            setMenuOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('mousedown', onPointer, true);
        window.addEventListener('keydown', onKey, true);
        return () => {
            document.removeEventListener('mousedown', onPointer, true);
            window.removeEventListener('keydown', onKey, true);
        };
    }, [menuOpen]);

    function toggleMenu() {
        if (!canManage) return;
        if (menuOpen) setMenuOpen(false);
        else {
            if (triggerRef.current) {
                placementRef.current = resolvePopoverPlacement(triggerRef.current, MENU_LAYOUT.anchorHeightPx);
                setCoords(
                    popoverCoordsFromTrigger(triggerRef.current, placementRef.current, MENU_LAYOUT)
                );
            }
            setMenuOpen(true);
        }
    }

    function pickUser(userId: string) {
        if (inviteBusy) return;
        if (memberIds.has(userId)) {
            setMenuOpen(false);
            return;
        }
        onInvite(userId);
        setMenuOpen(false);
    }

    const menuPortal =
        menuOpen && coords && canManage
            ? createPortal(
                  <div
                      ref={menuRef}
                      className="projeto-members-field__menu projeto-members-field__menu--portal"
                      role="listbox"
                      aria-label="Adicionar membro"
                      style={{ position: 'fixed', top: coords.top, left: coords.left, width: coords.width, zIndex: 12000 }}
                  >
                      {usersLoading ? (
                          <p className="projeto-members-field__menu-empty">Carregando…</p>
                      ) : inviteOptions.length === 0 ? (
                          <p className="projeto-members-field__menu-empty">Ninguém disponível</p>
                      ) : (
                          <ul>
                              {inviteOptions.map((u) => (
                                  <li key={u.id}>
                                      <button
                                          type="button"
                                          className="projeto-members-field__menu-option"
                                          role="option"
                                          disabled={inviteBusy}
                                          onClick={() => pickUser(u.id)}
                                      >
                                          <MemberAvatar name={u.name} email={u.email} />
                                          <span className="projeto-members-field__menu-name">
                                              {u.name?.trim() || u.email}
                                          </span>
                                      </button>
                                  </li>
                              ))}
                          </ul>
                      )}
                  </div>,
                  document.body
              )
            : null;

    return (
        <div className="projeto-members-field">
            <button
                ref={triggerRef}
                type="button"
                className={`projeto-members-field__combo${canManage ? ' is-manageable' : ''}${menuOpen ? ' is-open' : ''}`}
                aria-haspopup={canManage ? 'listbox' : undefined}
                aria-expanded={canManage ? menuOpen : undefined}
                disabled={!canManage && members.length === 0}
                onClick={() => {
                    if (canManage) toggleMenu();
                }}
            >
                {members.length === 0 ? (
                    <span className="projeto-members-field__placeholder">Membros</span>
                ) : (
                    members.map((m) => {
                        const label = m.name ?? m.email ?? 'Membro';
                        const isOwner = m.role === 'owner';
                        return (
                            <span key={m.userId} className="projeto-members-field__chip">
                                <MemberAvatar name={m.name} email={m.email} photo={m.profilePhotoURL} />
                                <span className="projeto-members-field__chip-label">{label}</span>
                                {canManage && !isOwner && onRemove ? (
                                    <span
                                        role="button"
                                        tabIndex={0}
                                        className="projeto-members-field__chip-remove"
                                        aria-label={`Remover ${label}`}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            if (!inviteBusy) onRemove(m.userId);
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key !== 'Enter' && e.key !== ' ') return;
                                            e.preventDefault();
                                            e.stopPropagation();
                                            if (!inviteBusy) onRemove(m.userId);
                                        }}
                                    >
                                        <MaterialIcon name="close" variant="app" opticalSize={14} />
                                    </span>
                                ) : null}
                            </span>
                        );
                    })
                )}
                {canManage ? (
                    <MaterialIcon
                        name="expand_more"
                        variant="app"
                        opticalSize={20}
                        className="projeto-members-field__chevron"
                    />
                ) : null}
            </button>
            {usersError || inviteError ? (
                <p className="projeto-members-field__invite-error" role="alert">
                    {usersError ?? inviteError}
                </p>
            ) : null}
            {menuPortal}
        </div>
    );
}