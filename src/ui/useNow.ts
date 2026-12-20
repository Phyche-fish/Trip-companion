import { useEffect, useState } from 'react';
export function useNow() {
  const [now, set] = useState(Date.now);
  useEffect(() => {
    const tick = () => set(Date.now()), id = setInterval(tick, 20_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  return now;
}
