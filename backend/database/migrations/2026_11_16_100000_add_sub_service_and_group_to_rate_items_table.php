<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rate_items', function (Blueprint $table) {
            $table->foreignId('sub_service_id')->nullable()->after('service_id')->constrained('sub_services')->nullOnDelete();
            $table->string('category_key')->nullable()->after('sub_service_id');
        });
    }

    public function down(): void
    {
        Schema::table('rate_items', function (Blueprint $table) {
            $table->dropConstrainedForeignId('sub_service_id');
            $table->dropColumn('category_key');
        });
    }
};
