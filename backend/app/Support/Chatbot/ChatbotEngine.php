<?php

namespace App\Support\Chatbot;

use App\Models\Booking;
use App\Models\Category;
use App\Models\ChatbotMessage;
use App\Models\ChatbotSession;
use App\Models\CustomerProfile;
use App\Models\SavedAddress;
use App\Models\Service;
use App\Models\ServicePackage;
use App\Models\Setting;
use App\Support\ServiceFeeCalculator;
use Carbon\Carbon;
use Illuminate\Support\Str;

/**
 * Website chatbot: a guided booking flow (same booking pipeline and rules as the website checkout)
 * plus free-text chat (Claude when configured, built-in replies otherwise).
 *
 * Every bot message stores its quick-reply buttons in payload.options ([{label, value}]) and the kind
 * of input it expects in payload.input, so the widget can render them.
 */
class ChatbotEngine
{
    // Same rule as the website checkout: Lucknow pincodes 226xxx / 227xxx, or "Lucknow" in any common spelling / Hindi.
    private const LUCKNOW_NAME_PATTERN = '/lu[ck]*n[ao][uw]|la[ck]*h?n[ao][uw]|लखन/u';

    private const PINCODE_PATTERN = '/^22[67]\d{3}$/';

    // Same slots as the website slot picker (hourly here to keep the button list short).
    private const TIME_SLOTS = ['08:00 AM', '09:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '01:00 PM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM', '06:00 PM', '07:00 PM', '08:00 PM', '09:00 PM'];

    private const TODAY_LAST_SLOT_HOUR = 21;

    private const BOOKING_DAYS = 5;

    private const MAX_OPTIONS = 12;

    /** @var array<int, ChatbotMessage> */
    private array $outgoing = [];

    public function __construct(private ChatbotAiResponder $ai)
    {
    }

    /**
     * Greets a brand-new session.
     *
     * @return array<int, ChatbotMessage>
     */
    public function welcome(ChatbotSession $session): array
    {
        $this->outgoing = [];
        $name = $session->customer_name ? ' '.Str::before($session->customer_name, ' ') : '';
        $this->say("Hello{$name}! 👋 I'm the KwalityCare AI assistant.\nI can book a service for you or answer your questions.");
        $this->sayMenu('What would you like to do?');

        return $this->finish($session);
    }

    /**
     * Handles one visitor message. $value is the value of a tapped quick-reply button, if any.
     *
     * @return array<int, ChatbotMessage>
     */
    public function handle(ChatbotSession $session, string $text, ?string $value = null): array
    {
        $this->outgoing = [];
        $text = trim($text);
        $value = $value !== null ? trim($value) : null;
        $input = $value !== null && $value !== '' ? $value : $text;
        $lower = Str::lower($input);

        $session->forceFill(['needs_attention' => false]);

        // Commands that work at any step.
        if (in_array($lower, ['menu', 'main menu', 'restart', 'start over', 'home', '__menu'], true)) {
            $this->reset($session);
            $this->sayMenu('Sure, here is the main menu:');

            return $this->finish($session);
        }

        if (in_array($lower, ['cancel', 'stop', '__cancel'], true) && $session->state !== 'idle') {
            $this->reset($session);
            $this->sayMenu('Booking cancelled. Is there anything else I can help you with?');

            return $this->finish($session);
        }

        $state = $session->state ?: 'idle';
        $method = 'step'.Str::studly($state);

        if ($state !== 'idle' && method_exists($this, $method)) {
            $this->{$method}($session, $input, $value !== null && $value !== '');
        } else {
            $this->stepIdle($session, $input, $value !== null && $value !== '');
        }

        return $this->finish($session);
    }

    // ------------------------------------------------------------------
    // Idle: free chat + intents
    // ------------------------------------------------------------------

    private function stepIdle(ChatbotSession $session, string $input, bool $fromButton): void
    {
        $lower = Str::lower($input);

        if ($lower === '__book' || (! $fromButton && $this->looksLikeBookingIntent($lower))) {
            $this->startBooking($session, $fromButton ? null : $input);

            return;
        }

        if ($lower === '__status' || (! $fromButton && preg_match('/\b(status|track|kaha(n)? (hai|tak)|meri booking)\b/u', $lower))) {
            $this->setState($session, 'status_booking_no');
            $this->say('Please send your booking number (for example HC-261129-0042). You can find it in your booking confirmation SMS or email.', [$this->option('Main menu', '__menu')]);

            return;
        }

        if ($lower === '__support') {
            $session->needs_attention = true;
            $this->say($this->supportText()."\nYou can also type your question here and our team will reply in this chat.", $this->menuOptions());

            return;
        }

        if ($lower === '__ask') {
            $this->say('Sure! Please type your question. 🙂');

            return;
        }

        if ($lower === '__checkout' && $fromButton) {
            $this->say('This option has expired. Please start the booking again.', $this->menuOptions());

            return;
        }

        // A button from an older step (e.g. tapped after the flow was reset).
        if (str_starts_with($lower, '__') || preg_match('/^(cat|svc|pkg|qty|date|time|addr|name|phone):/', $lower)) {
            $this->sayMenu('How can I help you?');

            return;
        }

        if (preg_match('/^(hi+|hello+|hey+|hii+|namaste|namaskar|helo|hy|good (morning|evening|afternoon))[\s!.]*$/u', $lower)) {
            $this->sayMenu('Hello! 👋 How can I help you?');

            return;
        }

        if (preg_match('/^(thanks|thank you|thanku|ty|dhanyavad|dhanyawad|shukriya|ok|okay|theek hai|thik hai)[\s!.]*$/u', $lower)) {
            $this->say('You\'re welcome! 🙏 Let me know if you need anything else.', $this->menuOptions());

            return;
        }

        $reply = $this->ai->reply($session, $input) ?? $this->fallbackReply($session, $lower);
        $this->say($reply, $this->menuOptions());
    }

    private function looksLikeBookingIntent(string $lower): bool
    {
        if (preg_match('/\b(status|track)\b/u', $lower)) {
            return false;
        }

        return (bool) preg_match('/\b(book|booking|appointment|schedule|karwana|karwani|karana|chahiye|chaiye|repair|service|technician|mechanic|bulana)\b/u', $lower);
    }

    private function fallbackReply(ChatbotSession $session, string $lower): string
    {
        if (preg_match('/\b(price|rate|cost|charge|kitna|kitne|paisa|fees?)\b/u', $lower)) {
            return 'Prices depend on the package. Tap "Book a Service", choose a service and you will see all its packages with prices.';
        }

        if (preg_match('/\b(cancel|refund|complaint|shikayat|problem|issue)\b/u', $lower)) {
            $session->needs_attention = true;

            return 'Our support team will help you with this. '.$this->supportText();
        }

        if (preg_match('/\b(time|timing|kab|open|hours|samay)\b/u', $lower)) {
            return 'Our services are available every day from 8 AM to 9 PM. You can book a slot for today or the next few days.';
        }

        if (preg_match('/\b(where|area|city|location|kahan|lucknow)\b/u', $lower)) {
            return 'We currently serve Lucknow. Your address and pincode are checked during booking.';
        }

        if (preg_match('/\b(contact|number|phone|call|whatsapp|email)\b/u', $lower)) {
            return $this->supportText();
        }

        if (preg_match('/\b(services?|kya kya|offer)\b/u', $lower)) {
            $names = Service::query()->where('status', 'Active')->orderBy('sort_order')->limit(10)->pluck('name')->implode(', ');

            return $names ? "We offer: {$names} and much more. Tap \"Book a Service\" to book." : 'Tap "Book a Service" to book.';
        }

        $session->needs_attention = true;

        return 'Sorry, I didn\'t quite understand that. Our team will see your message and reply here. You can also use the options below.';
    }

    // ------------------------------------------------------------------
    // Booking flow
    // ------------------------------------------------------------------

    private function startBooking(ChatbotSession $session, ?string $query): void
    {
        $session->context = [
            ...$this->contextWithoutBooking($session),
            'items' => [],
        ];

        // "AC repair karwana hai" -> jump straight to the matching services.
        if ($query) {
            $services = $this->searchServices($query);
            if ($services->isNotEmpty()) {
                $this->showServices($session, $services, 'Here are the matching services. Please choose one:');

                return;
            }
        }

        $this->showCategories($session);
    }

    private function showCategories(ChatbotSession $session): void
    {
        $serviceIds = ServicePackage::query()->where('status', 'Active')->distinct()->pluck('service_id');
        $categoryIds = Service::query()->where('status', 'Active')->whereIn('id', $serviceIds)->distinct()->pluck('category_id');
        $categories = Category::query()
            ->where('status', 'Active')
            ->whereIn('id', $categoryIds)
            ->orderBy('sort_order')
            ->orderBy('name')
            ->limit(self::MAX_OPTIONS)
            ->get(['id', 'name']);

        if ($categories->isEmpty()) {
            $this->reset($session);
            $this->say('Sorry, no services are available for booking right now. '.$this->supportText(), $this->menuOptions());

            return;
        }

        $this->setState($session, 'choose_category');
        $this->say(
            'Which category do you need? Choose below or type a service name (for example "AC repair").',
            [...$categories->map(fn ($category) => $this->option($category->name, 'cat:'.$category->id))->all(), $this->option('Cancel', '__cancel')],
        );
    }

    private function stepChooseCategory(ChatbotSession $session, string $input): void
    {
        $categoryId = $this->idFromValue($input, 'cat');
        if (! $categoryId) {
            $category = Category::query()->where('status', 'Active')->where('name', 'like', '%'.$input.'%')->first();
            $categoryId = $category?->id;
        }

        if ($categoryId) {
            $services = $this->bookableServices()->where('category_id', $categoryId)->get(['id', 'name']);
            if ($services->isNotEmpty()) {
                $this->showServices($session, $services, 'Which service do you need?');

                return;
            }
        }

        $services = $this->searchServices($input);
        if ($services->isNotEmpty()) {
            $this->showServices($session, $services, 'I found these services. Please choose one:');

            return;
        }

        $this->say('I couldn\'t find that service. Please choose from the list below or try another name.');
        $this->showCategories($session);
    }

    private function showServices(ChatbotSession $session, $services, string $prompt): void
    {
        $this->setState($session, 'choose_service');
        $this->say($prompt, [
            ...$services->take(self::MAX_OPTIONS)->map(fn ($service) => $this->option($service->name, 'svc:'.$service->id))->all(),
            $this->option('⬅ Categories', '__categories'),
            $this->option('Cancel', '__cancel'),
        ]);
    }

    private function stepChooseService(ChatbotSession $session, string $input): void
    {
        if ($input === '__categories') {
            $this->showCategories($session);

            return;
        }

        $serviceId = $this->idFromValue($input, 'svc');
        $service = $serviceId
            ? $this->bookableServices()->whereKey($serviceId)->first()
            : $this->searchServices($input)->first();

        if (! $service) {
            $this->say('Service not found. Please choose from the list.');
            $this->showCategories($session);

            return;
        }

        $this->showPackages($session, $service);
    }

    private function showPackages(ChatbotSession $session, Service $service): void
    {
        $packages = ServicePackage::query()
            ->where('service_id', $service->id)
            ->where('status', 'Active')
            ->orderBy('sort_order')
            ->orderBy('price')
            ->limit(self::MAX_OPTIONS)
            ->get(['id', 'name', 'price', 'duration']);

        if ($packages->isEmpty()) {
            $this->say("No packages are available for {$service->name} right now.");
            $this->showCategories($session);

            return;
        }

        $session->context = [...($session->context ?? []), 'service_id' => $service->id];
        $this->setState($session, 'choose_package');
        $this->say("Packages for {$service->name} (price per unit):", [
            ...$packages->map(fn ($package) => $this->option(
                $package->name.' — ₹'.$this->money($package->price),
                'pkg:'.$package->id,
            ))->all(),
            $this->option('⬅ Categories', '__categories'),
            $this->option('Cancel', '__cancel'),
        ]);
    }

    private function stepChoosePackage(ChatbotSession $session, string $input): void
    {
        if ($input === '__categories') {
            $this->showCategories($session);

            return;
        }

        $packageId = $this->idFromValue($input, 'pkg');
        $query = ServicePackage::query()->where('status', 'Active');
        $package = $packageId
            ? $query->whereKey($packageId)->first()
            : $query->where('service_id', data_get($session->context, 'service_id'))->where('name', 'like', '%'.$input.'%')->first();

        if (! $package) {
            $this->say('Please choose a package from the list.');
            $service = Service::find(data_get($session->context, 'service_id'));
            $service ? $this->showPackages($session, $service) : $this->showCategories($session);

            return;
        }

        $session->context = [...($session->context ?? []), 'pending_package_id' => $package->id];
        $this->setState($session, 'choose_quantity');
        $this->say("How many of \"{$package->name}\" do you need?", [
            ...collect([1, 2, 3, 4, 5])->map(fn ($qty) => $this->option((string) $qty, 'qty:'.$qty))->all(),
            $this->option('Cancel', '__cancel'),
        ], 'number');
    }

    private function stepChooseQuantity(ChatbotSession $session, string $input): void
    {
        $quantity = (int) ($this->idFromValue($input, 'qty') ?? preg_replace('/\D/', '', $input));
        if ($quantity < 1 || $quantity > 20) {
            $this->say('Please enter a quantity between 1 and 20.', [
                ...collect([1, 2, 3, 4, 5])->map(fn ($qty) => $this->option((string) $qty, 'qty:'.$qty))->all(),
            ], 'number');

            return;
        }

        $package = ServicePackage::query()->where('status', 'Active')->find(data_get($session->context, 'pending_package_id'));
        if (! $package) {
            $this->say('This package is no longer available.');
            $this->showCategories($session);

            return;
        }

        $context = $session->context ?? [];
        $items = collect($context['items'] ?? [])->keyBy('id');
        $existing = $items->get($package->id);
        $items->put($package->id, [
            'id' => $package->id,
            'name' => $package->name,
            'price' => round((float) $package->price, 2),
            'quantity' => min(20, ($existing['quantity'] ?? 0) + $quantity),
            'service_id' => $package->service_id,
        ]);
        unset($context['pending_package_id']);
        $context['items'] = $items->values()->all();
        $session->context = $context;

        $this->setState($session, 'more_items');
        $this->say("✅ Added: {$package->name} × {$quantity}\n\n".$this->cartSummary($context['items']), [
            $this->option('Continue booking ➡', '__continue'),
            $this->option('➕ Add another service', '__add_more'),
            $this->option('Cancel', '__cancel'),
        ]);
    }

    private function stepMoreItems(ChatbotSession $session, string $input): void
    {
        if ($input === '__add_more' || Str::contains(Str::lower($input), ['add', 'aur', 'another'])) {
            $this->showCategories($session);

            return;
        }

        if ($input === '__continue' || Str::contains(Str::lower($input), ['continue', 'aage', 'next', 'haan', 'yes'])) {
            $this->askName($session);

            return;
        }

        $this->say('Would you like to continue or add another service?', [
            $this->option('Continue booking ➡', '__continue'),
            $this->option('➕ Add another service', '__add_more'),
        ]);
    }

    private function askName(ChatbotSession $session): void
    {
        $this->setState($session, 'ask_name');
        $options = $session->customer_name ? [$this->option('Use "'.$session->customer_name.'"', 'name:'.$session->customer_name)] : [];
        $this->say('What name should the booking be under? Please enter your full name.', $options);
    }

    private function stepAskName(ChatbotSession $session, string $input): void
    {
        $name = Str::startsWith($input, 'name:') ? Str::after($input, 'name:') : $input;
        $name = trim(preg_replace('/\s+/', ' ', $name));

        if (mb_strlen($name) < 2 || mb_strlen($name) > 80 || preg_match('/\d{3,}/', $name)) {
            $this->say('Please enter a valid name (at least 2 letters).');

            return;
        }

        $session->customer_name = $name;
        $session->context = [...($session->context ?? []), 'name' => $name];

        $this->setState($session, 'ask_phone');
        $options = $session->customer_phone ? [$this->option('Use '.$session->customer_phone, 'phone:'.$session->customer_phone)] : [];
        $this->say('Please enter your 10-digit mobile number. We will send an OTP to it, and the technician will call you on it.', $options, 'tel');
    }

    private function stepAskPhone(ChatbotSession $session, string $input): void
    {
        $raw = Str::startsWith($input, 'phone:') ? Str::after($input, 'phone:') : $input;
        $digits = preg_replace('/\D/', '', $raw);
        if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
            $digits = substr($digits, 2);
        } elseif (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            $digits = substr($digits, 1);
        }

        if (! preg_match('/^[6-9]\d{9}$/', $digits)) {
            $this->say('That mobile number doesn\'t look right. Please enter a 10-digit number.', [], 'tel');

            return;
        }

        $session->customer_phone = $digits;
        if (! $session->customer_profile_id) {
            $customer = CustomerProfile::query()->where('phone', $digits)->orWhere('phone', '+91'.$digits)->first();
            if ($customer) {
                $session->customer_profile_id = $customer->id;
            }
        }
        $session->context = [...($session->context ?? []), 'phone' => $digits];

        $this->askAddress($session);
    }

