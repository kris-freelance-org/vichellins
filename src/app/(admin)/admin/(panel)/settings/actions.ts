"use server";

import { revalidatePath, updateTag } from "next/cache";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { done, fail, friendlyError, type ActionState } from "@/lib/admin/errors";
import { formString } from "@/lib/admin/util";
import { validateStoreContact } from "@/lib/store-contact-validation";
import { STORE_CONTACT_TAG } from "@/lib/store-contact";
import { createClient } from "@/lib/supabase/server";

export async function updateStoreContact(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(COMMERCE);
  const { data, errors } = validateStoreContact({
    whatsapp: formString(form, "whatsapp"),
    phone: formString(form, "phone"),
    email: formString(form, "email"),
  });
  if (Object.keys(errors).length) return fail(Object.values(errors).join(" "));

  const supabase = await createClient();
  const { error } = await supabase
    .from("settings")
    .upsert({ key: "store.contact", value: data }, { onConflict: "key" });
  if (error) return fail(friendlyError(error));

  updateTag(STORE_CONTACT_TAG);
  revalidatePath("/(site)", "layout");
  revalidatePath("/admin/settings");
  return done("Contact details saved. Shoppers see the new details on the next page load.");
}
