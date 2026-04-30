<?php

namespace App\Providers;

use App\Models\Report;
use App\Models\WorkLog;
use App\Policies\ReportPolicy;
use App\Policies\WorkLogPolicy;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
    }

    public function boot(): void
    {
        Schema::defaultStringLength(191);
        Gate::policy(WorkLog::class, WorkLogPolicy::class);
        Gate::policy(Report::class, ReportPolicy::class);
    }
}