    private function askAddress(ChatbotSession $session): void
    {
        $saved = $session->customer_profile_id
            ? SavedAddress::query()->where('customer_profile_id', $session->customer_profile_id)->latest('id')->limit(4)->get()
            : collect();

        $this->setState($session, 'ask_flat');
        $options = $saved->map(fn ($address) => $this->option(
            Str::limit(($address->label ? $address->label.': ' : '').collect([$address->flat, $address->street, $address->city])->filter()->implode(', '), 60),
            'addr:'.$address->id,
        ))->all();

        $this->say(
            $options
                ? 'Where do you need the service? Choose a saved address or type a new one, starting with the house / flat no. and building:'
                : 'Please share the service address. First, enter the house / flat no. and building / society name:',
            $options,
        );
    }

    private function stepAskFlat(ChatbotSession $session, string $input): void
    {
        $addressId = $this->idFromValue($input, 'addr');
        if ($addressId && $session->customer_profile_id) {
            $address = SavedAddress::query()->where('customer_profile_id', $session->customer_profile_id)->find($addressId);
            if ($address) {
                $address = [
                    'flat' => (string) $address->flat,
                    'street' => (string) $address->street,
                    'city' => (string) ($address->city ?: 'Lucknow'),
                    'pincode' => (string) $address->pincode,
                    'state' => (string) ($address->state ?: ''),
                    'label' => (string) ($address->label ?: ''),
                    'saved_address_id' => $address->id,
                    'location' => data_get($address->metadata, 'location'),
                ];
                $session->context = [...($session->context ?? []), 'address' => $address];
                if (! $this->isServiceable($address)) {
                    $this->notServiceable($session);

                    return;
                }
                $this->askDate($session);

                return;
            }
        }

        if (mb_strlen($input) < 2) {
            $this->say('Please enter the house / flat no.');

            return;
        }

        $session->context = [...($session->context ?? []), 'address' => ['flat' => Str::limit($input, 190, '')]];
        $this->setState($session, 'ask_street');
        $this->say('Please enter the area / street / landmark:');
    }

