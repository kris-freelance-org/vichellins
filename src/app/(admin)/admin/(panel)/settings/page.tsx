import { Card, PageHeader } from "@/components/admin/ui";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { getStoreContact } from "@/lib/store-contact";
import { StoreContactForm } from "./forms";

export const metadata = { title: "Store settings" };

export default async function StoreSettingsPage() {
  await requireStaff(COMMERCE);
  const contact = await getStoreContact();
  return (
    <>
      <PageHeader
        title="Store settings"
        description="Contact details customers see across the site. Update them any time."
      />
      <Card title="Contact details" description="WhatsApp, phone and email used on the storefront, header, footer, checkout and invoices.">
        <StoreContactForm whatsapp={contact.whatsapp} phone={contact.phone} email={contact.email} />
      </Card>
    </>
  );
}
