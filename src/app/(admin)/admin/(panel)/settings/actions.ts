"use server";

import { revalidatePath, updateTag } from "next/cache";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { done, fail, friendlyError, type ActionState } from "@/lib/admin/errors";
import { formString, toWhatsApp } from "@/lib/admin/util";
import { STORE_CONTACT_TAG } from "@/lib/store-contact";
import { createClient } from "@/lib/supabase/server";

export async function updateStoreContact(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(COMMERCE);
  const whatsappRaw = formString(form, "whatsapp");
  const phone = formString(form, "phone");
  const email = formString(form, "email");

  const whatsapp = whatsappRaw ? toWhatsApp(whatsappRaw) : "";
  if (whatsapp && !/^\d{10,15}$/.test(whatsapp)) {
    return fail("Enter a valid WhatsApp number. Include the country code, e.g. 2348012345678.");
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return fail("Enter a valid email address.");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .upsert({ key: "store.contact", value: { whatsapp, phone, email } }, { onConflict: "key" });
  if (error) return fail(friendlyError(error));

  updateTag(STORE_CONTACT_TAG);
  revalidatePath("/admin/settings");
  return done("Contact details saved. Shoppers see the new details on the next page load.");
}
