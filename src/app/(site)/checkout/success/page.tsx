import { getSitePage, sitePageMetadata } from "@/lib/site-content";
import { getStoreContact } from "@/lib/store-contact";
import { OrderSuccessClient } from "./OrderSuccessClient";
export const generateMetadata = () => sitePageMetadata("order-success");
export default async function Page() {
  const [content, contact] = await Promise.all([getSitePage("order-success"), getStoreContact()]);
  return <OrderSuccessClient copy={content.values} whatsappNumber={contact.whatsapp} />;
}
