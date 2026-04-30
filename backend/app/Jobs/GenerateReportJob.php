<?php

namespace App\Jobs;

use App\Models\Report;
use App\Models\WorkLog;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Carbon;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;

class GenerateReportJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function __construct(protected Report $report) {}

    public function handle(): void
    {
        try {
            $report = $this->report->fresh(); // reload in case status changed while queued

            // ① Abort if cancelled before we even start
            if ($report->pdf_status === 'cancelled') return;

            $report->update(['pdf_status' => 'processing', 'xlsx_status' => 'processing']);

            $logs = WorkLog::with('attachments')
                ->where('user_id', $report->user_id)
                ->whereBetween('start_time', [
                    Carbon::parse($report->date_start)->startOfDay(),
                    Carbon::parse($report->date_end)->endOfDay(),
                ])
                ->orderBy('start_time')
                ->get();

            $summary = $this->buildSummary($logs);

            // ② Check after data load — before slow PDF render
            if ($report->fresh()->pdf_status === 'cancelled') return;

            $pdfPath = $this->generatePdf($report, $logs, $summary);

            // ③ Check after PDF — before slow XLSX generation
            if ($report->fresh()->pdf_status === 'cancelled') return;

            $xlsxPath = $this->generateXlsx($report, $logs, $summary);

            // ④ Final check before committing ready status
            if ($report->fresh()->pdf_status === 'cancelled') return;

            $report->update([
                'summary'     => $summary['text'],
                'pdf_path'    => $pdfPath,
                'pdf_status'  => 'ready',
                'xlsx_path'   => $xlsxPath,
                'xlsx_status' => 'ready',
            ]);
        } catch (\Throwable $e) {
            // Don't overwrite cancelled status if user cancelled during error
            $fresh = $this->report->fresh();
            if ($fresh && $fresh->pdf_status !== 'cancelled') {
                $fresh->update(['pdf_status' => 'failed', 'xlsx_status' => 'failed']);
            }
            throw $e;
        }
    }

    // ─── PDF ───────────────────────────────────────────────────────────────

    private function generatePdf(Report $report, $logs, array $summary): string
    {
        $report->loadMissing('user', 'attachments');

        // Build base64 image map from all log attachments
        $imageData = [];
        foreach ($logs as $log) {
            foreach ($log->attachments ?? [] as $att) {
                if (!str_starts_with($att->file_type, 'image/')) continue;
                $absPath = storage_path("app/{$att->file_path}");
                if (!file_exists($absPath)) continue;
                $imageData[$att->id] = base64_encode(file_get_contents($absPath));
            }
        }

        $pdf = Pdf::loadView('reports.pdf', [
            'report'    => $report,
            'logs'      => $logs,
            'summary'   => $summary,
            'imageData' => $imageData,   // keyed by attachment id
        ])->setPaper('a4', 'portrait');

        $dir = storage_path('app/reports/pdf');
        if (!is_dir($dir)) mkdir($dir, 0755, true);

        $filePath = "reports/pdf/report-{$report->id}.pdf";
        $absPath  = storage_path("app/{$filePath}");
        file_put_contents($absPath, $pdf->output());

        return $filePath;
    }


    // ─── XLSX ──────────────────────────────────────────────────────────────

    private function generateXlsx(Report $report, $logs, array $summary): string
    {
        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Work Log Report');

        // ── Header branding ──────────────────────────────
        $sheet->mergeCells('A1:G1');
        $sheet->setCellValue('A1', 'DELTA WORKLOG REPORT');
        $sheet->getStyle('A1')->applyFromArray([
            'font'      => ['bold' => true, 'size' => 16, 'color' => ['argb' => 'FFFFFFFF']],
            'fill'      => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FF4F46E5']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
        ]);
        $sheet->getRowDimension(1)->setRowHeight(36);

        // ── Meta info ────────────────────────────────────
        $meta = [
            ['Report Type', ucfirst($report->type)],
            ['Period',      $report->date_start->format('d M Y') . ' — ' . $report->date_end->format('d M Y')],
            ['Total Hours', $summary['total_hours'] . ' hours'],
            ['Generated',   now()->format('d M Y H:i')],
        ];
        $row = 2;
        foreach ($meta as [$label, $value]) {
            $sheet->setCellValue("A{$row}", $label);
            $sheet->setCellValue("B{$row}", $value);
            $sheet->getStyle("A{$row}")->getFont()->setBold(true);
            $sheet->getStyle("A{$row}")->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFF1F5F9');
            $row++;
        }
        $row++;

        // ── Category summary table ────────────────────────
        $sheet->mergeCells("A{$row}:G{$row}");
        $sheet->setCellValue("A{$row}", 'CATEGORY BREAKDOWN');
        $this->styleSubHeader($sheet, "A{$row}:G{$row}");
        $row++;

        $catHeaders = ['Category', 'Hours', '% of Total'];
        foreach ($catHeaders as $ci => $h) {
            $col = chr(65 + $ci);
            $sheet->setCellValue("{$col}{$row}", $h);
            $this->styleTableHeader($sheet, "{$col}{$row}");
        }
        $row++;

        foreach ($summary['by_category'] as $cat => $hours) {
            $pct = $summary['total_hours'] > 0 ? round(($hours / $summary['total_hours']) * 100, 1) : 0;
            $sheet->setCellValue("A{$row}", $cat);
            $sheet->setCellValue("B{$row}", $hours);
            $sheet->setCellValue("C{$row}", "{$pct}%");
            $row++;
        }
        $row++;

        // ── Work log table ───────────────────────────────
        $sheet->mergeCells("A{$row}:G{$row}");
        $sheet->setCellValue("A{$row}", 'DETAILED WORK LOG');
        $this->styleSubHeader($sheet, "A{$row}:G{$row}");
        $row++;

        $logHeaders = ['Date', 'Start', 'End', 'Hours', 'Category', 'Description', 'Source'];
        foreach ($logHeaders as $ci => $h) {
            $col = chr(65 + $ci);
            $sheet->setCellValue("{$col}{$row}", $h);
            $this->styleTableHeader($sheet, "{$col}{$row}");
        }
        $row++;

        $isOdd = true;
        foreach ($logs as $log) {
            $start    = Carbon::parse($log->start_time);
            $end      = Carbon::parse($log->end_time);
            $hours    = round($end->diffInMinutes($start) / 60, 2);
            $bgColor  = $isOdd ? 'FFFFFFFF' : 'FFF8FAFC';

            $sheet->setCellValue("A{$row}", $start->format('d M Y'));
            $sheet->setCellValue("B{$row}", $start->format('H:i'));
            $sheet->setCellValue("C{$row}", $end->format('H:i'));
            $sheet->setCellValue("D{$row}", $hours);
            $sheet->setCellValue("E{$row}", $log->category);
            $sheet->setCellValue("F{$row}", $log->description);
            $sheet->setCellValue("G{$row}", $log->source);

            foreach (range('A', 'G') as $col) {
                $sheet->getStyle("{$col}{$row}")->getFill()
                    ->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB($bgColor);
                $sheet->getStyle("{$col}{$row}")->getBorders()->getAllBorders()
                    ->setBorderStyle(Border::BORDER_THIN)->getColor()->setARGB('FFE2E8F0');
            }

            $isOdd = !$isOdd;
            $row++;
        }

        // ── Column widths ─────────────────────────────────
        $widths = ['A' => 14, 'B' => 8, 'C' => 8, 'D' => 7, 'E' => 12, 'F' => 50, 'G' => 10];
        foreach ($widths as $col => $width) {
            $sheet->getColumnDimension($col)->setWidth($width);
        }

        // ── Save ──────────────────────────────────────────
        $dir = storage_path('app/reports/xlsx');
        if (!is_dir($dir)) mkdir($dir, 0755, true);

        $filePath  = "reports/xlsx/report-{$report->id}.xlsx";
        $absPath   = storage_path("app/{$filePath}");

        $writer = new Xlsx($spreadsheet);
        $writer->save($absPath);

        return $filePath;
    }

    // ─── Summary helpers ───────────────────────────────────────────────────

    private function buildSummary($logs): array
    {
        $byCategory = [];
        $totalMins  = 0;

        foreach ($logs as $log) {
            $start   = Carbon::parse($log->start_time);
            $end     = Carbon::parse($log->end_time);
            $mins    = $end->diffInMinutes($start);
            $totalMins += $mins;
            $byCategory[$log->category] = ($byCategory[$log->category] ?? 0) + round($mins / 60, 2);
        }

        arsort($byCategory);

        return [
            'total_hours' => round($totalMins / 60, 2),
            'by_category' => $byCategory,
            'text'        => "Total: " . round($totalMins / 60, 2) . "h — " . count($logs) . " entries",
        ];
    }

    private function styleSubHeader($sheet, string $range): void
    {
        $sheet->getStyle($range)->applyFromArray([
            'font'      => ['bold' => true, 'color' => ['argb' => 'FF1E293B']],
            'fill'      => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FFE0E7FF']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_LEFT],
        ]);
    }

    private function styleTableHeader($sheet, string $cell): void
    {
        $sheet->getStyle($cell)->applyFromArray([
            'font'      => ['bold' => true, 'color' => ['argb' => 'FFFFFFFF']],
            'fill'      => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FF6366F1']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER],
            'borders'   => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['argb' => 'FF818CF8']]],
        ]);
    }
}
