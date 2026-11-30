<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rate_items', function (Blueprint $table) {
            $table->decimal('labour_charge', 10, 2)->nullable()->after('price');
        });

        if (Schema::hasColumn('rate_items', 'image')) {
            Schema::table('rate_items', function (Blueprint $table) {
                $table->dropColumn('image');
            });
        }
    }

    public function down(): void
    {
        Schema::table('rate_items', function (Blueprint $table) {
            $table->dropColumn('labour_charge');
            $table->string('image')->nullable();
        });
    }
};
