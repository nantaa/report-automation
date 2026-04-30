<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->dateTime('start_time');
            $table->dateTime('end_time');
            $table->text('description');
            $table->enum('category', ['Dev', 'Meeting', 'Support', 'Design', 'Research', 'Admin', 'Other'])->default('Other');
            $table->boolean('is_generated')->default(false);
            $table->enum('source', ['manual', 'auto', 'bulk'])->default('manual');
            $table->timestamps();

            $table->index(['user_id', 'start_time']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_logs');
    }
};
