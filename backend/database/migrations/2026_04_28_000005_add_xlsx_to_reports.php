<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('reports', function (Blueprint $table) {
            $table->string('xlsx_path')->nullable()->after('pdf_path');
            $table->string('xlsx_status')->default('pending')->after('pdf_status');
        });
    }

    public function down(): void
    {
        Schema::table('reports', function (Blueprint $table) {
            $table->dropColumn(['xlsx_path', 'xlsx_status']);
        });
    }
};