    private function stepAskStreet(ChatbotSession $session, string $input): void
    {
        if (mb_strlen($input) < 3) {
            $this->say('Please enter the area / street name.');

            return;
        }

        $context = $session->context ?? [];
        $context['address'] = [...($context['address'] ?? []), 'street' => Str::limit($input, 190, ''), 'city' => 'Lucknow'];
        $session->context = $context;

        $this->setState($session, 'ask_pincode');
        $this->say('Please enter the 6-digit pincode (we currently serve Lucknow only):', [], 'number');
    }

    private function stepAskPincode(ChatbotSession $session, string $input): void
    {
        $pincode = preg_replace('/\D/', '', $input);
        if (strlen($pincode) !== 6) {
            $this->say('Please enter a 6-digit pincode.', [], 'number');

            return;
        }

        $context = $session->context ?? [];
        $context['address'] = [...($context['address'] ?? []), 'pincode' => $pincode];
        $session->context = $context;

        if (! $this->isServiceable($context['address'])) {
            $this->notServiceable($session);

            return;
        }

        $this->askDate($session);
    }

    private function notServiceable(ChatbotSession $session): void
    {
        $this->setState($session, 'ask_flat');
        $context = $session->context ?? [];
        unset($context['address']);
        $session->context = $context;
        $this->say('Sorry, this address is outside our service area (Lucknow). Please share a Lucknow address, starting with the house / flat no.:', [
            $this->option('Cancel', '__cancel'),
        ]);
    }

