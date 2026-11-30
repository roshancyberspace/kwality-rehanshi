<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * "Make your own package" setup: sections (Waxing, Facial...) with tickable items, each item optionally
     * offering types (RICA gold wax, Jasmine roll-on...) at their own price, plus a package discount.
     */
    public function up(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->json('builder')->nullable()->after('option_only');
        });
    }

    public function down(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->dropColumn('builder');
        });
    }
};
