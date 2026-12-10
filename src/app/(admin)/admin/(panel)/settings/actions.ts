"use server";

import { revalidatePath, updateTag } from "next/cache";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { done, fail, friendlyError, type ActionState } from "@/lib/admin/errors";
import { formString } from "@/lib/admin/util";
import { validateStoreContact } from "@/lib/store-contact-validation";
import { STORE_CONTACT_TAG } from "@/lib/store-contact";
import { createClient } from "@/lib/supabase/server";
import { SOCIAL_PLATFORMS, validSocialUrl } from "@/lib/social-links";
import { normalizeContactNumber } from "@/lib/store-contact-validation";
import { STORE_SOCIAL_TAG } from "@/lib/store-social";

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

export async function updateSocialLinks(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(COMMERCE);
  const value = Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, formString(form, key)]));
  for (const platform of SOCIAL_PLATFORMS) {
    if (!validSocialUrl(value[platform.key], platform.key)) return fail(`Enter a full https:// link to your ${platform.label} profile, or leave it blank.`);
  }
  const db = await createClient();
  const { error } = await db.from("settings").upsert({ key: "store.social", value }, { onConflict: "key" });
  if (error) return fail(friendlyError(error));
  updateTag(STORE_SOCIAL_TAG);
  revalidatePath("/(site)", "layout");
  revalidatePath("/admin/settings");
  return done("Social links saved. Blank links are hidden in the footer.");
}

export async function updateDepositSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(COMMERCE);
  const percent = Number(formString(form, "deposit_percent"));
  if (!Number.isInteger(percent) || percent < 1 || percent > 100) return fail("Enter a deposit percentage from 1 to 100.");
  const db = await createClient();
  const { error } = await db.from("settings").upsert({ key: "workspace.booking", value: { deposit_percent: percent } }, { onConflict: "key" });
  if (error) return fail(friendlyError(error));
  revalidatePath("/workspace/book");
  revalidatePath("/admin/settings");
  return done("Deposit percentage saved. Existing bookings keep their original price and deposit.");
}

export async function updateWhatsAppSettings(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireStaff(COMMERCE);
  const enabled = form.get("enabled") === "on";
  const rawPhone = formString(form, "notification_phone");
  const phone = rawPhone ? normalizeContactNumber(rawPhone) : "";
  if (rawPhone && !phone) return fail("Enter a valid WhatsApp number with country code.");
  if (enabled && (!phone || form.get("notification_consent") !== "on")) return fail("Add a recipient and confirm their consent to receive WhatsApp alerts.");
  const db = await createClient();
  const { error } = await db.from("settings").upsert({ key: "notifications.whatsapp", value: { enabled, phone, consent_at: enabled ? new Date().toISOString() : null } }, { onConflict: "key" });
  if (error) return fail(friendlyError(error));
  revalidatePath("/admin/settings");
  return done("WhatsApp notification preferences saved.");
}