    private function askDate(ChatbotSession $session): void
    {
        $this->setState($session, 'choose_date');
        $options = [];
        foreach ($this->bookingDates() as $date) {
            if ($this->availableSlots($date['value'])) {
                $options[] = $this->option($date['label'], 'date:'.$date['value']);
            }
        }
        $this->say("Which day do you need the service?\n(Today's slots can be paid after the service; later dates need online payment.)", [
            ...$options,
            $this->option('Cancel', '__cancel'),
        ]);
    }

    private function stepChooseDate(ChatbotSession $session, string $input): void
    {
        $value = Str::startsWith($input, 'date:') ? Str::after($input, 'date:') : null;
        $dates = collect($this->bookingDates());
        $date = $value ? $dates->firstWhere('value', $value) : $dates->first(fn ($item) => Str::contains(Str::lower($item['label']), Str::lower($input)));

        if (! $date || ! $this->availableSlots($date['value'])) {
            $this->say('Please choose a date below.');
            $this->askDate($session);

            return;
        }

        $session->context = [...($session->context ?? []), 'date' => $date['value']];
        $this->askTime($session, $date['value']);
    }

    /**
     * Older sessions may still sit in the removed "handoff" step: send them back to the date choice.
     */
    private function stepHandoff(ChatbotSession $session, string $input): void
    {
        $this->askDate($session);
    }

