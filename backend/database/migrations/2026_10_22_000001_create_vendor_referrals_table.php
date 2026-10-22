<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('partners', 'referral_code')) {
            Schema::table('partners', function (Blueprint $table) {
                $table->string('referral_code', 20)->nullable()->unique()->after('status');
                $table->foreignId('referred_by_partner_id')->nullable()->after('referral_code')->constrained('partners')->nullOnDelete();
            });
        }

        if (! Schema::hasTable('vendor_referrals')) {
            Schema::create('vendor_referrals', function (Blueprint $table) {
                $table->id();
                $table->foreignId('referrer_partner_id')->constrained('partners')->cascadeOnDelete();
                // A vendor can be referred only once.
                $table->foreignId('referred_partner_id')->unique()->constrained('partners')->cascadeOnDelete();
                $table->string('referral_code', 20);
                $table->string('referrer_name')->nullable();
                $table->string('referred_name')->nullable();
                $table->string('referred_phone')->nullable();
                // Registered -> Pending Approval -> Credited | Rejected (Flagged when fraud checks fail)
                $table->string('status', 30)->default('Registered');
                $table->decimal('bonus_amount', 10, 2)->default(0);
                $table->foreignId('first_booking_id')->nullable()->constrained('bookings')->nullOnDelete();
                $table->unsignedBigInteger('wallet_transaction_id')->nullable();
                $table->timestamp('qualified_at')->nullable();
                $table->timestamp('credited_at')->nullable();
                $table->json('metadata')->nullable();
                $table->timestamps();

                $table->index(['referrer_partner_id', 'status']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('vendor_referrals');

        if (Schema::hasColumn('partners', 'referral_code')) {
            Schema::table('partners', function (Blueprint $table) {
                $table->dropConstrainedForeignId('referred_by_partner_id');
                $table->dropUnique(['referral_code']);
                $table->dropColumn('referral_code');
            });
        }
    }
};
