<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Service fee ("Tax & Fees") now applies only to salon bookings below Rs. 1000.
     */
    public function up(): void
    {
        foreach ([['free_above', '1000', 'number'], ['applies_to', 'salon', 'text']] as [$key, $value, $type]) {
            $exists = DB::table('settings')->where('group', 'service_fee')->where('key', $key)->exists();

            if ($exists) {
                DB::table('settings')->where('group', 'service_fee')->where('key', $key)->update(['value' => $value, 'updated_at' => now()]);
            } else {
                DB::table('settings')->insert(['group' => 'service_fee', 'key' => $key, 'value' => $value, 'type' => $type, 'created_at' => now(), 'updated_at' => now()]);
            }
        }
    }

    public function down(): void
    {
        DB::table('settings')->where('group', 'service_fee')->where('key', 'applies_to')->delete();
        DB::table('settings')->where('group', 'service_fee')->where('key', 'free_above')->update(['value' => '0', 'updated_at' => now()]);
    }
};