    private function askTime(ChatbotSession $session, string $date): void
    {
        $slots = $this->availableSlots($date);
        if (! $slots) {
            $this->say('There are no slots left on this day. Please choose another date.');
            $this->askDate($session);

            return;
        }

        $this->setState($session, 'choose_time');
        $this->say('What time should we come? Choose a slot:', [
            ...array_map(fn ($slot) => $this->option($slot, 'time:'.$slot), $slots),
            $this->option('⬅ Change date', '__change_date'),
        ]);
    }

    private function stepChooseTime(ChatbotSession $session, string $input): void
    {
        if ($input === '__change_date') {
            $this->askDate($session);

            return;
        }

        $date = (string) data_get($session->context, 'date', now()->toDateString());
        $slots = $this->availableSlots($date);
        $time = Str::startsWith($input, 'time:') ? Str::after($input, 'time:') : null;
        if (! $time) {
            $normalized = Str::upper(str_replace('.', '', trim($input)));
            $time = collect($slots)->first(fn ($slot) => $slot === $normalized || ltrim($slot, '0') === ltrim($normalized, '0'));
        }

        if (! $time || ! in_array($time, $slots, true)) {
            $this->say('That slot is not available. Please choose one from the list.');
            $this->askTime($session, $date);

            return;
        }

        $session->context = [...($session->context ?? []), 'time' => $time];
        $this->showConfirmation($session);
    }

