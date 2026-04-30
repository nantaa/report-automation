<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\WorkLogController;
use App\Http\Controllers\Api\SuggestionController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\AttachmentController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

// Public auth routes
Route::post('/auth/login', [AuthController::class, 'login']);

// Protected routes
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/auth/me',     [AuthController::class, 'me']);

    // Work Logs
    Route::post('/logs/check-slot',  [WorkLogController::class, 'checkSlot']);
    Route::get('/logs/missing', [WorkLogController::class, 'missing']);
    Route::post('/logs/bulk',   [WorkLogController::class, 'bulkStore']);
    Route::apiResource('logs',  WorkLogController::class)->parameters(['logs' => 'workLog']);

    // Users
    Route::apiResource('users', UserController::class);

    // Suggestions
    Route::get('/suggestions', [SuggestionController::class, 'index']);
    Route::get('/patterns',    [SuggestionController::class, 'patterns']);

    // Reports
    Route::get('/reports',                            [ReportController::class, 'index']);
    Route::post('/reports/generate',                  [ReportController::class, 'generate']);
    Route::get('/reports/{report}/status',            [ReportController::class, 'status']);
    Route::post('/reports/{report}/cancel',           [ReportController::class, 'cancel']);
    Route::get('/reports/{report}/download/pdf',      [ReportController::class, 'downloadPdf']);
    Route::get('/reports/{report}/download/xlsx',     [ReportController::class, 'downloadXlsx']);

    // Attachments — CRUD
    Route::get('/attachments',                        [AttachmentController::class, 'index']);
    Route::post('/attachments',                       [AttachmentController::class, 'store']);
    Route::get('/attachments/{attachment}/download',  [AttachmentController::class, 'download']);
    Route::delete('/attachments/{attachment}',        [AttachmentController::class, 'destroy']);
});
