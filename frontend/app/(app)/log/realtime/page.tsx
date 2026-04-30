'use client';

import { useEffect, useState } from 'react';
import { format, addHours, addMinutes, startOfHour } from 'date-fns';
import api from '@/lib/api';
import { Category, WorkLog } from '@/lib/types';
import ActivityInput from '@/components/ActivityInput';
import CategoryBadge from '@/components/CategoryBadge';
import AttachmentPanel from '@/components/AttachmentPanel';
import toast from 'react-hot-toast';

const CATEGORIES: Category[] = ['Dev', 'Meeting', 'Support', 'Design', 'Research', 'Admin', 'Other'];
const PRESETS = [5, 10, 15, 20, 30, 45, 60];

export default function RealtimeLogPage() {
  const [winStart, setWinStart]       = useState(startOfHour(new Date()));
  const [description, setDescription] = useState('');
  const [category, setCategory]       = useState<Category>('Dev');
  const [durMin, setDurMin]           = useState(60);
  const [customDur, setCustomDur]     = useState('');
  const [submitting, setSubmitting]   = useState(false);
  const [winLogs, setWinLogs]         = useState<WorkLog[]>([]);
  const [loading, setLoading]         = useState(false);

  const winEnd = addHours(winStart, 1);

  // Fetch existing logs for the selected hour window
  useEffect(() => {
    setLoading(true);
    api.get('/logs', { params: { start: winStart.toISOString(), end: winEnd.toISOString() } })
      .then(r => setWinLogs(r.data.data ?? []))
      .catch(() => setWinLogs([]))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winStart.toISOString()]);

  // Total used minutes in window
  const usedMin = winLogs.reduce((acc, l) => {
    const mins = Math.round((new Date(l.end_time).getTime() - new Date(l.start_time).getTime()) / 60000);
    return acc + mins;
  }, 0);
  const remainingMin = Math.max(0, 60 - usedMin);
  const isFull = remainingMin <= 0;

  // Next entry starts right after the last log ends (or at window start)
  const sorted = [...winLogs].sort((a, b) => new Date(b.end_time).getTime() - new Date(a.end_time).getTime());
  const nextStart = sorted.length > 0 ? new Date(sorted[0].end_time) : winStart;
  const effectiveDur = Math.min(durMin, remainingMin);
  const nextEnd = addMinutes(nextStart, effectiveDur);

  // Auto-clamp duration when remaining shrinks
  useEffect(() => {
    if (durMin > remainingMin && remainingMin > 0) {
      setDurMin(remainingMin);
      setCustomDur('');
    }
  }, [remainingMin, durMin]);

  // Ctrl+Enter
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleSubmit(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  const shiftHour = (d: number) => {
    setWinStart(p => addHours(p, d));
    setDurMin(60);
    setCustomDur('');
  };

  const handleSubmit = async () => {
    if (!description.trim()) { toast.error('Please add a description.'); return; }
    if (isFull)              { toast.error('Hour is full — move to the next one.'); return; }
    if (effectiveDur <= 0)   { toast.error('No time remaining in this hour.'); return; }

    setSubmitting(true);
    try {
      const saved = await api.post('/logs', {
        start_time:  nextStart.toISOString(),
        end_time:    nextEnd.toISOString(),
        description: description.trim(),
        category,
        source: 'manual',
      });
      setWinLogs(p => [...p, saved.data]);
      toast.success(`Logged ${effectiveDur}min!`);
      setDescription('');
      setCustomDur('');

      const newUsed = usedMin + effectiveDur;
      if (newUsed >= 60) {
        toast('Hour full — moving to next ⏩');
        setWinStart(p => addHours(p, 1));
      } else {
        setDurMin(Math.min(60 - newUsed, 60));
      }
    } catch {
      toast.error('Failed to save log.');
    } finally {
      setSubmitting(false);
    }
  };

  const pct      = Math.min((usedMin / 60) * 100, 100);
  const barColor = remainingMin <= 10 ? 'bg-red-400' : remainingMin <= 20 ? 'bg-amber-400' : 'bg-indigo-500';
  const [expandedAttachment, setExpandedAttachment] = useState<number | null>(null);

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">⚡ Real-Time Log</h1>
        <p className="text-slate-500 text-sm mt-1">Split your hour into multiple tasks.</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">

        {/* Hour window picker */}
        <div className="flex items-center gap-3 bg-indigo-50 rounded-xl px-4 py-3">
          <button onClick={() => shiftHour(-1)} className="text-slate-400 hover:text-indigo-600 transition text-xl leading-none px-1">‹</button>
          <div className="flex-1 text-center">
            <p className="text-xs font-medium text-indigo-400">Hour Window</p>
            <p className="font-bold text-xl text-indigo-700">{format(winStart, 'HH:mm')} – {format(winEnd, 'HH:mm')}</p>
            <p className="text-xs text-slate-400">{format(winStart, 'EEEE, MMM d')}</p>
          </div>
          <button onClick={() => shiftHour(1)} className="text-slate-400 hover:text-indigo-600 transition text-xl leading-none px-1">›</button>
        </div>

        {/* Time bar */}
        <div>
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-500">{usedMin} min used</span>
            <span className={`font-semibold ${remainingMin <= 10 ? 'text-red-500' : remainingMin <= 20 ? 'text-amber-600' : 'text-slate-500'}`}>
              {remainingMin} min remaining
            </span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
            <div className={`h-full ${barColor} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
          </div>

          {/* Segment mini-map */}
          {winLogs.length > 0 && (
            <div className="flex gap-0.5 mt-2 rounded-full overflow-hidden">
              {[...winLogs]
                .sort((a,b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime())
                .map((l, i) => {
                  const mins = Math.round((new Date(l.end_time).getTime() - new Date(l.start_time).getTime()) / 60000);
                  return (
                    <div
                      key={l.id ?? i}
                      className="h-2 bg-indigo-400 opacity-80 hover:opacity-100 transition"
                      style={{ width: `${(mins / 60) * 100}%` }}
                      title={`${l.description} (${mins}min)`}
                    />
                  );
                })}
            </div>
          )}
        </div>

        {isFull ? (
          <div className="bg-green-50 border border-green-200 rounded-xl px-5 py-4 text-center space-y-2">
            <p className="text-green-700 font-semibold text-sm">✅ This hour is fully logged!</p>
            <button onClick={() => shiftHour(1)} className="text-indigo-600 text-sm font-medium hover:underline">
              Move to next hour →
            </button>
          </div>
        ) : (
          <>
            {/* Next entry preview */}
            <div className="bg-slate-50 border border-slate-100 rounded-xl px-4 py-2 text-xs text-slate-500 flex justify-between">
              <span>Entry starts: <strong className="text-slate-700">{loading ? '…' : format(nextStart, 'HH:mm')}</strong></span>
              <span>Ends: <strong className="text-slate-700">{format(nextEnd, 'HH:mm')}</strong></span>
            </div>

            {/* Duration presets */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Duration</label>
              <div className="flex flex-wrap gap-2">
                {PRESETS.filter(p => p <= remainingMin).map(p => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => { setDurMin(p); setCustomDur(''); }}
                    className={`px-3 py-1.5 rounded-xl border text-sm font-medium transition-all ${
                      durMin === p && !customDur
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'
                    }`}
                  >{p}m</button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={remainingMin}
                  value={customDur}
                  onChange={e => {
                    setCustomDur(e.target.value);
                    const n = parseInt(e.target.value);
                    if (n > 0 && n <= remainingMin) setDurMin(n);
                  }}
                  placeholder="custom"
                  className="w-20 px-3 py-1.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300"
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">Activity Description</label>
              <ActivityInput
                value={description}
                onChange={setDescription}
                autoFocus
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 transition"
                placeholder="What are you working on?"
              />
            </div>

            {/* Category */}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">Category</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(c => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`px-3 py-1.5 rounded-xl border text-sm font-medium transition-all ${
                      category === c
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:border-indigo-300'
                    }`}
                  >{c}</button>
                ))}
              </div>
            </div>

            {/* Submit */}
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition flex items-center justify-center gap-2"
            >
              {submitting
                ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving…</>
                : <>Add Entry ({effectiveDur}m) <span className="text-indigo-300 text-xs">Ctrl+Enter</span></>}
            </button>
          </>
        )}
      </div>

      {/* Logs in current window */}
      {winLogs.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex justify-between items-center">
            <h2 className="font-semibold text-slate-700 text-sm">This Hour&apos;s Entries</h2>
            <span className="text-xs text-slate-400">{usedMin} / 60 min</span>
          </div>
          <ul className="divide-y divide-slate-50">
            {[...winLogs]
              .sort((a,b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime())
              .map((l, i) => {
                const mins = Math.round((new Date(l.end_time).getTime() - new Date(l.start_time).getTime()) / 60000);
                const isExpanded = expandedAttachment === l.id;
                return (
                  <li key={l.id ?? i} className="px-5 py-3">
                    <div className="flex items-center gap-3 group">
                      <span className="text-xs font-mono text-slate-400 w-24 shrink-0">
                        {format(new Date(l.start_time), 'HH:mm')}–{format(new Date(l.end_time), 'HH:mm')}
                      </span>
                      <span className="text-xs bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded shrink-0">{mins}m</span>
                      <span className="flex-1 text-sm text-slate-700 truncate">{l.description}</span>
                      <CategoryBadge category={l.category} />
                      {l.id && (
                        <button
                          onClick={() => setExpandedAttachment(isExpanded ? null : l.id!)}
                          title="Attach proof files"
                          className={`shrink-0 text-xs px-2 py-1 rounded-lg border transition ${
                            isExpanded
                              ? 'bg-indigo-100 border-indigo-300 text-indigo-700'
                              : 'bg-white border-slate-200 text-slate-400 hover:border-indigo-300 hover:text-indigo-600'
                          }`}
                        >
                          📎 Proof
                        </button>
                      )}
                    </div>
                    {isExpanded && l.id && (
                      <div className="mt-3 pt-3 border-t border-slate-100">
                        <AttachmentPanel
                          workLogId={l.id}
                          initialAttachments={l.attachments ?? []}
                        />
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
