<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('brands')) {
            return;
        }

        // Clearbit logo API is shut down, so these URLs no longer resolve.
        DB::table('brands')
            ->where('logo', 'like', '%logo.clearbit.com%')
            ->update(['logo' => null, 'updated_at' => now()]);
    }

    public function down(): void
    {
        // Removed URLs are dead; nothing to restore.
    }
};
