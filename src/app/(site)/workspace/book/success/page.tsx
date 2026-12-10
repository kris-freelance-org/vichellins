import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getStoreContact } from "@/lib/store-contact";
import { whatsappUrl } from "@/lib/config";
import { formatPrice } from "@/lib/format";
import { getSitePage } from "@/lib/site-content";
import { lines } from "@/lib/page-content";

export const metadata = { title: "Your workspace booking", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BookingSuccessPage({ searchParams }: PageProps<"/workspace/book/success">) {
  const query = await searchParams;
  const db = await createClient();
  const contact = await getStoreContact();
  const { data: booking, error } = typeof query.id === "string" && uuid.test(query.id) && typeof query.token === "string" && uuid.test(query.token)
    ? await db.rpc("get_workspace_booking", { p_id: query.id, p_token: query.token }) : { data: null, error: null };
  if (error || !booking) return <div className="mx-auto max-w-xl px-4 py-20"><h1 className="text-3xl font-semibold">Booking unavailable</h1><p className="mt-4 text-muted">Open the private booking link you received after submitting, or contact us with your transfer reference.</p><Link href="/workspace/book" className="mt-6 inline-flex min-h-11 items-center text-marine-700 underline">Back to booking</Link></div>;
  const confirmed = booking.status === "confirmed";
  const closed = ["cancelled", "no_show"].includes(booking.status);
  const { values } = await getSitePage("booking-success");
  return <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
    <p className="text-sm font-semibold text-marine-700">Workspace day pass</p>
    <h1 className="mt-3 text-3xl font-semibold tracking-tight text-marine-900">{booking.checked_in_at ? "You're checked in" : confirmed ? "Your booking is confirmed" : closed ? "Your booking is closed" : "Your deposit is awaiting verification"}</h1>
    <p className="mt-4 text-sm leading-relaxed text-muted">{booking.name}, {closed ? "contact us if you have a question about this booking or a deposit refund." : confirmed ? "your spot is reserved. Bring your booking reference and pay any remaining balance when you arrive." : "staff will check your transfer before confirming your booking. Your spot is not reserved yet."}</p>
    <dl className="mt-8 space-y-4 rounded-2xl border border-line bg-surface p-5 text-sm">
      <div><dt className="text-muted">Visit date</dt><dd className="font-semibold">{new Intl.DateTimeFormat("en-NG", { dateStyle: "full", timeZone: "Africa/Lagos" }).format(new Date(`${booking.booking_date}T12:00:00Z`))}</dd></div>
      <div><dt className="text-muted">Booking reference</dt><dd className="break-all font-medium">{booking.id}</dd></div>
      <div><dt className="text-muted">Day pass total</dt><dd>{formatPrice(booking.total_amount)}</dd></div>
      <div><dt className="text-muted">Deposit {booking.confirmed_at ? "verified" : "submitted"}</dt><dd>{formatPrice(booking.deposit_amount)}</dd></div>
      <div><dt className="text-muted">Balance {booking.checked_in_at ? "paid at check-in" : "due on arrival"}</dt><dd className="font-semibold">{formatPrice(booking.total_amount - booking.deposit_amount)}</dd></div>
    </dl>
    {!closed && <section className="mt-6 text-sm"><h2 className="font-semibold">{values.instructions_title}</h2><ul className="mt-2 list-disc space-y-2 pl-5 text-muted">{lines(values.instructions).map((line,i) => <li key={i}>{line}</li>)}</ul></section>}
    <p className="mt-5 text-sm text-muted">Save this private link and refresh it to check your booking status. {booking.whatsapp_opt_in ? "We'll also send your details on WhatsApp after confirmation when messaging is available." : "You can contact us on WhatsApp for confirmation details."}</p>
    <div className="mt-8 flex flex-wrap gap-3">
      <Link href="/workspace" className="inline-flex min-h-12 items-center rounded-full border border-line px-6 text-sm font-semibold">Back to workspace</Link>
      <a href={whatsappUrl(contact.whatsapp, `Hi, please help with workspace booking ${booking.id} for ${booking.booking_date}.`)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center rounded-full bg-marine-700 px-6 text-sm font-semibold text-white">Message us</a>
    </div>
  </div>;
}
