<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Other packages (same sub-service) offered as "options" of a package. Shown as "N Options" on the listing card
     * and as a scrollable option list in the package details popup.
     */
    public function up(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->json('option_ids')->nullable()->after('option_count');
        });
    }

    public function down(): void
    {
        Schema::table('service_packages', function (Blueprint $table) {
            $table->dropColumn('option_ids');
        });
    }
};
