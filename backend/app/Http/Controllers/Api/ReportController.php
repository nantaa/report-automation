<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\GenerateReportJob;
use App\Models\Report;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function generate(Request $request)
    {
        $data = $request->validate([
            'type'       => 'required|in:daily,weekly',
            'date_start' => 'required|date',
            'date_end'   => 'required|date|after_or_equal:date_start',
        ]);

        $report = Report::create([
            'user_id'     => $request->user()->id,
            'type'        => $data['type'],
            'date_start'  => $data['date_start'],
            'date_end'    => $data['date_end'],
            'pdf_status'  => 'pending',
            'xlsx_status' => 'pending',
        ]);

        GenerateReportJob::dispatch($report);

        return response()->json([
            'id'          => $report->id,
            'pdf_status'  => $report->pdf_status,
            'xlsx_status' => $report->xlsx_status,
        ], 202);
    }

    public function status(Request $request, Report $report)
    {
        if ($report->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $report->load('attachments');

        return response()->json([
            'id'          => $report->id,
            'pdf_status'  => $report->pdf_status,
            'xlsx_status' => $report->xlsx_status,
            'pdf_path'    => $report->pdf_path  ? url("/api/reports/{$report->id}/download/pdf")  : null,
            'xlsx_path'   => $report->xlsx_path ? url("/api/reports/{$report->id}/download/xlsx") : null,
            'attachments' => $report->attachments,
        ]);
    }

    public function downloadPdf(Request $request, Report $report)
    {
        if ($report->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        if ($report->pdf_status !== 'ready' || !$report->pdf_path) {
            return response()->json(['message' => 'PDF not ready.'], 404);
        }

        $path = storage_path('app/' . $report->pdf_path);
        if (!file_exists($path)) {
            return response()->json(['message' => 'File not found.'], 404);
        }

        return response()->download($path, "report-{$report->id}.pdf", [
            'Content-Type' => 'application/pdf',
        ]);
    }

    public function downloadXlsx(Request $request, Report $report)
    {
        if ($report->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        if ($report->xlsx_status !== 'ready' || !$report->xlsx_path) {
            return response()->json(['message' => 'XLSX not ready.'], 404);
        }

        $path = storage_path('app/' . $report->xlsx_path);
        if (!file_exists($path)) {
            return response()->json(['message' => 'File not found.'], 404);
        }

        return response()->download($path, "report-{$report->id}.xlsx", [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    public function index(Request $request)
    {
        $reports = Report::with('attachments')
            ->where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->get();

        return response()->json(['data' => $reports]);
    }

    public function cancel(Request $request, Report $report)
    {
        if ($report->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        if ($report->pdf_status === 'cancelled') {
            return response()->json(['message' => 'Already cancelled.'], 422);
        }

        $wasPdfStatus = $report->pdf_status;

        $report->update([
            'pdf_status'  => 'cancelled',
            'xlsx_status' => 'cancelled',
        ]);

        return response()->json([
            'message'    => 'Report cancelled.',
            'was_status' => $wasPdfStatus,
        ]);
    }
}
