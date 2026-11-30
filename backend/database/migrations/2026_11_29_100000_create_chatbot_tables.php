<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('chatbot_sessions', function (Blueprint $table) {
            $table->id();
            $table->string('session_key', 64)->unique();
            $table->unsignedBigInteger('customer_profile_id')->nullable()->index();
            $table->string('customer_name')->nullable();
            $table->string('customer_phone', 50)->nullable()->index();
            // active = chatting, booked = a booking was placed, closed = closed by admin / customer.
            $table->string('status', 30)->default('active')->index();
            // Current step of the guided booking flow (idle when the visitor is just chatting).
            $table->string('state', 50)->default('idle');
            $table->json('context')->nullable();
            $table->unsignedBigInteger('booking_id')->nullable()->index();
            $table->string('booking_no', 100)->nullable();
            $table->unsignedInteger('bookings_count')->default(0);
            $table->unsignedInteger('messages_count')->default(0);
            $table->boolean('needs_attention')->default(false)->index();
            $table->string('ip_address', 64)->nullable();
            $table->text('user_agent')->nullable();
            $table->string('page_url', 500)->nullable();
            $table->timestamp('last_message_at')->nullable()->index();
            $table->json('metadata')->nullable();
            $table->timestamps();
        });

        Schema::create('chatbot_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('chatbot_session_id')->constrained('chatbot_sessions')->cascadeOnDelete();
            // user = visitor, bot = automated reply, admin = manual reply from the admin panel.
            $table->string('sender', 20);
            $table->text('message');
            $table->json('payload')->nullable();
            $table->unsignedBigInteger('admin_user_id')->nullable();
            $table->timestamps();

            $table->index(['chatbot_session_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('chatbot_messages');
        Schema::dropIfExists('chatbot_sessions');
    }
};
