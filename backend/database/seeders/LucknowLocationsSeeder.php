<?php

namespace Database\Seeders;

use App\Models\ServiceLocation;
use Illuminate\Database\Seeder;

class LucknowLocationsSeeder extends Seeder
{
    public function run(): void
    {
        $known = [
            '226002' => 'Cantonment',
            '226003' => 'Chowk',
            '226004' => 'Aishbagh',
            '226005' => 'Alambagh',
            '226006' => 'Mahanagar',
            '226009' => 'Amausi',
            '226012' => 'Ashiyana',
            '226016' => 'Indira Nagar',
            '226017' => 'Rajajipuram',
            '226018' => 'Aminabad',
            '226020' => 'Daliganj',
            '226021' => 'Jankipuram',
            '226022' => 'Vikas Nagar',
            '226023' => 'Krishna Nagar',
            '226028' => 'Chinhat',
        ];

        foreach (range(226001, 226031) as $pin) {
            $pin = (string) $pin;
            $area = match ($pin) {
                '226001' => 'Hazratganj',
                '226010' => 'Gomti Nagar',
                '226024' => 'Aliganj',
                default => $known[$pin] ?? "Lucknow {$pin}",
            };

            // Keep existing rows (and their professional counts) untouched.
            ServiceLocation::firstOrCreate(
                ['city' => 'Lucknow', 'area' => $area],
                ['pincode' => $pin, 'availability' => 'Available', 'professionals_count' => 0, 'status' => 'Active'],
            );
        }
    }
}
