<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('brands', function (Blueprint $table) {
            $table->id();
            $table->string('name')->unique();
            $table->text('logo')->nullable();
            $table->integer('sort_order')->default(0);
            $table->string('status')->default('Active');
            $table->json('metadata')->nullable();
            $table->timestamps();
        });

        $now = now();
        $brandLogos = [
            'LG' => null,
            'VOLTAS' => null,
            'Haier' => null,
            'HITACHI' => null,
            'Panasonic' => null,
            'Mitsubishi Electric' => null,
            'Blue Star' => null,
            'Daikin' => null,
            'SAMSUNG' => null,
            'Godrej' => null,
            'TOSHIBA' => null,
            'Whirlpool' => null,
        ];

        foreach (array_keys($brandLogos) as $index => $brandName) {
            DB::table('brands')->insert([
                'name' => $brandName,
                'logo' => $brandLogos[$brandName],
                'sort_order' => $index + 1,
                'status' => 'Active',
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('brands');
    }
};
