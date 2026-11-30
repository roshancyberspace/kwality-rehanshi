<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Packages flagged "option only" are hidden from the package listing / search and only appear
     * as a choice inside another package's details popup.
     */
    public function up(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->boolean('option_only')->default(false)->after('option_ids');
        });
    }

    public function down(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->dropColumn('option_only');
        });
    }
};
