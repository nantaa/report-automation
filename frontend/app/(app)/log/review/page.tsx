'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { WorkLog, GapSlot } from '@/lib/types';
import { format } from 'date-fns';
import CategoryBadge from '@/components/CategoryBadge';
import HourGapBanner from '@/components/HourGapBanner';
import AttachmentPanel from '@/components/AttachmentPanel';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';

export default function ReviewLogPage() {
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [logs, setLogs]           = useState<WorkLog[]>([]);
  const [gaps, setGaps]           = useState<GapSlot[]>([]);
  const [overlaps, setOverlaps]   = useState<number[]>([]);
  const [loading, setLoading]     = useState(true);
  const [deleting, setDeleting]   = useState<number | null>(null);
  const [expandedLog, setExpandedLog] = useState<number | null>(null);

  const loadLogs = () => {
    setLoading(true);
    api.get(`/logs?date=${selectedDate}`)
      .then((res) => {
        setLogs(res.data.data || []);
        setGaps(res.data.gaps || []);
        setOverlaps(res.data.overlaps || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => { loadLogs(); }, [selectedDate]);

  const handleDelete = async (log: WorkLog) => {
    if (!confirm(`Delete log: "${log.description}" (${format(new Date(log.start_time), 'HH:mm')}–${format(new Date(log.end_time), 'HH:mm')})?`)) return;
    setDeleting(log.id);
    try {
      await api.delete(`/logs/${log.id}`);
      toast.success('Log deleted');
      loadLogs(); // refresh to recalculate overlaps & gaps
    } catch {
      toast.error('Failed to delete');
    } finally {
      setDeleting(null);
    }
  };

  const totalLoggedMin = logs.reduce((acc, l) => {
    return acc + Math.round((new Date(l.end_time).getTime() - new Date(l.start_time).getTime()) / 60000);
  }, 0);
  const totalLogged = (totalLoggedMin / 60).toFixed(1).replace(/\.0$/, '');

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Review Log</h1>
          <p className="text-slate-500 text-sm mt-1">Review and manage your logs for any specific date.</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="text-sm font-medium text-slate-600">Select Date:</label>
          <input 
            type="date" 
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="border-slate-200 rounded-xl focus:ring-indigo-500 focus:border-indigo-500 text-sm py-2 px-3 shadow-sm"
          />
        </div>
      </div>

      {/* Gap Banner */}
      <HourGapBanner gaps={gaps} />

      {/* Overlap alert */}
      {overlaps.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl px-5 py-4 flex items-start gap-3">
          <span className="text-red-500 text-xl shrink-0">⚠️</span>
          <div>
            <p className="text-sm font-semibold text-red-700">
              {overlaps.length} overlapping log{overlaps.length > 1 ? 's' : ''} detected
            </p>
            <p className="text-xs text-red-500 mt-0.5">
              Highlighted in red below — delete the duplicate to resolve.
            </p>
          </div>
        </div>
      )}

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard label="Hours Logged" value={`${totalLogged}h`}         icon="⏱"  color="indigo" />
        <StatCard label="Missing Hours" value={`${gaps.length}h`}         icon="⚠️" color={gaps.length > 0 ? 'amber' : 'green'} />
        <StatCard label="Log Entries"   value={String(logs.length)}       icon="📝" color="slate" />
      </div>

      {/* Logs for selected date */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">Logs for {format(new Date(selectedDate), 'MMM d, yyyy')}</h2>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <div className="w-6 h-6 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin" />
          </div>
        ) : logs.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-slate-400 text-sm">No logs on this date.</p>
            <Link href={`/log/realtime?date=${selectedDate}`} className="text-indigo-600 text-sm font-medium mt-2 inline-block hover:underline">
              Start logging →
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {logs.map((log) => {
              const isOverlap = overlaps.includes(log.id);
              return (
                <li
                  key={log.id}
                  className={`flex flex-col group transition ${
                    isOverlap ? 'bg-red-50 border-l-4 border-red-400' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="px-5 py-3.5 flex items-center gap-4">
                    {/* Time */}
                    <span className={`text-xs font-mono w-24 shrink-0 ${isOverlap ? 'text-red-500 font-bold' : 'text-slate-400'}`}>
                      {format(new Date(log.start_time), 'HH:mm')}–{format(new Date(log.end_time), 'HH:mm')}
                    </span>

                    {/* Description */}
                    <span className="flex-1 text-sm text-slate-700 truncate">{log.description}</span>

                    {/* Category */}
                    <CategoryBadge category={log.category} />

                    {/* Source */}
                    {log.is_generated && (
                      <span className="text-xs text-slate-400 italic">auto</span>
                    )}

                    {/* Overlap badge */}
                    {isOverlap && (
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-600 shrink-0">
                        duplicate
                      </span>
                    )}

                    {/* Attachment toggle */}
                    <button
                      onClick={() => setExpandedLog(expandedLog === log.id ? null : log.id)}
                      title="Attachments"
                      className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0 w-7 h-7 flex items-center justify-center rounded-lg text-sm bg-slate-100 text-slate-400 hover:bg-indigo-100 hover:text-indigo-600"
                    >
                      📎
                    </button>

                    {/* Delete button */}
                    <button
                      onClick={() => handleDelete(log)}
                      disabled={deleting === log.id}
                      title="Delete this log"
                      className={`opacity-0 group-hover:opacity-100 transition-opacity shrink-0 w-7 h-7 flex items-center justify-center rounded-lg text-sm ${
                        isOverlap
                          ? 'opacity-100 bg-red-100 text-red-500 hover:bg-red-200'
                          : 'bg-slate-100 text-slate-400 hover:bg-red-100 hover:text-red-500'
                      }`}
                    >
                      {deleting === log.id
                        ? <span className="w-3 h-3 border border-red-400 border-t-transparent rounded-full animate-spin" />
                        : '✕'}
                    </button>
                  </div>
                  {/* Attachment panel */}
                  {expandedLog === log.id && (
                    <div className="px-5 pb-4 mt-1 border-t border-slate-100">
                      <AttachmentPanel
                        workLogId={log.id}
                        initialAttachments={log.attachments ?? []}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Missing hours */}
      {gaps.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-amber-100">
            <h2 className="font-semibold text-amber-800">Missing Hours</h2>
          </div>
          <div className="px-5 py-4 flex flex-wrap gap-2">
            {gaps.map((g) => (
              <Link
                key={g.hour}
                href={`/log/lagging?date=${selectedDate}&start=${String(g.hour).padStart(2,'0')}&end=${String(g.hour+1).padStart(2,'0')}`}
                className="px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-sm hover:bg-amber-100 transition"
              >
                {g.label}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, icon, color }: { label: string; value: string; icon: string; color: string }) {
  const colors: Record<string, string> = {
    indigo: 'from-indigo-500 to-indigo-600',
    amber:  'from-amber-400 to-amber-500',
    green:  'from-emerald-400 to-emerald-500',
    slate:  'from-slate-500 to-slate-600',
  };
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
      <div className={`inline-flex w-10 h-10 rounded-xl bg-gradient-to-br ${colors[color] ?? colors.slate} items-center justify-center text-white text-lg mb-3`}>
        {icon}
      </div>
      <p className="text-2xl font-bold text-slate-900">{value}</p>
      <p className="text-slate-500 text-sm">{label}</p>
    </div>
  );
}
