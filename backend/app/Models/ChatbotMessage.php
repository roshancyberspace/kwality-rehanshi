<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ChatbotMessage extends Model
{
    protected $fillable = ['chatbot_session_id', 'sender', 'message', 'payload', 'admin_user_id'];

    protected $casts = ['payload' => 'array'];

    public function session()
    {
        return $this->belongsTo(ChatbotSession::class, 'chatbot_session_id');
    }
}
