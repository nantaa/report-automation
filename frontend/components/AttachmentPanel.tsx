'use client';

import { useCallback, useRef, useState } from 'react';
import api from '@/lib/api';
import { Attachment } from '@/lib/types';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const FILE_ICONS: Record<string, string> = {
  'application/pdf':  '📄',
  'image/png':        '🖼',
  'image/jpeg':       '🖼',
  'image/gif':        '🖼',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': '📊',
  'application/vnd.ms-excel': '📊',
  'text/plain':       '📝',
};

interface Props {
  reportId?: number;
  workLogId?: number;
  initialAttachments?: Attachment[];
}

export default function AttachmentPanel({ reportId, workLogId, initialAttachments = [] }: Props) {
  const [attachments, setAttachments] = useState<Attachment[]>(initialAttachments);
  const [uploading, setUploading]     = useState(false);
  const [dragOver, setDragOver]       = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const parentParam = reportId   ? { report_id:   String(reportId) }
                    : workLogId  ? { work_log_id:  String(workLogId) }
                    : null;

  const uploadFiles = useCallback(async (files: FileList | File[]) => {
    if (!parentParam) return;
    setUploading(true);
    const arr = Array.from(files);

    for (const file of arr) {
      const fd = new FormData();
      fd.append('file', file);
      Object.entries(parentParam).forEach(([k, v]) => fd.append(k, v));

      try {
        const res = await api.post('/attachments', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        setAttachments((prev) => [res.data, ...prev]);
        toast.success(`${file.name} uploaded`);
      } catch {
        toast.error(`Failed to upload ${file.name}`);
      }
    }
    setUploading(false);
  }, [parentParam]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
  };

  const handleDelete = async (att: Attachment) => {
    if (!confirm(`Delete "${att.file_name}"?`)) return;
    try {
      await api.delete(`/attachments/${att.id}`);
      setAttachments((prev) => prev.filter((a) => a.id !== att.id));
      toast.success('Deleted');
    } catch {
      toast.error('Delete failed');
    }
  };

  const handleDownload = async (att: Attachment) => {
    try {
      const res = await api.get(`/attachments/${att.id}/download`, { responseType: 'blob' });
      const url  = URL.createObjectURL(new Blob([res.data], { type: att.file_type }));
      const link = document.createElement('a');
      link.href = url;
      link.download = att.file_name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Download failed');
    }
  };

  const icon = (type: string) => FILE_ICONS[type] ?? '📎';
  const fmt  = (bytes: string) => bytes; // file_name is used; size not stored

  return (
    <div className="space-y-3">
      {/* Drop zone */}
      <div
        onClick={() => inputRef.current?.click()}
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        className={`border-2 border-dashed rounded-xl px-6 py-5 text-center cursor-pointer transition-colors ${
          dragOver ? 'border-indigo-400 bg-indigo-50' : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => e.target.files && uploadFiles(e.target.files)}
        />
        {uploading ? (
          <div className="flex items-center justify-center gap-2 text-indigo-600">
            <div className="w-4 h-4 border-2 border-indigo-300 border-t-indigo-600 rounded-full animate-spin" />
            <span className="text-sm font-medium">Uploading…</span>
          </div>
        ) : (
          <>
            <p className="text-2xl mb-1">📎</p>
            <p className="text-sm font-medium text-slate-600">Click or drag files here</p>
            <p className="text-xs text-slate-400 mt-1">PDF, images, XLSX, TXT — up to 20 MB each</p>
          </>
        )}
      </div>

      {/* File list */}
      {attachments.length > 0 && (
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
          {attachments.map((att) => (
            <li key={att.id} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition group">
              <span className="text-xl shrink-0">{icon(att.file_type)}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-700 truncate">{att.file_name}</p>
                <p className="text-xs text-slate-400">
                  {att.created_at ? format(new Date(att.created_at), 'dd MMM yyyy HH:mm') : ''}
                </p>
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                <button
                  onClick={() => handleDownload(att)}
                  title="Download"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition text-sm"
                >
                  ↓
                </button>
                <button
                  onClick={() => handleDelete(att)}
                  title="Delete"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-500 hover:bg-red-50 transition text-sm"
                >
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {attachments.length === 0 && (
        <p className="text-xs text-slate-400 text-center">No attachments yet.</p>
      )}
    </div>
  );
}
