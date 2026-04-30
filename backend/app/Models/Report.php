<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Report extends Model
{
    protected $fillable = [
        'user_id',
        'type',
        'date_start',
        'date_end',
        'summary',
        'pdf_path',
        'pdf_status',
        'xlsx_path',
        'xlsx_status',
    ];

    protected $casts = [
        'user_id'    => 'integer',
        'date_start' => 'date',
        'date_end'   => 'date',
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
