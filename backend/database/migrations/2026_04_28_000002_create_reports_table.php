<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->enum('type', ['daily', 'weekly']);
            $table->date('date_start');
            $table->date('date_end');
            $table->text('summary')->nullable();
            $table->string('pdf_path')->nullable();
            $table->enum('pdf_status', ['pending', 'processing', 'ready', 'failed'])->default('pending');
            $table->timestamps();

            $table->index(['user_id', 'date_start']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('reports');
    }
};
