<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->command->info('Seeding Demo User...');

        User::updateOrCreate(
            ['email' => 'demo@delta.com'],
            [
                'name' => 'Demo User',
                'password' => Hash::make('password'),
                'timezone' => 'Asia/Jakarta',
            ]
        );
    }
}
