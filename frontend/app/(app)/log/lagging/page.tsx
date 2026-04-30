'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { format } from 'date-fns';
import api from '@/lib/api';
import { Category, Suggestion, WorkLog } from '@/lib/types';
import EditableGrid, { GridRow } from '@/components/EditableGrid';
import AttachmentPanel from '@/components/AttachmentPanel';
import toast from 'react-hot-toast';
import { v4 as uuidv4 } from 'uuid';

const CATEGORIES: Category[] = ['Dev', 'Meeting', 'Support', 'Design', 'Research', 'Admin', 'Other'];
const PRESETS = [5, 10, 15, 20, 30, 45, 60];

interface TaskTemplate {
  id: string;
  description: string;
  category: Category;
  durationMin: number;
}

function LaggingContent() {
  const params    = useSearchParams();
  const todayStr  = format(new Date(), 'yyyy-MM-dd');

  const [date, setDate]           = useState(params.get('date') || todayStr);
  const [startHour, setStartHour] = useState(parseInt(params.get('start') || '8', 10));
  const [endHour, setEndHour]     = useState(parseInt(params.get('end')   || '17', 10));
  const [step, setStep]           = useState<1 | 2 | 3>(1);

  // Task templates (what fills each hour)
  const [tasks, setTasks]       = useState<TaskTemplate[]>([
    { id: uuidv4(), description: '', category: 'Dev', durationMin: 60 },
  ]);
  const [patterns, setPatterns] = useState<Suggestion[]>([]);
  const [rows, setRows]         = useState<GridRow[]>([]);
  const [savedLogs, setSavedLogs] = useState<{ id: number; description: string; start_time: string; end_time: string }[]>([]);
  const [expandedProof, setExpandedProof] = useState<number | null>(null);

  // Existing logs for the date (for availability heatmap)
  const [existingLogs, setExistingLogs]   = useState<WorkLog[]>([]);
  const [checkingDate, setCheckingDate]   = useState(false);

  const loadExistingLogs = useCallback(async (d: string) => {
    setCheckingDate(true);
    try {
      const res = await api.get(`/logs?date=${d}`);
      setExistingLogs(res.data.data || []);
    } catch { /* ignore */ }
    finally { setCheckingDate(false); }
  }, []);

  useEffect(() => { loadExistingLogs(date); }, [date, loadExistingLogs]);
  useEffect(() => {
    api.get('/patterns').then(r => setPatterns(r.data.data || [])).catch(() => {});
  }, []);

  // Taken hours (uses JS local timezone — correct for browser)
  const takenHours = new Set<number>();
  existingLogs.forEach(log => {
    const s = new Date(log.start_time).getHours();
    const e = new Date(log.end_time).getHours();
    for (let h = s; h < e; h++) takenHours.add(h);
  });

  const totalHours    = Math.max(0, endHour - startHour);
  const freeHours     = Array.from({ length: totalHours }, (_, i) => startHour + i).filter(h => !takenHours.has(h));
  const conflictCount = totalHours - freeHours.length;

  // Task budget
  const usedMin     = tasks.reduce((a, t) => a + t.durationMin, 0);
  const remainingMin = Math.max(0, 60 - usedMin);
  const budgetFull  = remainingMin === 0;

  // ── Task helpers ──────────────────────────────────────────────────────────
  const addTask = () => {
    if (budgetFull) { toast.error('Already at 60 min — adjust existing tasks first.'); return; }
    setTasks(p => [...p, { id: uuidv4(), description: '', category: 'Dev', durationMin: Math.min(60, remainingMin) }]);
  };

  const updateTask = (id: string, patch: Partial<TaskTemplate>) =>
    setTasks(p => p.map(t => (t.id === id ? { ...t, ...patch } : t)));

  const removeTask = (id: string) =>
    setTasks(p => p.filter(t => t.id !== id));

  // ── Generate grid rows ─────────────────────────────────────────────────────
  const generateRows = () => {
    if (tasks.every(t => !t.description.trim())) { toast.error('Please fill in at least one description.'); return; }
    if (freeHours.length === 0) { toast.error('No free hours in range.'); return; }
    if (usedMin === 0) { toast.error('Add at least one task with a duration.'); return; }

    const generated: GridRow[] = [];

    freeHours.forEach(h => {
      // Local midnight of selected date
      const dayBase = new Date(`${date}T00:00:00`);
      let cursor = new Date(dayBase.getTime() + h * 3600000); // start of this hour

      tasks.forEach(task => {
        if (!task.description.trim() || task.durationMin <= 0) return;
        const start = new Date(cursor.getTime());
        const end   = new Date(cursor.getTime() + task.durationMin * 60000);
        generated.push({
          id:          uuidv4(),
          start_time:  start.toISOString(),
          end_time:    end.toISOString(),
          description: task.description,
          category:    task.category,
          saved:       false,
        });
        cursor = end;
      });
    });

    if (conflictCount > 0) {
      toast(`${conflictCount} already-logged hour${conflictCount > 1 ? 's' : ''} skipped.`, { icon: '⚠️' });
    }

    setRows(generated);
    setStep(3);
  };

  // ── Save all ───────────────────────────────────────────────────────────────
  const saveAll = useCallback(async () => {
    if (rows.length === 0) return;
    setRows(p => p.map(r => ({ ...r, saving: true })));
    try {
      const res = await api.post('/logs/bulk', {
        entries: rows.map(r => ({
          start_time:   r.start_time,
          end_time:     r.end_time,
          description:  r.description,
          category:     r.category,
          is_generated: true,
          source:       'bulk',
        })),
      });
      const returned: WorkLog[] = res.data.data ?? [];
      setRows(p => p.map(r => ({ ...r, saving: false, saved: true })));
      setSavedLogs(returned.map(l => ({
        id: l.id,
        description: l.description,
        start_time: l.start_time,
        end_time: l.end_time,
      })));
      toast.success(`${returned.length || rows.length} entries saved!`);
    } catch {
      setRows(p => p.map(r => ({ ...r, saving: false })));
      toast.error('Failed to save. Retry.');
    }
  }, [rows]);

  const pct      = Math.min((usedMin / 60) * 100, 100);
  const barColor = budgetFull ? 'bg-emerald-500' : remainingMin <= 15 ? 'bg-amber-400' : 'bg-indigo-500';

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">🕐 Lagging Fill</h1>
        <p className="text-slate-500 text-sm mt-1">Backfill hours fast — split each hour into multiple tasks.</p>
      </div>

      {/* ── Step 1: Date & range ─────────────────────────────────────────── */}
      <div className={`bg-white rounded-2xl border shadow-sm p-6 space-y-5 ${step >= 1 ? 'border-slate-200' : 'border-slate-100'}`}>
        <div className="flex items-center gap-2">
          <StepBadge n={1} active={step >= 1} />
          <h2 className="font-semibold text-slate-800">Select Time Range</h2>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Date</label>
            <input type="date" value={date} onChange={e => { setDate(e.target.value); setRows([]); setStep(1); }}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Start Hour</label>
            <select value={startHour} onChange={e => { setStartHour(Number(e.target.value)); setRows([]); setStep(1); }}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300">
              {Array.from({ length: 17 }, (_, i) => i + 6).map(h => (
                <option key={h} value={h}>{String(h).padStart(2,'0')}:00</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">End Hour</label>
            <select value={endHour} onChange={e => { setEndHour(Number(e.target.value)); setRows([]); setStep(1); }}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300">
              {Array.from({ length: 17 }, (_, i) => i + 7).map(h => (
                <option key={h} value={h}>{String(h).padStart(2,'0')}:00</option>
              ))}
            </select>
          </div>
        </div>

        {/* Availability heatmap */}
        {totalHours > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500">
              {checkingDate ? 'Checking availability…' : `Availability for ${date}`}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: totalHours }, (_, i) => startHour + i).map(h => {
                const taken = takenHours.has(h);
                return (
                  <div key={h} title={taken ? `${String(h).padStart(2,'0')}:00 — logged` : `${String(h).padStart(2,'0')}:00 — free`}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                      taken ? 'bg-red-100 border-red-200 text-red-500 line-through' : 'bg-green-50 border-green-200 text-green-700'
                    }`}>
                    {String(h).padStart(2,'0')}:00
                  </div>
                );
              })}
            </div>
            <div className={`rounded-xl px-4 py-2.5 text-sm font-medium ${
              freeHours.length === 0 ? 'bg-red-50 text-red-700 border border-red-200'
              : conflictCount > 0    ? 'bg-amber-50 text-amber-700 border border-amber-200'
              : 'bg-indigo-50 text-indigo-700'
            }`}>
              {freeHours.length === 0
                ? '⛔ All hours already logged — pick a different range'
                : conflictCount > 0
                  ? `⚠️ ${conflictCount} logged, ${freeHours.length} free hours will be filled`
                  : `⏱ ${freeHours.length} free hours to fill`}
            </div>
          </div>
        )}
      </div>

      {/* ── Step 2: Task builder ─────────────────────────────────────────── */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <div className="flex items-center gap-2">
          <StepBadge n={2} active={step >= 2} />
          <h2 className="font-semibold text-slate-800">Build Hour Template</h2>
          <span className="ml-auto text-xs text-slate-400">Repeated across each free hour</span>
        </div>

        {/* Time budget bar */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-500">{usedMin} / 60 min planned</span>
            <span className={`font-semibold ${budgetFull ? 'text-emerald-600' : remainingMin <= 15 ? 'text-amber-600' : 'text-slate-500'}`}>
              {budgetFull ? '✅ Hour full' : `${remainingMin} min remaining`}
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
            <div className={`h-full ${barColor} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
          </div>
          {/* Segment map */}
          {tasks.length > 1 && (
            <div className="flex gap-0.5 mt-1.5 rounded-full overflow-hidden">
              {tasks.map((t, i) => (
                <div key={t.id}
                  className="h-1.5 bg-indigo-400 opacity-70"
                  style={{ width: `${(t.durationMin / 60) * 100}%` }}
                  title={`${t.description || '…'} (${t.durationMin}m)`} />
              ))}
            </div>
          )}
        </div>

        {/* Task rows */}
        <div className="space-y-3">
          {tasks.map((task, idx) => (
            <div key={task.id} className="flex gap-3 items-start p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="text-xs font-bold text-slate-400 mt-2.5 w-4 shrink-0">{idx + 1}</div>

              {/* Description */}
              <div className="flex-1">
                <input
                  type="text"
                  value={task.description}
                  onChange={e => updateTask(task.id, { description: e.target.value })}
                  placeholder="What were you working on?"
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-white"
                />
                {/* Pattern suggestions for this task */}
                {patterns.length > 0 && !task.description && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {patterns.slice(0, 4).map((p, i) => (
                      <button key={i} onClick={() => updateTask(task.id, { description: p.description, category: p.category })}
                        className="px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-slate-500 text-xs hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-700 transition">
                        {p.description}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Category */}
              <select value={task.category} onChange={e => updateTask(task.id, { category: e.target.value as Category })}
                className="border border-slate-200 rounded-xl px-2 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-300 bg-white shrink-0">
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>

              {/* Duration presets */}
              <div className="flex gap-1 flex-wrap shrink-0 max-w-[180px]">
                {PRESETS.filter(p => p <= task.durationMin + remainingMin).map(p => (
                  <button key={p} type="button"
                    onClick={() => updateTask(task.id, { durationMin: p })}
                    className={`px-2 py-1 rounded-lg border text-xs font-semibold transition ${
                      task.durationMin === p
                        ? 'bg-indigo-600 border-indigo-600 text-white'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'
                    }`}>
                    {p}m
                  </button>
                ))}
              </div>

              {/* Remove */}
              {tasks.length > 1 && (
                <button onClick={() => removeTask(task.id)}
                  className="text-slate-300 hover:text-red-400 transition text-lg leading-none mt-1.5 shrink-0">✕</button>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-3">
          <button onClick={addTask} disabled={budgetFull}
            className="px-4 py-2 rounded-xl border border-dashed border-slate-300 text-slate-500 text-sm hover:border-indigo-400 hover:text-indigo-600 transition disabled:opacity-40">
            + Add Task
          </button>
          <button
            onClick={generateRows}
            disabled={freeHours.length === 0 || tasks.every(t => !t.description.trim())}
            className="flex-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold px-6 py-2.5 rounded-xl text-sm transition"
          >
            {freeHours.length === 0
              ? 'No free hours'
              : `Generate ${freeHours.length * tasks.filter(t => t.description.trim()).length} Entries →`}
          </button>
        </div>
      </div>

      {/* ── Step 3: Review & Save ────────────────────────────────────────── */}
      {rows.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2">
            <StepBadge n={3} active />
            <h2 className="font-semibold text-slate-800">Review &amp; Save</h2>
            <span className="ml-auto text-xs text-slate-400">{rows.length} entries across {freeHours.length} hours</span>
          </div>
          <EditableGrid rows={rows} onChange={setRows} onSave={saveAll} />
        </div>
      )}

      {/* ── Step 4: Attach Proof (optional, shown after save) ──────────────── */}
      {savedLogs.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-2">
            <StepBadge n={4} active />
            <h2 className="font-semibold text-slate-800">Attach Proof <span className="text-slate-400 font-normal text-sm">(optional)</span></h2>
            <span className="ml-auto text-xs text-slate-400">Upload evidence files per log entry</span>
          </div>
          <ul className="divide-y divide-slate-100">
            {savedLogs.map(l => {
              const isExpanded = expandedProof === l.id;
              return (
                <li key={l.id} className="py-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono text-slate-400 w-28 shrink-0">
                      {format(new Date(l.start_time), 'HH:mm')}–{format(new Date(l.end_time), 'HH:mm')}
                    </span>
                    <span className="flex-1 text-sm text-slate-700 truncate">{l.description}</span>
                    <button
                      onClick={() => setExpandedProof(isExpanded ? null : l.id)}
                      className={`shrink-0 text-xs px-3 py-1.5 rounded-lg border transition ${
                        isExpanded
                          ? 'bg-indigo-100 border-indigo-300 text-indigo-700'
                          : 'bg-white border-slate-200 text-slate-500 hover:border-indigo-300 hover:text-indigo-600'
                      }`}
                    >
                      📎 Proof
                    </button>
                  </div>
                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <AttachmentPanel workLogId={l.id} initialAttachments={[]} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function StepBadge({ n, active }: { n: number; active: boolean }) {
  return (
    <div className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
      active ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-400'
    }`}>{n}</div>
  );
}

export default function LaggingPage() {
  return (
    <Suspense fallback={<div className="flex justify-center pt-20"><div className="w-6 h-6 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin" /></div>}>
      <LaggingContent />
    </Suspense>
  );
}
