# Payment / Order / Booking API — curl

Base URL: `http://127.0.0.1:8000/api/v1` (APP_URL from backend/.env). IDs and values are samples — replace them.
Only `/customers/me/*` needs a Bearer token; the other routes in this list have no auth middleware.

## Checkout

### Calculate checkout totals

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/checkout/calculate" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "items": [
    {
      "id": 12,
      "quantity": 1
    }
  ],
  "coupon_code": "FIRST50",
  "customer_id": 5,
  "use_wallet": false
}'
```

### Validate coupon

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/coupons/validate" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "code": "FIRST50",
  "subtotal": 499,
  "items": [
    {
      "id": 12,
      "quantity": 1
    }
  ]
}'
```

## Bookings

### List bookings

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/bookings?status=Pending&lite=1" \
  -H "Accept: application/json"
```

### Customer: my bookings (auth:customer)

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/customers/me/bookings" \
  -H "Accept: application/json" \
  -H "Authorization: Bearer <CUSTOMER_TOKEN>"
```

### Get booking

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/bookings/1" \
  -H "Accept: application/json"
```

### Create booking (Cash / COD checkout)

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/bookings" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "customer_name": "Rahul Sharma",
  "customer_phone": "9876543210",
  "service_name": "AC Service",
  "service_id": 3,
  "service_package_id": 12,
  "scheduled_at": "2026-10-28 11:00:00",
  "address": "Flat 12, MG Road, Bengaluru 560001",
  "payment_method": "Cash",
  "payment_status": "Pending",
  "amount": 548,
  "tip_amount": 0,
  "priority": "Normal",
  "metadata": {
    "customer_id": 5,
    "items": [
      {
        "id": 12,
        "name": "AC Service",
        "price": 499,
        "quantity": 1
      }
    ],
    "service_fee": 49,
    "coupon": {
      "code": "FIRST50",
      "discount": 0
    },
    "location": {
      "lat": 12.9716,
      "lng": 77.5946
    }
  }
}'
```

### Update booking

```bash
curl -X PUT "http://127.0.0.1:8000/api/v1/bookings/1" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "customer_name": "Rahul Sharma",
  "service_name": "AC Service",
  "status": "Completed",
  "payment_status": "Paid",
  "payment_method": "Cash",
  "amount": 548
}'
```

### Delete booking

```bash
curl -X DELETE "http://127.0.0.1:8000/api/v1/bookings/1" \
  -H "Accept: application/json"
```

### Accept booking

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/bookings/1/accept" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Reject booking

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/bookings/1/reject" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "Service not available in this area"
}'
```

### Cancel booking

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/bookings/1/cancel" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "reason": "Customer changed plans",
  "cancelled_by": "customer"
}'
```

### Assign partner

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/bookings/1/assign" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "partner_id": 7
}'
```

### Approve extra items

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/bookings/1/extra-items/approve" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Reject extra items

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/bookings/1/extra-items/reject" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Get invoice

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/bookings/1/invoice" \
  -H "Accept: application/json"
```

## Razorpay

### Create Razorpay order (online checkout)

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payments/razorpay/order" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "customer_name": "Rahul Sharma",
  "customer_phone": "9876543210",
  "service_name": "AC Service",
  "service_id": 3,
  "service_package_id": 12,
  "scheduled_at": "2026-10-28 11:00:00",
  "address": "Flat 12, MG Road, Bengaluru 560001",
  "payment_method": "razorpay",
  "payment_status": "Pending",
  "amount": 548,
  "tip_amount": 0,
  "priority": "Normal",
  "metadata": {
    "customer_id": 5,
    "items": [
      {
        "id": 12,
        "name": "AC Service",
        "price": 499,
        "quantity": 1
      }
    ],
    "service_fee": 49,
    "coupon": {
      "code": "FIRST50",
      "discount": 0
    },
    "location": {
      "lat": 12.9716,
      "lng": 77.5946
    }
  }
}'
```

### Complete Razorpay order (places booking)

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payments/razorpay/complete" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "razorpay_order_id": "order_XXXXXXXXXXXX",
  "razorpay_payment_id": "pay_XXXXXXXXXXXX",
  "razorpay_signature": "<hmac_sha256_signature>"
}'
```

