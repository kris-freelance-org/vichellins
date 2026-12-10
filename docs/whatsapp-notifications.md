# Workspace deposits and WhatsApp setup

Apply `supabase/migrations/0012_booking_deposits_notifications.sql` before deploying these changes. No live database is modified by editing the migration file.

In **Admin → Store settings**, set the deposit percentage (default 50%; allowed 1–100%) and social profile links. Blank social fields hide their footer icons. The day-pass price stays in **Pages → Workspace**; transfer details are in **Delivery settings → Bank account details**.

Guests transfer the deposit and submit their sender name or transfer reference. This is a payment claim, not an automated bank verification. Staff must check their bank records before choosing **Verify deposit & confirm**. Only confirmed bookings reserve a spot. On the booked date, staff collect the exact remaining balance and choose **Collect balance & check in**. A 100% deposit allows a zero-balance check-in. Walk-in guest and subscription recording are unchanged.

Existing confirmed bookings with subscriptions retain their payment and attendance records. Existing pending bookings require deposit verification using the current day price and a 50% deposit. Later price/percentage changes affect new bookings only. Cancellation and no-show actions retain the payment record; refunds must be handled separately.

## Automatic WhatsApp messages

This implementation uses Meta WhatsApp Business Cloud API template messages. A normal WhatsApp number or a `wa.me` link cannot send messages automatically.

1. Set up a WhatsApp Business Account, registered sending phone number and server access token with messaging permission.
2. Create and obtain approval for two body-only templates with numbered parameters in this exact order. Use the matching approved language code; do not add dynamic header or button parameters without updating the sender.
3. Add server environment variables from `.env.example`, then redeploy.
4. Enable admin alerts in **Store settings**, enter the recipient number and confirm their consent. Guests have a separate optional consent checkbox on the booking form.
5. Schedule an authenticated GET to `/api/notifications/dispatch` every minute or every five minutes using `Authorization: Bearer <CRON_SECRET>`. Keep this secret server-side. Booking actions also attempt immediate dispatch. Other events, including order updates, are delivered by this worker. Staff can process eligible messages manually in **Admin → Notifications**.

Suggested customer template (`WHATSAPP_BOOKING_TEMPLATE`):

> Hi {{1}}, your Vichellins workspace booking {{2}} for {{3}} is confirmed. Deposit received: NGN {{4}}. Balance due on arrival: NGN {{5}}. Bring your booking reference and a valid ID. Contact us here if you need help.

The five values are guest name, booking UUID, visit date (`YYYY-MM-DD`), deposit in naira, and balance in naira. The private website status token is never sent to the admin notification feed.

Suggested admin template (`WHATSAPP_ADMIN_TEMPLATE`):

> Vichellins admin alert: {{1}}. Details: {{2}}. Sign in to your store admin and open {{3}} to review.

The three values are notification title, notification body, and relative admin path. Meta determines template approval/category. Configure `WHATSAPP_API_VERSION` to a supported Graph API version, `WHATSAPP_PHONE_NUMBER_ID` to the sending number ID, `WHATSAPP_ACCESS_TOKEN` to the server token, and `WHATSAPP_TEMPLATE_LANGUAGE` to the approved locale. `SUPABASE_SERVICE_ROLE_KEY` is required for the queue worker and must never be public.

The shared inbox records new online booking requests, deposit confirmations, arrivals, cancellations/no-shows, new orders and order/payment status updates. The top-bar unread count polls every 30 seconds. Marking read affects the shared staff inbox.

Messages are queued transactionally with booking/order changes. Closing a booking cancels customer confirmations that have not started sending. Failed API requests retry after five minutes, up to five attempts; stale worker claims recover after ten minutes. API `accepted` means Meta accepted the message, not that the customer's handset received/read it. Delivery webhooks are not implemented. A worker crash after API acceptance can cause a duplicate on retry (at-least-once delivery). Failed or unavailable WhatsApp sending does not reverse a booking or payment record.

References: [Meta template fundamentals](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview), [Meta Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview).
