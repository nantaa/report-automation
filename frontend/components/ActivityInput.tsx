'use client';

import { useEffect, useRef, useState } from 'react';
import api from '@/lib/api';
import { Category, Suggestion } from '@/lib/types';

interface Props {
  value: string;
  onChange: (val: string) => void;
  onSelect?: (s: Suggestion) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}

export default function ActivityInput({ value, onChange, onSelect, onKeyDown: externalKeyDown, placeholder, className, autoFocus }: Props) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (value.trim().length < 1) { setSuggestions([]); setOpen(false); return; }

    debounceRef.current = setTimeout(async () => {
      try {
        const res = await api.get(`/suggestions?q=${encodeURIComponent(value)}`);
        setSuggestions(res.data.data || []);
        setOpen(true);
        setActiveIdx(-1);
      } catch { /* ignore */ }
    }, 300);
  }, [value]);

  const pick = (s: Suggestion) => {
    onChange(s.description);
    onSelect?.(s);
    setOpen(false);
    setSuggestions([]);
  };

  const handleKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Let external handler run first (e.g. grid shortcuts)
    externalKeyDown?.(e);
    if (!open) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1)); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setActiveIdx((i) => Math.max(i - 1, -1)); }
    if (e.key === 'Enter' && activeIdx >= 0) { e.preventDefault(); pick(suggestions[activeIdx]); }
    if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="relative w-full">
      <input
        type="text"
        className={`w-full ${className ?? ''}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKey}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        placeholder={placeholder ?? 'What did you work on?'}
        autoFocus={autoFocus}
        autoComplete="off"
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute z-50 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden text-sm">
          {suggestions.map((s, i) => (
            <li
              key={i}
              onMouseDown={() => pick(s)}
              className={`px-4 py-2.5 cursor-pointer flex items-center justify-between gap-2 transition-colors ${i === activeIdx ? 'bg-indigo-50 text-indigo-700' : 'hover:bg-slate-50'}`}
            >
              <span className="truncate">{s.description}</span>
              <span className="text-xs text-slate-400 shrink-0">{s.category}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
