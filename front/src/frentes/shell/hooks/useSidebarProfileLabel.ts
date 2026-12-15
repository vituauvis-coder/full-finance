import { useEffect, useState } from 'react';
import { fetchProfile } from '../../../lib/profileHttp';
import { PROFILE_UPDATED_EVENT } from '../../../lib/profileEvents';
import {
    sidebarProfileFromEmail,
    type SidebarProfileView
} from '../../../lib/sidebarProfileDisplay';
import type { UserProfile } from '../../../lib/types/finance';

function viewFromBundleProfile(email: string, profile: UserProfile | null | undefined): SidebarProfileView | null {
    if (!profile) return null;
    const savedName = (profile.name || '').trim();
    if (!savedName) return null;
    return {
        title: savedName,
        subtitle: email,
        initial: savedName.charAt(0).toUpperCase()
    };
}

function applyPhotoToSidebar(profilePhotoURL?: string | null) {
    const img = document.getElementById('sidebar-user-photo') as HTMLImageElement | null;
    if (!img) return;
    if (profilePhotoURL) img.src = profilePhotoURL;
    else img.removeAttribute('src');
}

export function useSidebarProfileLabel(
    email: string,
    bundleProfile?: UserProfile | null
) {
    const [view, setView] = useState<SidebarProfileView>(() => {
        const fromBundle = viewFromBundleProfile(email, bundleProfile);
        return fromBundle ?? sidebarProfileFromEmail(email);
    });

    useEffect(() => {
        const fromBundle = viewFromBundleProfile(email, bundleProfile);
        if (fromBundle) {
            setView(fromBundle);
            applyPhotoToSidebar(bundleProfile?.profilePhotoURL);
        }
    }, [email, bundleProfile?.name, bundleProfile?.profilePhotoURL]);

    useEffect(() => {
        let cancelled = false;
        const sync = async (force = false) => {
            if (!force && bundleProfile?.name) return;
            try {
                const data = await fetchProfile();
                if (cancelled) return;
                const savedName = (data.name || '').trim();
                const next = savedName
                    ? {
                          title: savedName,
                          subtitle: email,
                          initial: savedName.charAt(0).toUpperCase()
                      }
                    : sidebarProfileFromEmail(email);
                setView(next);
                applyPhotoToSidebar(data.profilePhotoURL);
            } catch {
                if (!cancelled) setView(sidebarProfileFromEmail(email));
            }
        };
        void sync();
        const onProfileEvent = () => {
            void sync(true);
        };
        window.addEventListener(PROFILE_UPDATED_EVENT, onProfileEvent);
        return () => {
            cancelled = true;
            window.removeEventListener(PROFILE_UPDATED_EVENT, onProfileEvent);
        };
    }, [email, bundleProfile?.name]);

    return view;
}