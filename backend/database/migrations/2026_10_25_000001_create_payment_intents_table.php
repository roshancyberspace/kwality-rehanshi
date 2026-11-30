<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('payment_intents')) {
            return;
        }

        Schema::create('payment_intents', function (Blueprint $table) {
            $table->id();
            $table->string('gateway', 30)->default('razorpay');
            // Razorpay order id (order_xxx). Webhook + browser callback both resolve the intent by it.
            $table->string('gateway_order_id', 100)->unique();
            $table->string('gateway_payment_id', 100)->nullable()->index();
            $table->decimal('amount', 10, 2);
            // Created -> Processing -> Paid | Failed
            $table->string('status', 30)->default('Created');
            $table->foreignId('booking_id')->nullable()->constrained('bookings')->nullOnDelete();
            $table->unsignedBigInteger('customer_id')->nullable()->index();
            // Validated booking payload, used to create the booking once payment is captured.
            $table->json('payload');
            $table->json('metadata')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payment_intents');
    }
};
