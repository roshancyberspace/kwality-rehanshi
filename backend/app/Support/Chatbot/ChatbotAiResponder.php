<?php

namespace App\Support\Chatbot;

use App\Models\ChatbotSession;
use App\Models\Service;
use App\Models\Setting;
use Illuminate\Support\Facades\Log;

/**
 * Answers free-text questions from the website chatbot with Claude.
 * Returns null whenever AI is unavailable (no key, SDK not installed, API error, refusal),
 * so the caller can fall back to its built-in replies.
 */
class ChatbotAiResponder
{
    public function available(): bool
    {
        return (bool) config('services.anthropic.chat_enabled', true)
            && filled(config('services.anthropic.key'))
            && class_exists(\Anthropic\Client::class);
    }

    public function reply(ChatbotSession $session, string $text): ?string
    {
        if (! $this->available()) {
            return null;
        }

        try {
            $client = new \Anthropic\Client(apiKey: (string) config('services.anthropic.key'));

            $message = $client->messages->create(
                model: (string) config('services.anthropic.chat_model', 'claude-opus-5-5'),
                maxTokens: 1024,
                outputConfig: ['effort' => 'low'],
                system: [
                    ['type' => 'text', 'text' => $this->systemPrompt(), 'cacheControl' => ['type' => 'ephemeral']],
                ],
                messages: $this->history($session, $text),
            );

            if ($message->stopReason === 'refusal') {
                return null;
            }

            $reply = '';
            foreach ($message->content as $block) {
                if ($block->type === 'text') {
                    $reply .= $block->text;
                }
            }

            $reply = trim($reply);

            return $reply !== '' ? $reply : null;
        } catch (\Throwable $exception) {
            Log::warning('Chatbot AI reply failed', ['error' => $exception->getMessage()]);

            return null;
        }
    }

    /**
     * Last few turns of this chat, as alternating user / assistant messages ending with the new question.
     */
    private function history(ChatbotSession $session, string $text): array
    {
        $recent = $session->messages()
            ->reorder('id', 'desc')
            ->limit(12)
            ->get()
            ->reverse()
            ->values();

        $messages = [];
        foreach ($recent as $item) {
            $role = $item->sender === 'user' ? 'user' : 'assistant';
            $content = trim((string) $item->message);
            if ($content === '') {
                continue;
            }
            if ($messages && end($messages)['role'] === $role) {
                $messages[count($messages) - 1]['content'] .= "\n".$content;
            } else {
                $messages[] = ['role' => $role, 'content' => $content];
            }
        }

        // The first message must come from the user.
        while ($messages && $messages[0]['role'] !== 'user') {
            array_shift($messages);
        }

        // The new question is already stored; make sure it is the last user turn.
        if (! $messages || end($messages)['role'] !== 'user') {
            $messages[] = ['role' => 'user', 'content' => $text];
        }

        return $messages;
    }

    private function systemPrompt(): string
    {
        $contact = Setting::query()
            ->where('group', 'contact')
            ->whereIn('key', ['phone', 'whatsapp', 'email', 'address'])
            ->pluck('value', 'key');

        $services = Service::query()
            ->where('status', 'Active')
            ->orderBy('sort_order')
            ->limit(60)
            ->pluck('name')
            ->implode(', ');

        $phone = $contact['phone'] ?? '';
        $whatsapp = $contact['whatsapp'] ?? $phone;
        $email = $contact['email'] ?? '';
        $address = $contact['address'] ?? '';

        return <<<PROMPT
You are the friendly website assistant of KwalityCare, a home-services company in India (repairs, cleaning, appliance service and similar at-home services).

Services we offer: {$services}.
Contact: phone {$phone}, WhatsApp {$whatsapp}, email {$email}, address {$address}.

How to reply:
- Always reply in English, even if the customer writes in Hindi or Hinglish. Keep answers short: 1-4 sentences, plain text, no markdown.
- To book a service, the customer can tap "Book a Service" in this chat or just type "book"; the chat will collect the service, name, mobile number, address, date and time step by step, then take them to checkout to verify their number with an OTP and pay. Never claim you have booked anything yourself.
- Do not quote exact prices; say prices are shown when they pick a service package in the booking flow.
- For booking status, the customer can type "status" in this chat.
- For complaints, refunds, cancellations or anything you cannot answer, give the phone / WhatsApp number above and say our team will help.
- Only talk about KwalityCare and its services. Politely decline unrelated requests.
PROMPT;
    }
}
