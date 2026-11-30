<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ChatbotSession;
use Illuminate\Http\Request;

/**
 * Admin panel: AI chatbot sessions, their transcripts and manual replies.
 */
class ChatbotSessionController extends Controller
{
    public function index(Request $request)
    {
        $query = ChatbotSession::query()
            ->with(['latestMessage', 'booking:id,booking_no,status,amount,service_name'])
            ->orderByDesc('last_message_at')
            ->orderByDesc('id');

        $status = (string) $request->query('status', '');
        if ($status === 'attention') {
            $query->where('needs_attention', true);
        } elseif (in_array($status, ['active', 'booked', 'closed'], true)) {
            $query->where('status', $status);
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->query('search'));
            $query->where(function ($builder) use ($search) {
                $builder->where('customer_name', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhere('booking_no', 'like', "%{$search}%")
                    ->orWhere('session_key', $search);
            });
        }

        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->query('from'));
        }
        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->query('to'));
        }

        $perPage = min(100, max(5, (int) $request->query('per_page', 25)));
        $page = $query->paginate($perPage);

        return response()->json([
            ...$page->toArray(),
            'stats' => [
                'total' => ChatbotSession::count(),
                'active' => ChatbotSession::where('status', 'active')->count(),
                'booked' => ChatbotSession::where('status', 'booked')->count(),
                'closed' => ChatbotSession::where('status', 'closed')->count(),
                'attention' => ChatbotSession::where('needs_attention', true)->count(),
                'today' => ChatbotSession::whereDate('created_at', today())->count(),
                'bookings' => (int) ChatbotSession::sum('bookings_count'),
            ],
        ]);
    }

    public function show(int $id)
    {
        $session = ChatbotSession::query()
            ->with(['messages', 'booking:id,booking_no,status,amount,service_name,scheduled_at,payment_status', 'customer:id,name,phone,email'])
            ->findOrFail($id);

        return response()->json($session);
    }

    public function reply(Request $request, int $id)
    {
        $data = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
            'takeover' => ['nullable', 'boolean'],
        ]);

        $session = ChatbotSession::findOrFail($id);
        $admin = $request->user('admin');

        $message = $session->messages()->create([
            'sender' => 'admin',
            'message' => trim($data['message']),
            'payload' => ['admin_name' => $admin?->name, 'input' => 'text'],
            'admin_user_id' => $admin?->id,
        ]);

        $metadata = $session->metadata ?? [];
        if (array_key_exists('takeover', $data) && $data['takeover'] !== null) {
            $metadata['admin_takeover'] = (bool) $data['takeover'];
        }

        $session->forceFill([
            'metadata' => $metadata,
            'needs_attention' => false,
            'status' => $session->status === 'closed' ? 'active' : $session->status,
            'messages_count' => (int) $session->messages_count + 1,
            'last_message_at' => now(),
        ])->save();

        return response()->json(['message' => $message, 'session' => $session->fresh()], 201);
    }

    public function update(Request $request, int $id)
    {
        $data = $request->validate([
            'status' => ['nullable', 'in:active,booked,closed'],
            'takeover' => ['nullable', 'boolean'],
            'needs_attention' => ['nullable', 'boolean'],
        ]);

        $session = ChatbotSession::findOrFail($id);
        $metadata = $session->metadata ?? [];
        if (array_key_exists('takeover', $data) && $data['takeover'] !== null) {
            $metadata['admin_takeover'] = (bool) $data['takeover'];
        }

        $session->forceFill(array_filter([
            'status' => $data['status'] ?? null,
            'needs_attention' => $data['needs_attention'] ?? null,
        ], fn ($value) => $value !== null) + ['metadata' => $metadata])->save();

        return response()->json($session->fresh());
    }

    public function destroy(int $id)
    {
        ChatbotSession::findOrFail($id)->delete();

        return response()->json(['deleted' => true]);
    }
}
