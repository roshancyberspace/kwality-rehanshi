<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sub_services', function (Blueprint $table) {
            $table->foreignId('parent_id')->nullable()->after('service_id')->constrained('sub_services')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('sub_services', function (Blueprint $table) {
            $table->dropConstrainedForeignId('parent_id');
        });
    }
};