    private function showConfirmation(ChatbotSession $session): void
    {
        $context = $session->context ?? [];
        $bill = $this->bill($context['items'] ?? []);
        $address = $context['address'] ?? [];
        $isToday = Carbon::parse($context['date'])->isToday();
        $when = Carbon::parse($context['date'])->format('D, d M').' • '.$context['time'];

        $lines = [
            '📋 Booking summary',
            $this->cartSummary($context['items'] ?? [], false),
            'Subtotal: ₹'.$this->money($bill['subtotal']),
        ];
        if ($bill['service_fee'] > 0) {
            $lines[] = 'Tax & Fees: ₹'.$this->money($bill['service_fee']);
        }
        $lines[] = 'Total: ₹'.$this->money($bill['total']).($isToday ? ' (pay after service or online)' : ' (online payment)');
        $lines[] = '';
        $lines[] = '👤 '.$context['name'].' • '.$context['phone'];
        $lines[] = '📍 '.$this->addressText($address);
        $lines[] = '🗓 '.$when;
        $lines[] = '';
        $lines[] = 'Next, verify your mobile number with an OTP and complete the booking on the checkout page. Your details will be filled in for you.';

        $this->setState($session, 'confirm');
        $this->say(implode("\n", $lines), [
            $this->option('✅ Proceed to checkout', '__confirm'),
            $this->option('✏ Start again', '__restart_booking'),
            $this->option('Cancel', '__cancel'),
        ]);
    }

    private function stepConfirm(ChatbotSession $session, string $input): void
    {
        $lower = Str::lower($input);
        if ($input === '__restart_booking') {
            $this->startBooking($session, null);

            return;
        }

        if (! in_array($lower, ['__confirm', 'confirm', 'yes', 'ok', 'book', 'checkout', 'proceed'], true)) {
            $this->showConfirmation($session);

            return;
        }

        // Re-check the slot: it may have passed while the visitor was on the summary.
        $context = $session->context ?? [];
        if (! in_array($context['time'] ?? '', $this->availableSlots((string) ($context['date'] ?? '')), true)) {
            $this->say('This slot is no longer available. Please choose a new slot.');
            $this->askTime($session, (string) ($context['date'] ?? now()->toDateString()));

            return;
        }

        $items = collect($context['items'] ?? [])
            ->filter(fn ($item) => ServicePackage::query()->where('status', 'Active')->whereKey($item['id'])->exists())
            ->map(fn ($item) => ['id' => $item['id'], 'quantity' => $item['quantity']])
            ->values()
            ->all();

        if (! $items) {
            $this->reset($session);
            $this->say('The selected services are no longer available. Please start the booking again.', $this->menuOptions());

            return;
        }

        $address = $context['address'] ?? [];
        // The website checkout finishes the booking: OTP login with this phone, then this name, address and slot.
        $details = [
            'name' => (string) ($context['name'] ?? ''),
            'phone' => (string) ($context['phone'] ?? ''),
            'date' => (string) $context['date'],
            'time' => (string) $context['time'],
            'address' => [
                'flat' => (string) ($address['flat'] ?? ''),
                'street' => (string) ($address['street'] ?? ''),
                'city' => (string) ($address['city'] ?? 'Lucknow'),
                'pincode' => (string) ($address['pincode'] ?? ''),
                'state' => (string) ($address['state'] ?? ''),
                'label' => (string) ($address['label'] ?? ''),
                'saved_address_id' => $address['saved_address_id'] ?? null,
                'location' => $address['location'] ?? null,
            ],
        ];

        $session->metadata = [...($session->metadata ?? []), 'handed_off_at' => now()->toDateTimeString()];
        $this->reset($session);
        $this->say('Taking you to checkout… 🛒 Verify your mobile number with the OTP, then choose a payment method to confirm the booking.', $this->menuOptions(), null, [
            'type' => 'checkout',
            'items' => $items,
            'details' => $details,
        ]);
    }

