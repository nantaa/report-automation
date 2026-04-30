<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Work Report — {{ $report->type === 'daily' ? 'Daily' : 'Weekly' }}</title>
    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: DejaVu Sans, sans-serif; font-size: 11px; color: #1e293b; line-height: 1.5; }

        .header { background: #1e40af; color: white; padding: 20px 24px; margin-bottom: 24px; }
        .header h1 { font-size: 20px; font-weight: bold; margin-bottom: 4px; }
        .header .meta { font-size: 10px; opacity: 0.85; }

        h2 { font-size: 13px; font-weight: bold; color: #1e40af; border-bottom: 2px solid #dbeafe; padding-bottom: 6px; margin: 20px 0 12px; }

        table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
        th { background: #1e40af; color: white; padding: 8px 10px; text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; }
        td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; }
        tr:nth-child(even) td { background: #f8fafc; }
        .generated td { font-style: italic; color: #64748b; }

        .badge { display: inline-block; padding: 2px 7px; border-radius: 10px; font-size: 9px; font-weight: bold; }
        .badge-Dev      { background: #dbeafe; color: #1d4ed8; }
        .badge-Meeting  { background: #fef9c3; color: #a16207; }
        .badge-Support  { background: #ffedd5; color: #c2410c; }
        .badge-Design   { background: #ede9fe; color: #7c3aed; }
        .badge-Research { background: #ccfbf1; color: #0f766e; }
        .badge-Admin    { background: #f1f5f9; color: #475569; }
        .badge-Other    { background: #f1f5f9; color: #475569; }
        .badge-manual   { background: #dcfce7; color: #15803d; }
        .badge-bulk     { background: #fae8ff; color: #9333ea; }
        .badge-auto     { background: #fff7ed; color: #c2410c; }

        .summary-box { background: #f0f9ff; border-left: 4px solid #1e40af; padding: 14px 16px; border-radius: 4px; margin-bottom: 16px; }
        .summary-box p { font-size: 11px; color: #334155; }

        /* Evidence appendix */
        .evidence-block { margin-bottom: 20px; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; page-break-inside: avoid; }
        .evidence-label { font-size: 10px; font-weight: bold; color: #475569; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
        .evidence-img { max-width: 100%; max-height: 300px; border: 1px solid #e2e8f0; border-radius: 4px; margin-top: 6px; }
        .evidence-file { font-size: 10px; color: #475569; padding: 4px 8px; background: #fff; border: 1px solid #e2e8f0; border-radius: 4px; display: inline-block; margin-top: 4px; }

        .footer { margin-top: 30px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 9px; color: #94a3b8; text-align: center; }
    </style>
</head>
<body>

<div class="header">
    <h1>{{ $report->type === 'daily' ? 'Daily' : 'Weekly' }} Work Report</h1>
    <div class="meta">
        <strong>{{ $report->user->name }}</strong> &nbsp;|&nbsp;
        {{ $report->date_start->format('D, M j, Y') }}
        @if($report->date_start->ne($report->date_end))
            &ndash; {{ $report->date_end->format('D, M j, Y') }}
        @endif
        &nbsp;|&nbsp; Generated: {{ now()->format('M j, Y H:i') }}
    </div>
</div>

<h2>Hourly Breakdown</h2>
<table>
    <thead>
        <tr>
            <th style="width:18%">Time</th>
            <th style="width:48%">Activity</th>
            <th style="width:18%">Category</th>
            <th style="width:16%">Source</th>
        </tr>
    </thead>
    <tbody>
        @forelse($logs as $log)
        <tr class="{{ $log->is_generated ? 'generated' : '' }}">
            <td>
                {{ \Carbon\Carbon::parse($log->start_time)->format('H:i') }}
                &ndash;
                {{ \Carbon\Carbon::parse($log->end_time)->format('H:i') }}
            </td>
            <td>{{ $log->description }}</td>
            <td><span class="badge badge-{{ $log->category }}">{{ $log->category }}</span></td>
            <td><span class="badge badge-{{ $log->source }}">{{ ucfirst($log->source) }}</span></td>
        </tr>
        @empty
        <tr><td colspan="4" style="text-align:center;color:#94a3b8;">No logs found for this period.</td></tr>
        @endforelse
    </tbody>
</table>

<h2>Summary</h2>
<div class="summary-box">
    <p><strong>Total Hours:</strong> {{ $summary['total_hours'] }}h &nbsp;|&nbsp; <strong>Entries:</strong> {{ $logs->count() }}</p>
</div>
<table style="width:50%">
    <thead><tr><th>Category</th><th>Hours</th><th>Share</th></tr></thead>
    <tbody>
        @foreach($summary['by_category'] as $cat => $hrs)
        <tr>
            <td><span class="badge badge-{{ $cat }}">{{ $cat }}</span></td>
            <td>{{ $hrs }}h</td>
            <td>{{ $summary['total_hours'] > 0 ? round(($hrs / $summary['total_hours']) * 100, 1) : 0 }}%</td>
        </tr>
        @endforeach
        <tr><td><strong>Total</strong></td><td><strong>{{ $summary['total_hours'] }}h</strong></td><td>100%</td></tr>
    </tbody>
</table>

{{-- Optional proof appendix — only rendered when attachments exist --}}
@php $logsWithAtt = $logs->filter(fn($l) => $l->attachments && $l->attachments->isNotEmpty()); @endphp

@if($logsWithAtt->isNotEmpty())
<h2>Evidence / Proof of Work</h2>
<p style="font-size:10px;color:#64748b;margin-bottom:12px;">
    Files attached as proof for the logged activities below.
</p>

@foreach($logsWithAtt as $log)
<div class="evidence-block">
    <div class="evidence-label">
        {{ \Carbon\Carbon::parse($log->start_time)->format('H:i') }}–{{ \Carbon\Carbon::parse($log->end_time)->format('H:i') }}
        &nbsp;&bull;&nbsp; {{ $log->description }}
        &nbsp;&bull;&nbsp; <span class="badge badge-{{ $log->category }}">{{ $log->category }}</span>
    </div>

    @foreach($log->attachments as $att)
        @if(str_starts_with($att->file_type, 'image/') && isset($imageData[$att->id]))
            <div style="margin-top:6px;">
                <img src="data:{{ $att->file_type }};base64,{{ $imageData[$att->id] }}"
                     class="evidence-img" alt="{{ $att->file_name }}" />
                <p style="font-size:9px;color:#94a3b8;margin-top:2px;">{{ $att->file_name }}</p>
            </div>
        @else
            <div class="evidence-file">📄 {{ $att->file_name }}</div>
        @endif
    @endforeach
</div>
@endforeach
@endif

<div class="footer">
    Delta Worklog System &bull; Confidential &bull; Generated {{ now()->format('Y-m-d H:i:s') }} UTC
</div>

</body>
</html>
