import { PageHeader } from "@/components/admin/ui";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { getStoreContact } from "@/lib/store-contact";
import { StoreContactForm } from "./forms";

export const metadata = { title: "Store settings" };

export default async function StoreSettingsPage() {
  await requireStaff(COMMERCE);
  const contact = await getStoreContact();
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
    </div>
  );
}
