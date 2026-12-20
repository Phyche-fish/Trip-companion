import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
export function useOffline() {
  const [updateReady, setUpdateReady] = useState(false);
  const update = useRef<(reload?: boolean) => Promise<void>>(undefined);
  useEffect(() => {
    if (import.meta.env.MODE === 'single' || import.meta.env.DEV || !('serviceWorker' in navigator)) return;
    update.current = registerSW({ onNeedRefresh: () => setUpdateReady(true) });
  }, []);
  return { updateReady, restart: useCallback(() => void update.current?.(true), []) };
}
