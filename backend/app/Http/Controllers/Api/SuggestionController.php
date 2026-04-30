<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkLog;
use Illuminate\Http\Request;

class SuggestionController extends Controller
{
    public function index(Request $request)
    {
        $q      = $request->query('q', '');
        $userId = $request->user()->id;

        $results = WorkLog::select('description', 'category')
            ->selectRaw('COUNT(*) as frequency')
            ->where('user_id', $userId)
            ->where('description', 'LIKE', "%{$q}%")
            ->groupBy('description', 'category')
            ->orderByDesc('frequency')
            ->limit(5)
            ->get();

        return response()->json(['data' => $results]);
    }

    public function patterns(Request $request)
    {
        $userId = $request->user()->id;

        $results = WorkLog::select('description', 'category')
            ->selectRaw('COUNT(*) as frequency')
            ->where('user_id', $userId)
            ->groupBy('description', 'category')
            ->orderByDesc('frequency')
            ->limit(10)
            ->get();

        return response()->json(['data' => $results]);
    }
}
