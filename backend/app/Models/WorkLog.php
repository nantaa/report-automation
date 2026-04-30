<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkLog extends Model
{
    protected $fillable = [
        'user_id',
        'start_time',
        'end_time',
        'description',
        'category',
        'is_generated',
        'source',
    ];

    protected $casts = [
        'user_id'      => 'integer',
        'start_time'   => 'datetime',
        'end_time'     => 'datetime',
        'is_generated' => 'boolean',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(Attachment::class);
    }
}