    // ------------------------------------------------------------------
    // Booking status lookup
    // ------------------------------------------------------------------

    private function stepStatusBookingNo(ChatbotSession $session, string $input): void
    {
        $bookingNo = Str::upper(trim($input));
        if (mb_strlen($bookingNo) < 3) {
            $this->say('Please send a valid booking number.', [$this->option('Main menu', '__menu')]);

            return;
        }

        $session->context = [...($session->context ?? []), 'status_booking_no' => $bookingNo];
        $this->setState($session, 'status_phone');
        $this->say('Please send the mobile number used for the booking, for verification:', [$this->option('Main menu', '__menu')], 'tel');
    }

    private function stepStatusPhone(ChatbotSession $session, string $input): void
    {
        $digits = substr(preg_replace('/\D/', '', $input), -10);
        $bookingNo = (string) data_get($session->context, 'status_booking_no');
        $booking = strlen($digits) === 10
            ? Booking::query()->where('booking_no', $bookingNo)->where('customer_phone', 'like', '%'.$digits)->first()
            : null;

        $this->reset($session);

        if (! $booking) {
            $this->say('No booking was found with this booking number and mobile number. Please check the details and try again.', [
                $this->option('Try again', '__status'),
                ...$this->menuOptions(),
            ]);

            return;
        }

        $lines = [
            "📦 Booking {$booking->booking_no}",
            "Service: {$booking->service_name}",
            'Status: '.($booking->status ?: 'Pending'),
            'Payment: '.($booking->payment_status ?: 'Pending'),
        ];
        if ($booking->scheduled_at) {
            $lines[] = 'Scheduled: '.Carbon::parse($booking->scheduled_at)->format('D, d M h:i A');
        }
        if ($booking->professional_name) {
            $lines[] = 'Technician: '.$booking->professional_name;
        }

        $this->say(implode("\n", $lines), $this->menuOptions());
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    private function bookableServices()
    {
        $serviceIds = ServicePackage::query()->where('status', 'Active')->distinct()->pluck('service_id');

        return Service::query()->where('status', 'Active')->whereIn('id', $serviceIds)->orderBy('sort_order')->orderBy('name');
    }

    private function searchServices(string $query)
    {
        $words = collect(preg_split('/\s+/', Str::lower($query)))
            ->map(fn ($word) => preg_replace('/[^\p{L}\p{N}]/u', '', $word))
            ->filter(fn ($word) => mb_strlen($word) >= 2)
            ->reject(fn ($word) => in_array($word, ['book', 'booking', 'karwana', 'karwani', 'karana', 'hai', 'chahiye', 'chaiye', 'mujhe', 'mera', 'meri', 'ka', 'ki', 'ke', 'service', 'services', 'please', 'plz', 'need', 'want', 'i', 'a', 'the', 'my', 'for', 'ko', 'se', 'karna', 'bulana', 'kar', 'do', 'de', 'want', 'to'], true))
            ->values();

        if ($words->isEmpty()) {
            return collect();
        }

        $services = $this->bookableServices()->get(['id', 'name', 'category_id']);

        return $services
            ->map(function ($service) use ($words) {
                $name = Str::lower($service->name);
                $score = $words->filter(fn ($word) => Str::contains($name, $word))->count();

                return ['service' => $service, 'score' => $score];
            })
            ->filter(fn ($row) => $row['score'] > 0)
            ->sortByDesc('score')
            ->pluck('service')
            ->values();
    }

    private function bookingDates(): array
    {
        $dates = [];
        for ($i = 0; $i < self::BOOKING_DAYS; $i++) {
            $day = now()->startOfDay()->addDays($i);
            $dates[] = [
                'value' => $day->toDateString(),
                'label' => ($i === 0 ? 'Today' : ($i === 1 ? 'Tomorrow' : $day->format('D'))).', '.$day->format('d M'),
                'is_today' => $i === 0,
            ];
        }

        return $dates;
    }

    private function availableSlots(string $date): array
    {
        try {
            $day = Carbon::parse($date)->startOfDay();
        } catch (\Throwable) {
            return [];
        }

        if ($day->lt(now()->startOfDay())) {
            return [];
        }

        if (! $day->isToday()) {
            return self::TIME_SLOTS;
        }

        $nowMinutes = now()->hour * 60 + now()->minute;

        return array_values(array_filter(self::TIME_SLOTS, function ($slot) use ($nowMinutes) {
            $time = Carbon::createFromFormat('h:i A', $slot);
            $minutes = $time->hour * 60 + $time->minute;

            return $minutes > $nowMinutes && $minutes <= self::TODAY_LAST_SLOT_HOUR * 60;
        }));
    }

    private function isServiceable(array $address): bool
    {
        $pincode = preg_replace('/\D/', '', (string) ($address['pincode'] ?? ''));
        if (preg_match(self::PINCODE_PATTERN, $pincode)) {
            return true;
        }

        // A typed pincode outside Lucknow is not serviceable even if the city says Lucknow.
        if ($pincode !== '') {
            return false;
        }

        $text = Str::lower(collect([$address['city'] ?? '', $address['street'] ?? '', $address['flat'] ?? '', $address['state'] ?? ''])->implode(' '));

        return (bool) preg_match(self::LUCKNOW_NAME_PATTERN, $text);
    }

    private function bill(array $items): array
    {
        $subtotal = 0;
        $serviceIds = [];
        foreach ($items as $item) {
            $subtotal += round((float) $item['price'] * (int) $item['quantity'], 2);
            $serviceIds[] = (int) $item['service_id'];
        }
        $subtotal = round($subtotal, 2);
        $fee = app(ServiceFeeCalculator::class)->calculate((float) $subtotal, $serviceIds);

        return ['subtotal' => $subtotal, 'service_fee' => round($fee, 2), 'total' => max(0, round($subtotal + $fee, 2))];
    }

    private function cartSummary(array $items, bool $withHeading = true): string
    {
        $lines = $withHeading ? ['🛒 Your services:'] : [];
        foreach ($items as $item) {
            $lines[] = "• {$item['name']} × {$item['quantity']} = ₹".$this->money($item['price'] * $item['quantity']);
        }

        return implode("\n", $lines);
    }

    private function addressText(array $address): string
    {
        return collect([$address['flat'] ?? null, $address['street'] ?? null, $address['city'] ?? null, $address['pincode'] ?? null])->filter()->implode(', ');
    }

    private function supportText(): string
    {
        $contact = Setting::query()->where('group', 'contact')->whereIn('key', ['phone', 'whatsapp', 'email'])->pluck('value', 'key');
        $parts = array_filter([
            ! empty($contact['phone']) ? '📞 '.$contact['phone'] : null,
            ! empty($contact['whatsapp']) && ($contact['whatsapp'] ?? null) !== ($contact['phone'] ?? null) ? 'WhatsApp '.$contact['whatsapp'] : null,
            ! empty($contact['email']) ? '✉ '.$contact['email'] : null,
        ]);

        return $parts ? 'Contact our team: '.implode(', ', $parts).'.' : 'Our team will contact you shortly.';
    }

    private function menuOptions(): array
    {
        return [
            $this->option('🛠 Book a Service', '__book'),
            $this->option('📦 Booking Status', '__status'),
            $this->option('💬 Ask a Question', '__ask'),
            $this->option('📞 Talk to Support', '__support'),
        ];
    }

    private function sayMenu(string $text): void
    {
        $this->say($text, $this->menuOptions());
    }

    private function contextWithoutBooking(ChatbotSession $session): array
    {
        return collect($session->context ?? [])->only(['name', 'phone'])->all();
    }

    private function reset(ChatbotSession $session): void
    {
        $session->state = 'idle';
        $session->context = $this->contextWithoutBooking($session);
    }

    private function setState(ChatbotSession $session, string $state): void
    {
        $session->state = $state;
    }

    private function idFromValue(string $input, string $prefix): ?int
    {
        if (preg_match('/^'.preg_quote($prefix, '/').':(\d+)$/', $input, $matches)) {
            return (int) $matches[1];
        }

        return null;
    }

    private function option(string $label, string $value): array
    {
        return ['label' => $label, 'value' => $value];
    }

    private function money($amount): string
    {
        $amount = round((float) $amount, 2);

        return fmod($amount, 1.0) === 0.0 ? number_format($amount, 0) : number_format($amount, 2);
    }

    private function say(string $text, array $options = [], ?string $input = 'text', ?array $action = null): void
    {
        $this->outgoing[] = new ChatbotMessage([
            'sender' => 'bot',
            'message' => $text,
            'payload' => array_filter([
                'options' => $options ?: null,
                'input' => $input,
                'action' => $action,
            ], fn ($value) => $value !== null),
        ]);
    }

    /**
     * Saves the queued bot messages and the session.
     *
     * @return array<int, ChatbotMessage>
     */
    private function finish(ChatbotSession $session): array
    {
        $saved = [];
        foreach ($this->outgoing as $message) {
            $message->chatbot_session_id = $session->id;
            $message->save();
            $saved[] = $message;
        }

        $session->messages_count = (int) $session->messages_count + count($saved);
        $session->last_message_at = now();
        $session->save();
        $this->outgoing = [];

        return $saved;
    }
}
