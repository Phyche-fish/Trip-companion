import { useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';

/**
 * New versions install themselves. One found as the app opens is applied straight
 * away; one found later waits until the app is closed or put in the background.
 * Nothing someone is typing or dragging is ever interrupted.
 */
export function useAutoUpdate() {
  useEffect(() => {
    if (import.meta.env.MODE === 'single' || import.meta.env.DEV || !('serviceWorker' in navigator)) return;
    let ready = false, touched = false;
    const busy = () => !!document.querySelector('dialog[open], .lifted') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
    const apply = () => { if (ready && !busy() && (!touched || document.visibilityState === 'hidden')) { ready = false; void update(true); } };
    let check = () => {};
    const update = registerSW({
      onNeedRefresh: () => { ready = true; apply(); },
      onRegisteredSW: (_url, r) => { check = () => void r?.update().catch(() => {}); },
    });
    const touch = () => { touched = true; };
    const seen = () => { if (document.visibilityState === 'visible') { touched = false; check(); } apply(); };
    addEventListener('pointerdown', touch); addEventListener('keydown', touch);
    document.addEventListener('visibilitychange', seen);
    return () => { removeEventListener('pointerdown', touch); removeEventListener('keydown', touch); document.removeEventListener('visibilitychange', seen); };
  }, []);
}
