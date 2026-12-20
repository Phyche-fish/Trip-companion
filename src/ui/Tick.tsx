import { Check } from 'lucide-react';
export function Tick({ done, name, onChange }: { done: boolean; name: string; onChange: (d: boolean) => void }) {
  return <button type="button" role="checkbox" aria-checked={done} aria-label={`${name}, done`} className="tick" onClick={(e) => { e.stopPropagation(); onChange(!done); }}><span><Check size={18} strokeWidth={3} aria-hidden /></span></button>;
}
