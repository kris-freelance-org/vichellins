import { PageHeader } from "@/components/admin/ui";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { getStoreContact } from "@/lib/store-contact";
import { StoreContactForm, SocialLinksForm, DepositSettingsForm, WhatsAppSettingsForm } from "./forms";
import { getStoreSocial } from "@/lib/store-social";
import { createClient } from "@/lib/supabase/server";
import { whatsappConfigured } from "@/lib/whatsapp";
import Link from "next/link";

export const metadata = { title: "Store settings" };

export default async function StoreSettingsPage() {
  await requireStaff(COMMERCE);
  const contact = await getStoreContact();
  const links = await getStoreSocial();
  const db = await createClient();
  const { data, error } = await db.from("settings").select("key,value").in("key", ["workspace.booking", "notifications.whatsapp"]);
  if (error) throw new Error("Couldn't load booking and notification settings. Apply migration 0012 and try again.");
  const values = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  return (
    <div className="mx-auto w-full max-w-5xl">
      <PageHeader
        title="Store settings"
        description="Make it easy for customers to reach the right person."
      />
      <section aria-labelledby="contact-heading" className="min-w-0 rounded-2xl border border-line bg-white p-5 sm:p-8">
        <header className="mb-7 border-b border-line pb-5">
          <h2 id="contact-heading" className="text-base font-semibold text-foreground">Public contact details</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">Used across your storefront and invoices. All three fields are required.</p>
        </header>
        <StoreContactForm whatsapp={contact.whatsapp} phone={contact.phone} email={contact.email} />
      </section>
      <section className="mt-6 rounded-2xl border border-line bg-white p-5 sm:p-8" aria-labelledby="social-heading">
        <h2 id="social-heading" className="font-semibold">Social media</h2>
        <p className="mb-6 mt-2 text-sm text-muted">Add profile links to show their icons in the footer. Leave a field blank to hide it.</p>
        <SocialLinksForm links={links} />
      </section>
      <section className="mt-6 rounded-2xl border border-line bg-white p-5 sm:p-8" aria-labelledby="deposit-heading">
        <h2 id="deposit-heading" className="font-semibold">Workspace booking deposit</h2>
        <p className="mb-6 mt-2 text-sm text-muted">Verify the deposit before reserving a spot, then collect the balance and check the guest in on their visit date. Set the day-pass price in <Link href="/admin/pages/workspace" className="underline">workspace page settings</Link> and transfer details in <Link href="/admin/delivery" className="underline">delivery and payment settings</Link>.</p>
        <DepositSettingsForm percent={values["workspace.booking"]?.deposit_percent ?? 50} />
      </section>
      <section className="mt-6 rounded-2xl border border-line bg-white p-5 sm:p-8" aria-labelledby="notifications-heading">
        <h2 id="notifications-heading" className="font-semibold">WhatsApp notifications</h2>
        <p className="mb-6 mt-2 text-sm text-muted">{whatsappConfigured() ? "WhatsApp API is configured. Check the notification inbox for message acceptance or errors." : "Automatic sending needs WhatsApp Business API credentials and approved templates in the server environment. Notifications remain in the admin inbox while setup is pending."}</p>
        <WhatsAppSettingsForm enabled={Boolean(values["notifications.whatsapp"]?.enabled)} phone={values["notifications.whatsapp"]?.phone ?? ""} />
      </section>
    </div>
  );
}
