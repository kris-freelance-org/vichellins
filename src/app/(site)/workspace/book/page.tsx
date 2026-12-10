import { getSitePage, sitePageMetadata } from "@/lib/site-content";
import { formatPrice } from "@/lib/format";
import Link from "next/link";
import { whatsappUrl } from "@/lib/config";
import { getStoreContact } from "@/lib/store-contact";
import { BookingForm } from "./BookingForm";
import { getBookingTerms, lagosToday } from "@/lib/workspace-booking";

export const generateMetadata = () => sitePageMetadata("booking");

export default async function BookWorkspacePage() {
  const [content, workspace, contact] = await Promise.all([getSitePage("booking"), getSitePage("workspace"), getStoreContact()]);
  const v = content.values;
  let terms: Awaited<ReturnType<typeof getBookingTerms>>;
  try { terms = await getBookingTerms(); }
  catch {
    return <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
      <h1 className="text-3xl font-semibold text-marine-900">Booking is temporarily unavailable</h1>
      <p className="mt-4 text-sm leading-relaxed text-muted">We couldn&apos;t load the payment details. Please try again shortly or contact us before making a transfer.</p>
      <a href={whatsappUrl(contact.whatsapp, "Hi, I'd like help booking a workspace day pass.")} target="_blank" rel="noopener noreferrer" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-marine-700 px-6 text-sm font-semibold text-white">Chat on WhatsApp</a>
    </div>;
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
      <Link href="/workspace" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-marine-700">
        ← Back to workspace
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-marine-900 sm:text-4xl">{v.title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        {v.intro}
      </p>
      <p className="mt-3 text-sm font-semibold text-marine-900">{formatPrice(Number(workspace.values.day_price))} {workspace.values.day_unit}</p>

      <div className="mt-8 rounded-3xl border border-line bg-white p-5 sm:p-7">
        <BookingForm {...terms} today={lagosToday()} />
      </div>

      <p className="mt-6 text-center text-xs text-muted">
        {v.help_text}{" "}
        <a href={whatsappUrl(contact.whatsapp, "Hi, I'd like to book the workspace for a few people.")} target="_blank" rel="noopener noreferrer" className="text-marine-700 underline">
          {v.help_button}
        </a>
        .
      </p>
    </div>
  );
}
