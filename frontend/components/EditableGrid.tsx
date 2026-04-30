'use client';

import { Category } from '@/lib/types';
import { useCallback, useEffect, useState } from 'react';
import ActivityInput from './ActivityInput';
import CategoryBadge from './CategoryBadge';

export interface GridRow {
  id: string;
  start_time: string;
  end_time: string;
  description: string;
  category: Category;
  saved?: boolean;
  saving?: boolean;
}

const CATEGORIES: Category[] = ['Dev', 'Meeting', 'Support', 'Design', 'Research', 'Admin', 'Other'];

interface Props {
  rows: GridRow[];
  onChange: (rows: GridRow[]) => void;
  onSave: () => void;
}

export default function EditableGrid({ rows, onChange, onSave }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkCategory, setBulkCategory] = useState<Category>('Dev');
  const [copiedRow, setCopiedRow] = useState<GridRow | null>(null);

  const updateRow = useCallback((id: string, patch: Partial<GridRow>) => {
    onChange(rows.map((r) => r.id === id ? { ...r, ...patch } : r));
  }, [rows, onChange]);

  // Ctrl+S → save
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); onSave(); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onSave]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const applyBulkCategory = () => {
    onChange(rows.map((r) => selected.has(r.id) ? { ...r, category: bulkCategory } : r));
    setSelected(new Set());
  };

  // Ctrl+D on row: fill all rows below with same desc/category
  const fillDown = (rowId: string) => {
    const idx = rows.findIndex((r) => r.id === rowId);
    if (idx < 0) return;
    const src = rows[idx];
    onChange(rows.map((r, i) => i <= idx ? r : { ...r, description: src.description, category: src.category }));
  };

  return (
    <div className="w-full">
      {/* Floating bulk action bar */}
      {selected.size > 0 && (
        <div className="sticky top-0 z-20 mb-3 flex items-center gap-3 bg-indigo-600 text-white px-4 py-2 rounded-xl shadow-lg">
          <span className="text-sm font-medium">{selected.size} row{selected.size > 1 ? 's' : ''} selected</span>
          <select
            value={bulkCategory}
            onChange={(e) => setBulkCategory(e.target.value as Category)}
            className="ml-auto bg-indigo-700 text-white border-0 rounded-lg text-sm px-3 py-1 focus:outline-none"
          >
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          <button onClick={applyBulkCategory} className="bg-white text-indigo-700 font-semibold text-sm px-3 py-1 rounded-lg hover:bg-indigo-50 transition">
            Apply Category
          </button>
          <button onClick={() => setSelected(new Set())} className="text-indigo-200 text-sm hover:text-white">✕ Clear</button>
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="w-10 px-3 py-3 text-center">
                <input type="checkbox"
                  checked={selected.size === rows.length && rows.length > 0}
                  onChange={(e) => setSelected(e.target.checked ? new Set(rows.map(r => r.id)) : new Set())}
                  className="rounded"
                />
              </th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider w-32">Time</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">Activity</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider w-36">Category</th>
              <th className="px-4 py-3 text-center text-xs font-semibold text-slate-500 uppercase tracking-wider w-20">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <GridRowComponent
                key={row.id}
                row={row}
                isSelected={selected.has(row.id)}
                onToggleSelect={() => toggleSelect(row.id)}
                onUpdate={(patch) => updateRow(row.id, patch)}
                onFillDown={() => fillDown(row.id)}
                onCopy={() => setCopiedRow(row)}
                onPaste={() => copiedRow && updateRow(row.id, { description: copiedRow.description, category: copiedRow.category })}
              />
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="text-xs text-slate-400">
          Ctrl+S to save · Ctrl+D to fill down · Ctrl+Shift+C/V to copy/paste row
        </span>
        <button
          onClick={onSave}
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-6 py-2.5 rounded-xl transition-all shadow-sm"
        >
          Save All (Ctrl+S)
        </button>
      </div>
    </div>
  );
}

// Single row component
function GridRowComponent({
  row, isSelected, onToggleSelect, onUpdate, onFillDown, onCopy, onPaste,
}: {
  row: GridRow;
  isSelected: boolean;
  onToggleSelect: () => void;
  onUpdate: (patch: Partial<GridRow>) => void;
  onFillDown: () => void;
  onCopy: () => void;
  onPaste: () => void;
}) {
  const CATEGORIES: Category[] = ['Dev', 'Meeting', 'Support', 'Design', 'Research', 'Admin', 'Other'];

  const handleDescKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'd') { e.preventDefault(); onFillDown(); }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'C') { e.preventDefault(); onCopy(); }
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'V') { e.preventDefault(); onPaste(); }
  };

  const startDt = new Date(row.start_time);
  const endDt   = new Date(row.end_time);
  const fmt     = (d: Date) => `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
  const timeLabel = `${fmt(startDt)} – ${fmt(endDt)}`;

  return (
    <tr className={`transition-colors ${isSelected ? 'bg-indigo-50' : row.saved ? 'bg-green-50' : 'hover:bg-slate-50'}`}>
      <td className="px-3 py-2 text-center">
        <input type="checkbox" checked={isSelected} onChange={onToggleSelect} className="rounded" />
      </td>
      <td className="px-4 py-2 text-slate-500 font-mono text-xs whitespace-nowrap">{timeLabel}</td>
      <td className="px-4 py-2">
        <ActivityInput
          value={row.description}
          onChange={(v) => onUpdate({ description: v })}
          onKeyDown={handleDescKeyDown}
          className="w-full bg-transparent border-b border-transparent focus:border-indigo-300 focus:outline-none py-1 text-sm text-slate-800 placeholder-slate-300"
          placeholder="Describe the activity…"
        />
      </td>
      <td className="px-4 py-2">
        <select
          value={row.category}
          onChange={(e) => onUpdate({ category: e.target.value as Category })}
          className="bg-transparent border-b border-transparent focus:border-indigo-300 focus:outline-none text-sm text-slate-700 py-1 w-full"
        >
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </td>
      <td className="px-4 py-2 text-center">
        <div className="flex items-center justify-center gap-1">
          {row.saving && <span className="w-3 h-3 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />}
          {row.saved && !row.saving && <span className="text-green-500 text-xs">✓</span>}
        </div>
      </td>
    </tr>
  );
}
