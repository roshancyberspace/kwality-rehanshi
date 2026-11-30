<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChatbotMessage;
use App\Models\ChatbotSession;
use App\Models\CustomerProfile;
use App\Support\Chatbot\ChatbotEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Public endpoints used by the website chatbot widget. The random session_key is the visitor's handle on
 * their own chat; nothing here exposes another visitor's chat.
 */
class ChatbotController extends Controller
{
    public function start(Request $request, ChatbotEngine $engine)
    {
        $data = $request->validate([
            'session_key' => ['nullable', 'string', 'max:64'],
            'page_url' => ['nullable', 'string', 'max:500'],
        ]);

        $customer = $this->customer($request);
        $session = ! empty($data['session_key'])
            ? ChatbotSession::query()->where('session_key', $data['session_key'])->first()
            : null;

        if ($session) {
            if ($customer && ! $session->customer_profile_id) {
                $session->forceFill([
                    'customer_profile_id' => $customer->id,
                    'customer_name' => $session->customer_name ?: $customer->name,
                    'customer_phone' => $session->customer_phone ?: $customer->phone,
                ])->save();
            }

            return response()->json([
                'session' => $this->presentSession($session),
                'messages' => $session->messages()->reorder('id', 'desc')->limit(100)->get()->reverse()->values(),
            ]);
        }

        $session = ChatbotSession::create([
            'session_key' => (string) Str::uuid(),
            'customer_profile_id' => $customer?->id,
            'customer_name' => $customer?->name,
            'customer_phone' => $customer?->phone ? substr(preg_replace('/\D/', '', $customer->phone), -10) : null,
            'status' => 'active',
            'state' => 'idle',
            'context' => [],
            'ip_address' => $request->ip(),
            'user_agent' => Str::limit((string) $request->userAgent(), 1000, ''),
            'page_url' => $data['page_url'] ?? null,
            'last_message_at' => now(),
        ]);

        $messages = $engine->welcome($session);

        return response()->json([
            'session' => $this->presentSession($session->fresh()),
            'messages' => $messages,
        ], 201);
    }

    public function message(Request $request, ChatbotEngine $engine)
    {
        $data = $request->validate([
            'session_key' => ['required', 'string', 'max:64'],
            'text' => ['nullable', 'string', 'max:1000'],
            'value' => ['nullable', 'string', 'max:200'],
        ]);

        $text = trim((string) ($data['text'] ?? ''));
        $value = isset($data['value']) ? trim((string) $data['value']) : null;
        if ($text === '' && ($value === null || $value === '')) {
            return response()->json(['message' => 'Message is empty.'], 422);
        }

        $session = ChatbotSession::query()->where('session_key', $data['session_key'])->firstOrFail();

        if (! $session->customer_profile_id && ($customer = $this->customer($request))) {
            $session->customer_profile_id = $customer->id;
            $session->customer_name = $session->customer_name ?: $customer->name;
        }

        if ($session->status === 'closed') {
            $session->status = 'active';
        }

        $userMessage = $session->messages()->create([
            'sender' => 'user',
            'message' => $text !== '' ? $text : (string) $value,
            'payload' => $value !== null && $value !== '' ? ['value' => $value] : null,
        ]);
        $session->messages_count = (int) $session->messages_count + 1;
        $session->last_message_at = now();

        // An admin has taken over this chat: the bot stays quiet and the admin answers from the panel.
        if (data_get($session->metadata, 'admin_takeover')) {
            $session->needs_attention = true;
            $session->save();

            return response()->json([
                'session' => $this->presentSession($session),
                'messages' => [$userMessage],
            ]);
        }

        $botMessages = DB::transaction(fn () => $engine->handle($session, $text, $value));

        return response()->json([
            'session' => $this->presentSession($session->fresh()),
            'messages' => [$userMessage, ...$botMessages],
        ]);
    }

    /**
     * New messages since after_id (used by the widget to pick up admin replies).
     */
    public function messages(Request $request, string $sessionKey)
    {
        $session = ChatbotSession::query()->where('session_key', $sessionKey)->firstOrFail();
        $afterId = (int) $request->query('after_id', 0);

        return response()->json([
            'session' => $this->presentSession($session),
            'messages' => ChatbotMessage::query()
                ->where('chatbot_session_id', $session->id)
                ->where('id', '>', $afterId)
                ->orderBy('id')
                ->limit(100)
                ->get(),
        ]);
    }

    private function customer(Request $request): ?CustomerProfile
    {
        try {
            $user = $request->user('customer');
        } catch (\Throwable) {
            return null;
        }

        return $user instanceof CustomerProfile ? $user : null;
    }

    private function presentSession(ChatbotSession $session): array
    {
        return [
            'session_key' => $session->session_key,
            'status' => $session->status,
            'state' => $session->state,
            'admin_takeover' => (bool) data_get($session->metadata, 'admin_takeover', false),
        ];
    }
}
