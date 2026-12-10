"use server";
import { revalidatePath } from "next/cache";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { done, fail, type ActionState } from "@/lib/admin/errors";
import { createClient } from "@/lib/supabase/server";
import { dispatchWhatsApp } from "@/lib/whatsapp";

export async function markRead(): Promise<ActionState> {
  await requireStaff(COMMERCE);
  const db = await createClient();
  const { error } = await db.rpc("mark_notifications_read");
  if (error) return fail("Couldn't mark notifications as read.");
  revalidatePath("/admin/notifications");
  return done("Shared inbox marked as read.");
}

export async function retryMessages(): Promise<ActionState> {
  await requireStaff(COMMERCE);
  try {
    const result = await dispatchWhatsApp();
    if (!result.configured) return fail("Set up the WhatsApp API environment variables before sending.");
    revalidatePath("/admin/notifications");
    return done(`${result.accepted} accepted by WhatsApp; ${result.failed} failed. Failed attempts retry after five minutes, up to five attempts.`);
  } catch { return fail("Couldn't process the WhatsApp queue. Check server configuration and try again."); }
}
