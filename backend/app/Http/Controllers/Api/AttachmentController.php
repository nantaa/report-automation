<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Attachment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class AttachmentController extends Controller
{
    /**
     * List attachments for a report or work log.
     */
    public function index(Request $request)
    {
        $query = Attachment::query();

        if ($request->has('report_id')) {
            $query->where('report_id', $request->report_id);
        } elseif ($request->has('work_log_id')) {
            $query->where('work_log_id', $request->work_log_id);
        } else {
            return response()->json(['message' => 'Provide report_id or work_log_id.'], 422);
        }

        return response()->json(['data' => $query->orderByDesc('created_at')->get()]);
    }

    /**
     * Upload a new attachment.
     */
    public function store(Request $request)
    {
        $request->validate([
            'file'        => 'required|file|max:20480', // 20 MB
            'work_log_id' => 'nullable|exists:work_logs,id',
            'report_id'   => 'nullable|exists:reports,id',
        ]);

        if (!$request->work_log_id && !$request->report_id) {
            return response()->json(['message' => 'Provide work_log_id or report_id.'], 422);
        }

        $file = $request->file('file');
        $path = $file->store('attachments', 'public');

        $attachment = Attachment::create([
            'work_log_id' => $request->work_log_id,
            'report_id'   => $request->report_id,
            'file_path'   => $path,
            'file_name'   => $file->getClientOriginalName(),
            'file_type'   => $file->getMimeType(),
        ]);

        return response()->json($attachment, 201);
    }

    /**
     * Download / stream a file.
     */
    public function download(Request $request, Attachment $attachment)
    {
        $absPath = Storage::disk('public')->path($attachment->file_path);

        if (!file_exists($absPath)) {
            return response()->json(['message' => 'File not found.'], 404);
        }

        return response()->download($absPath, $attachment->file_name, [
            'Content-Type' => $attachment->file_type,
        ]);
    }

    /**
     * Delete an attachment.
     */
    public function destroy(Request $request, Attachment $attachment)
    {
        Storage::disk('public')->delete($attachment->file_path);
        $attachment->delete();

        return response()->json(['message' => 'Deleted.']);
    }
}
