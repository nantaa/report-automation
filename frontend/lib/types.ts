export type Category  = 'Dev' | 'Meeting' | 'Support' | 'Design' | 'Research' | 'Admin' | 'Other';
export type Source    = 'manual' | 'auto' | 'bulk';
export type PdfStatus  = 'pending' | 'processing' | 'ready' | 'failed' | 'cancelled';
export type ReportType = 'daily' | 'weekly';

export interface User {
  id: number;
  name: string;
  email: string;
  timezone: string;
}

export interface Attachment {
  id: number;
  work_log_id: number | null;
  report_id: number | null;
  file_path: string;
  file_name: string;
  file_type: string;
  created_at: string;
}

export interface WorkLog {
  id: number;
  user_id: number;
  start_time: string;
  end_time: string;
  description: string;
  category: Category;
  is_generated: boolean;
  source: Source;
  attachments?: Attachment[];
  created_at: string;
  updated_at: string;
}

export interface GapSlot {
  hour: number;
  label: string;
}

export interface WorkLogsResponse {
  data: WorkLog[];
  gaps: GapSlot[];
  overlaps: number[]; // IDs of logs that overlap with another
}

export interface Report {
  id: number;
  user_id: number;
  type: ReportType;
  date_start: string;
  date_end: string;
  summary: string | null;
  pdf_path: string | null;
  pdf_status: PdfStatus;
  xlsx_path: string | null;
  xlsx_status: PdfStatus;
  attachments?: Attachment[];
  created_at: string;
}

export interface Suggestion {
  description: string;
  category: Category;
  frequency: number;
}
