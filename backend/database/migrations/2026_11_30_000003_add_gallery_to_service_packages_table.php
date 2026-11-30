<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Gallery images (list of URLs) shown as a slider at the top of the package "View details" modal.
     * Empty = the modal falls back to the package image.
     */
    public function up(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->json('gallery')->nullable()->after('banner_media');
        });
    }

    public function down(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->dropColumn('gallery');
        });
    }
};
