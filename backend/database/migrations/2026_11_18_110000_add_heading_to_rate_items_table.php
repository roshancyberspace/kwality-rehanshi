<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rate_items', function (Blueprint $table) {
            $table->string('heading')->nullable()->after('category_key');
        });
    }

    public function down(): void
    {
        Schema::table('rate_items', function (Blueprint $table) {
            $table->dropColumn('heading');
        });
    }
};
