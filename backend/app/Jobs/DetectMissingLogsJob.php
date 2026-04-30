<?php

namespace App\Jobs;

use App\Models\User;
use App\Models\WorkLog;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;

class DetectMissingLogsJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public function handle(): void
    {
        $yesterday  = Carbon::yesterday();
        $workStart  = 8;
        $workEnd    = 17;

        User::all()->each(function (User $user) use ($yesterday, $workStart, $workEnd) {
            $logs = WorkLog::where('user_id', $user->id)
                ->whereDate('start_time', $yesterday->toDateString())
                ->get();

            $loggedSlots = [];
            foreach ($logs as $log) {
                $startHour = Carbon::parse($log->start_time)->hour;
                $endHour   = Carbon::parse($log->end_time)->hour;
                for ($h = $startHour; $h < $endHour; $h++) {
                    $loggedSlots[$h] = true;
                }
            }

            $missingHours = [];
            for ($h = $workStart; $h < $workEnd; $h++) {
                if (!isset($loggedSlots[$h])) {
                    $missingHours[] = $h;
                }
            }

            Cache::put("missing_logs_{$user->id}_" . $yesterday->toDateString(), $missingHours, now()->addDays(7));
        });
    }
}
