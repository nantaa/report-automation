'use client';

import { useEffect, useRef, useState } from 'react';
import { format, startOfWeek, endOfWeek } from 'date-fns';
import api from '@/lib/api';
import { Report, PdfStatus, Attachment } from '@/lib/types';
import AttachmentPanel from '@/components/AttachmentPanel';
import toast from 'react-hot-toast';

const STATUS_COLORS: Record<PdfStatus, string> = {
  pending:    'bg-slate-100 text-slate-500',
  processing: 'bg-blue-100 text-blue-600',
  ready:      'bg-green-100 text-green-700',
  failed:     'bg-red-100 text-red-600',
  cancelled:  'bg-slate-100 text-slate-400 line-through',
};

const STATUS_LABELS: Record<PdfStatus, string> = {
  pending:    '⏳ Pending',
  processing: '⚙️ Processing…',
  ready:      '✅ Ready',
  failed:     '❌ Failed',
  cancelled:  '🚫 Cancelled',
};

export default function ReportsPage() {
  const [reports, setReports]     = useState<Report[]>([]);
  const [type, setType]           = useState<'daily' | 'weekly'>('daily');
  const [dateStart, setDateStart] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [dateEnd, setDateEnd]     = useState(format(new Date(), 'yyyy-MM-dd'));
  const [generating, setGenerating] = useState(false);
  const [expanded, setExpanded]   = useState<number | null>(null);
  const pollingRefs = useRef<Map<number, ReturnType<typeof setInterval>>>(new Map());

  const loadReports = () => {
    api.get('/reports').then((res) => setReports(res.data.data || [])).catch(() => {});
  };

  useEffect(() => {
    loadReports();
    return () => pollingRefs.current.forEach((t) => clearInterval(t));
  }, []);

  const handleTypeChange = (t: 'daily' | 'weekly') => {
    setType(t);
    if (t === 'weekly') {
      const now = new Date();
      setDateStart(format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'));
      setDateEnd(format(endOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd'));
    } else {
      const d = format(new Date(), 'yyyy-MM-dd');
      setDateStart(d);
      setDateEnd(d);
    }
  };

  const startPolling = (reportId: number) => {
    if (pollingRefs.current.has(reportId)) return;
    const timer = setInterval(async () => {
      try {
        const res = await api.get(`/reports/${reportId}/status`);
        const { pdf_status, xlsx_status, attachments } = res.data;
        setReports((prev) => prev.map((r) =>
          r.id === reportId ? { ...r, pdf_status, xlsx_status, attachments } : r
        ));
        if ((pdf_status === 'ready' || pdf_status === 'failed') &&
            (xlsx_status === 'ready' || xlsx_status === 'failed')) {
          clearInterval(timer);
          pollingRefs.current.delete(reportId);
          if (pdf_status === 'ready') toast.success('Report files ready for download!');
          else toast.error('Report generation failed.');
        }
      } catch { /* ignore */ }
    }, 2000);
    pollingRefs.current.set(reportId, timer);
  };

  const generate = async () => {
    setGenerating(true);
    try {
      const res = await api.post('/reports/generate', { type, date_start: dateStart, date_end: dateEnd });
      const newReport: Report = {
        ...res.data,
        type, date_start: dateStart, date_end: dateEnd,
        pdf_status: 'pending', xlsx_status: 'pending',
        summary: null, pdf_path: null, xlsx_path: null,
        attachments: [],
        created_at: new Date().toISOString(),
      };
      setReports((prev) => [newReport, ...prev]);
      toast.success('Report queued!');
      startPolling(res.data.id);
    } catch {
      toast.error('Failed to queue report.');
    } finally {
      setGenerating(false);
    }
  };

  const downloadFile = async (reportId: number, ext: 'pdf' | 'xlsx') => {
    try {
      const res = await api.get(`/reports/${reportId}/download/${ext}`, { responseType: 'blob' });
      const mime = ext === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const url  = URL.createObjectURL(new Blob([res.data], { type: mime }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `report-${reportId}.${ext}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(`Download failed.`);
    }
  };

  const cancelReport = async (r: Report) => {
    const wasProcessing = isProcessing(r);
    const label = wasProcessing ? 'Cancel this report generation?' : `Force-cancel this report (currently: ${r.pdf_status})?`;
    if (!confirm(label)) return;
    try {
      await api.post(`/reports/${r.id}/cancel`);
      // Stop polling
      const timer = pollingRefs.current.get(r.id);
      if (timer) { clearInterval(timer); pollingRefs.current.delete(r.id); }
      // Update local state
      setReports((prev) => prev.map((x) =>
        x.id === r.id ? { ...x, pdf_status: 'cancelled', xlsx_status: 'cancelled' } : x
      ));
      toast.success(wasProcessing ? 'Report cancelled.' : 'Report marked as cancelled.');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg || 'Could not cancel report.');
    }
  };

  const isProcessing = (r: Report) =>
    r.pdf_status === 'pending' || r.pdf_status === 'processing' ||
    r.xlsx_status === 'pending' || r.xlsx_status === 'processing';

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">📄 Reports</h1>
        <p className="text-slate-500 text-sm mt-1">Generate PDF &amp; XLSX work reports with optional attachments.</p>
      </div>

      {/* Generate card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-5">
        <h2 className="font-semibold text-slate-800">Generate New Report</h2>

        <div className="flex gap-3">
          {(['daily', 'weekly'] as const).map((t) => (
            <button key={t} onClick={() => handleTypeChange(t)}
              className={`flex-1 py-2.5 rounded-xl border text-sm font-semibold transition ${type === t ? 'bg-indigo-600 border-indigo-600 text-white' : 'border-slate-200 text-slate-600 hover:border-indigo-300'}`}>
              {t === 'daily' ? '📅 Daily' : '🗓 Weekly'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">Start Date</label>
            <input type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1.5">End Date</label>
            <input type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)}
              className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300" />
          </div>
        </div>

        <button onClick={generate} disabled={generating}
          className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition flex items-center justify-center gap-2">
          {generating ? (
            <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Queueing…</>
          ) : '⚡ Generate Report (PDF + XLSX)'}
        </button>
      </div>

      {/* Past reports */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-semibold text-slate-800">Past Reports</h2>
        </div>

        {reports.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-sm">No reports generated yet.</div>
        ) : (
          <ul className="divide-y divide-slate-50">
            {reports.map((r) => (
              <li key={r.id}>
                {/* Row */}
                <div className="px-5 py-4">
                  <div className="flex items-center gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800 capitalize">
                        {r.type} Report — {String(r.date_start).slice(0, 10)}
                        {String(r.date_start).slice(0, 10) !== String(r.date_end).slice(0, 10) && ` → ${String(r.date_end).slice(0, 10)}`}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {format(new Date(r.created_at), 'MMM d, yyyy HH:mm')}
                        {r.summary && <> · {r.summary}</>}
                      </p>
                    </div>

                    {/* Spinner + Cancel while processing */}
                    {isProcessing(r) && (
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="w-4 h-4 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin" />
                        <button
                          onClick={() => cancelReport(r)}
                          className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 hover:bg-red-100 hover:text-red-600 border border-slate-200 hover:border-red-200 transition"
                        >
                          Cancel
                        </button>
                      </div>
                    )}

                    {/* Force-cancel on failed/stuck reports (not shown if cancelled/ready) */}
                    {(r.pdf_status === 'failed') && (
                      <button
                        onClick={() => cancelReport(r)}
                        className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 hover:bg-red-100 hover:text-red-600 border border-slate-200 hover:border-red-200 transition shrink-0"
                        title="Mark as cancelled"
                      >
                        Dismiss
                      </button>
                    )}

                    {/* Download buttons */}
                    {r.pdf_status === 'ready' && (
                      <button onClick={() => downloadFile(r.id, 'pdf')}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 transition">
                        PDF ↓
                      </button>
                    )}
                    {r.xlsx_status === 'ready' && (
                      <button onClick={() => downloadFile(r.id, 'xlsx')}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 border border-green-200 transition">
                        XLSX ↓
                      </button>
                    )}

                    {/* Status badge */}
                    <span className={`text-xs px-2.5 py-1 rounded-full font-medium shrink-0 ${STATUS_COLORS[r.pdf_status]}`}>
                      {STATUS_LABELS[r.pdf_status]}
                    </span>

                    {/* Expand/collapse attachments */}
                    <button
                      onClick={() => {
                        setExpanded(expanded === r.id ? null : r.id);
                        if (expanded !== r.id) {
                          // Start polling if still processing
                          if (isProcessing(r)) startPolling(r.id);
                        }
                      }}
                      className="text-xs text-slate-400 hover:text-indigo-600 transition px-2 py-1 rounded-lg hover:bg-indigo-50"
                    >
                      📎 {r.attachments?.length ?? 0} {expanded === r.id ? '▲' : '▼'}
                    </button>
                  </div>
                </div>

                {/* Attachment panel — collapsible */}
                {expanded === r.id && (
                  <div className="px-5 pb-5 border-t border-slate-50 pt-4 bg-slate-50/50">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                      Attachments
                    </p>
                    <AttachmentPanel
                      reportId={r.id}
                      initialAttachments={r.attachments ?? []}
                    />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
