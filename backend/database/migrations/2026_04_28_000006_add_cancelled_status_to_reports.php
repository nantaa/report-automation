<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // MySQL ENUM columns require ALTER TABLE to add new values.
        // We change both pdf_status and xlsx_status to include 'cancelled'.
        DB::statement("ALTER TABLE reports MODIFY COLUMN pdf_status ENUM('pending','processing','ready','failed','cancelled') NOT NULL DEFAULT 'pending'");
        DB::statement("ALTER TABLE reports MODIFY COLUMN xlsx_status ENUM('pending','processing','ready','failed','cancelled') NOT NULL DEFAULT 'pending'");
    }

    public function down(): void
    {
        // Revert any cancelled rows to failed before removing the value
        DB::statement("UPDATE reports SET pdf_status='failed'  WHERE pdf_status='cancelled'");
        DB::statement("UPDATE reports SET xlsx_status='failed' WHERE xlsx_status='cancelled'");
        DB::statement("ALTER TABLE reports MODIFY COLUMN pdf_status ENUM('pending','processing','ready','failed') NOT NULL DEFAULT 'pending'");
        DB::statement("ALTER TABLE reports MODIFY COLUMN xlsx_status ENUM('pending','processing','ready','failed') NOT NULL DEFAULT 'pending'");
    }
};
