<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkLog;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class WorkLogController extends Controller
{
    public function index(Request $request)
    {
        $user     = $request->user();
        $timezone = $user->timezone ?? 'UTC';

        $query = WorkLog::with('attachments')
            ->where('user_id', $user->id)
            ->orderBy('start_time');

        if ($request->has('date')) {
            // Parse the requested date in the user's timezone, then get the UTC window
            $localDate = Carbon::parse($request->date, $timezone);
            $query->whereBetween('start_time', [
                $localDate->copy()->startOfDay()->utc(),
                $localDate->copy()->endOfDay()->utc(),
            ]);
        } elseif ($request->has('start') && $request->has('end')) {
            $query->whereBetween('start_time', [
                Carbon::parse($request->start)->utc(),
                Carbon::parse($request->end)->utc(),
            ]);
        } else {
            // Default: today in user's timezone
            $localToday = Carbon::now($timezone)->startOfDay();
            $query->whereBetween('start_time', [
                $localToday->copy()->utc(),
                $localToday->copy()->endOfDay()->utc(),
            ]);
        }

        $logs = $query->get();
        $date = $request->has('date')
            ? Carbon::parse($request->date, $timezone)
            : Carbon::now($timezone);
        $gaps     = $this->calculateGaps($user->id, $date, $logs);
        $overlaps = $this->detectOverlaps($logs);

        return response()->json([
            'data'     => $logs,
            'gaps'     => $gaps,
            'overlaps' => $overlaps,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'start_time'   => 'required|date',
            'end_time'     => 'required|date|after:start_time',
            'description'  => 'required|string|max:1000',
            'category'     => 'required|in:Dev,Meeting,Support,Design,Research,Admin,Other',
            'is_generated' => 'boolean',
            'source'       => 'in:manual,auto,bulk',
        ]);

        $data['user_id'] = $request->user()->id;
        $data['source']  = $data['source'] ?? 'manual';
        $log = WorkLog::create($data);

        return response()->json($log->load('attachments'), 201);
    }

    public function update(Request $request, WorkLog $workLog)
    {
        if ((int)$workLog->user_id !== (int)$request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $data = $request->validate([
            'start_time'  => 'sometimes|date',
            'end_time'    => 'sometimes|date|after:start_time',
            'description' => 'sometimes|string|max:1000',
            'category'    => 'sometimes|in:Dev,Meeting,Support,Design,Research,Admin,Other',
            'source'      => 'sometimes|in:manual,auto,bulk',
        ]);

        $workLog->update($data);

        return response()->json($workLog->load('attachments'));
    }

    public function destroy(Request $request, WorkLog $workLog)
    {
        if ((int)$workLog->user_id !== (int)$request->user()->id) {
            return response()->json(['message' => 'Unauthorized.'], 403);
        }

        $workLog->delete();

        return response()->json(['message' => 'Deleted.']);
    }

    /**
     * Bulk store — automatically skip entries that conflict with existing logs.
     * Returns created entries + skipped entries with conflict info.
     */
    public function bulkStore(Request $request)
    {
        $request->validate([
            'entries'               => 'required|array|min:1',
            'entries.*.start_time'  => 'required|date',
            'entries.*.end_time'    => 'required|date',
            'entries.*.description' => 'required|string|max:1000',
            'entries.*.category'    => 'required|in:Dev,Meeting,Support,Design,Research,Admin,Other',
        ]);

        $userId  = $request->user()->id;
        $created = [];
        $skipped = [];

        DB::transaction(function () use ($request, $userId, &$created, &$skipped) {
            foreach ($request->entries as $entry) {
                $conflict = $this->findConflict($userId, $entry['start_time'], $entry['end_time']);
                if ($conflict) {
                    $skipped[] = [
                        'start_time'  => $entry['start_time'],
                        'end_time'    => $entry['end_time'],
                        'conflict_id' => $conflict->id,
                    ];
                    continue;
                }

                $created[] = WorkLog::create([
                    'user_id'      => $userId,
                    'start_time'   => $entry['start_time'],
                    'end_time'     => $entry['end_time'],
                    'description'  => $entry['description'],
                    'category'     => $entry['category'],
                    'is_generated' => $entry['is_generated'] ?? true,
                    'source'       => $entry['source'] ?? 'bulk',
                ]);
            }
        });

        return response()->json([
            'data'    => $created,
            'skipped' => $skipped,
        ], 201);
    }

    public function missing(Request $request)
    {
        $user     = $request->user();
        $timezone = $user->timezone ?? 'UTC';

        $localDate = $request->has('date')
            ? Carbon::parse($request->date, $timezone)
            : Carbon::now($timezone);

        $logs = WorkLog::where('user_id', $user->id)
            ->whereBetween('start_time', [
                $localDate->copy()->startOfDay()->utc(),
                $localDate->copy()->endOfDay()->utc(),
            ])
            ->get();

        $gaps = $this->calculateGaps($user->id, $localDate, $logs);

        return response()->json(['date' => $localDate->toDateString(), 'missing' => $gaps]);
    }

    /**
     * Check if a specific time window overlaps with an existing log.
     * Returns the conflicting WorkLog model or null.
     */
    public function checkSlot(Request $request)
    {
        $data = $request->validate([
            'start_time' => 'required|date',
            'end_time'   => 'required|date|after:start_time',
        ]);

        $conflict = $this->findConflict(
            $request->user()->id,
            $data['start_time'],
            $data['end_time']
        );

        return response()->json([
            'available' => $conflict === null,
            'conflict'  => $conflict ? [
                'id'          => $conflict->id,
                'start_time'  => $conflict->start_time,
                'end_time'    => $conflict->end_time,
                'description' => $conflict->description,
            ] : null,
        ]);
    }

    // ─── Private helpers ───────────────────────────────────────────────────

    private function findConflict(int $userId, string $start, string $end): ?WorkLog
    {
        $startDt = Carbon::parse($start);
        $endDt   = Carbon::parse($end);

        // Two ranges [A,B) and [C,D) overlap when A < D && B > C
        return WorkLog::where('user_id', $userId)
            ->where('start_time', '<', $endDt->toDateTimeString())
            ->where('end_time',   '>', $startDt->toDateTimeString())
            ->first();
    }

    private function detectOverlaps($logs): array
    {
        $ids  = [];
        $list = $logs->sortBy('start_time')->values()->all();
        $n    = count($list);

        for ($i = 0; $i < $n; $i++) {
            for ($j = $i + 1; $j < $n; $j++) {
                $a = $list[$i];
                $b = $list[$j];

                $aEnd   = Carbon::parse($a->end_time);
                $bStart = Carbon::parse($b->start_time);

                if ($aEnd->gt($bStart)) {
                    $ids[$a->id] = true;
                    $ids[$b->id] = true;
                }
            }
        }

        return array_keys($ids);
    }

    private function calculateGaps($userId, Carbon $date, $logs): array
    {
        $workStart = 8;
        $workEnd   = 17;
        $gaps      = [];

        // Resolve the user's timezone — fall back to UTC if not set
        $user     = \App\Models\User::find($userId);
        $timezone = $user?->timezone ?? 'UTC';

        $loggedSlots = [];
        foreach ($logs as $log) {
            // Convert stored UTC timestamps to the user's local timezone before extracting the hour
            $startHour = Carbon::parse($log->start_time)->timezone($timezone)->hour;
            $endHour   = Carbon::parse($log->end_time)->timezone($timezone)->hour;
            for ($h = $startHour; $h < $endHour; $h++) {
                $loggedSlots[$h] = true;
            }
        }

        for ($h = $workStart; $h < $workEnd; $h++) {
            if (!isset($loggedSlots[$h])) {
                $gaps[] = [
                    'hour'  => $h,
                    'label' => sprintf('%02d:00–%02d:00', $h, $h + 1),
                ];
            }
        }

        return $gaps;
    }
}