### Verify Razorpay payment for existing booking

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payments/razorpay/verify" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "booking_id": 1,
  "booking_no": null,
  "razorpay_payment_id": "pay_XXXXXXXXXXXX",
  "razorpay_order_id": "order_XXXXXXXXXXXX",
  "razorpay_signature": "<hmac_sha256_signature>"
}'
```

### Razorpay webhook (needs X-Razorpay-Signature)

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payments/razorpay/webhook" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -H "X-Razorpay-Signature: <hmac_sha256_of_raw_body_with_webhook_secret>" \
  -d '{
  "event": "payment.captured",
  "payload": {
    "payment": {
      "entity": {
        "id": "pay_XXXXXXXXXXXX",
        "order_id": "order_XXXXXXXXXXXX",
        "amount": 54800,
        "status": "captured"
      }
    },
    "order": {
      "entity": {
        "id": "order_XXXXXXXXXXXX"
      }
    }
  }
}'
```

## Payments

### List payments

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/payments?status=Paid" \
  -H "Accept: application/json"
```

### Get payment

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/payments/1" \
  -H "Accept: application/json"
```

### Create payment

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payments" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "booking_id": 1,
  "booking_no": "BK-1001",
  "customer_name": "Rahul Sharma",
  "amount": 548,
  "method": "UPI",
  "status": "Paid",
  "refund_status": null,
  "paid_at": "2026-10-25 14:30:00",
  "metadata": {}
}'
```

### Update payment (e.g. refund)

```bash
curl -X PUT "http://127.0.0.1:8000/api/v1/payments/1" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "amount": 548,
  "status": "Refunded",
  "refund_status": "Processed"
}'
```

### Delete payment

```bash
curl -X DELETE "http://127.0.0.1:8000/api/v1/payments/1" \
  -H "Accept: application/json"
```

## Booking ledgers

### List ledgers

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/booking-ledgers" \
  -H "Accept: application/json"
```

### Get ledger

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/booking-ledgers/1" \
  -H "Accept: application/json"
```

### Create ledger entry

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/booking-ledgers" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "booking_id": 1,
  "booking_no": "BK-1001",
  "partner_id": 7,
  "partner_name": "Amit Kumar",
  "method": "Cash",
  "gross": 548,
  "commission": 110,
  "vendor_amount": 438,
  "company_due": 110,
  "status": "Pending",
  "metadata": {}
}'
```

### Update ledger entry

```bash
curl -X PUT "http://127.0.0.1:8000/api/v1/booking-ledgers/1" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "partner_id": 7,
  "booking_id": 1,
  "status": "Settled"
}'
```

### Delete ledger entry

```bash
curl -X DELETE "http://127.0.0.1:8000/api/v1/booking-ledgers/1" \
  -H "Accept: application/json"
```

## Payouts

### List payouts

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/payouts?status=Pending" \
  -H "Accept: application/json"
```

### Get payout

```bash
curl -X GET "http://127.0.0.1:8000/api/v1/payouts/1" \
  -H "Accept: application/json"
```

### Create withdrawal request

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payouts" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "partner_id": 7,
  "partner_name": "Amit Kumar",
  "pending": 1500,
  "status": "Pending",
  "metadata": {}
}'
```

### Mark payout paid

```bash
curl -X PUT "http://127.0.0.1:8000/api/v1/payouts/1" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "partner_id": 7,
  "paid": 1500,
  "status": "Paid"
}'
```

### Reject payout

```bash
curl -X PUT "http://127.0.0.1:8000/api/v1/payouts/1" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{
  "partner_id": 7,
  "status": "Rejected"
}'
```

### Retry PayPal payout

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payouts/1/paypal-retry" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Refresh PayPal payout status

```bash
curl -X POST "http://127.0.0.1:8000/api/v1/payouts/1/paypal-refresh" \
  -H "Accept: application/json" \
  -H "Content-Type: application/json" \
  -d '{}'
```

### Delete payout

```bash
curl -X DELETE "http://127.0.0.1:8000/api/v1/payouts/1" \
  -H "Accept: application/json"
```
