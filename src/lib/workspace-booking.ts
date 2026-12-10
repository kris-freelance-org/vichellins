import "server-only";
import { createClient } from "./supabase/server";
import { getSitePage } from "./site-content";
import { supabaseConfigured } from "./supabase/env";

export async function getBookingTerms() {
  const workspace = await getSitePage("workspace");
  let percent = 50;
  let bank: { bank_name: string; account_name: string; account_number: string } = { bank_name: "", account_name: "", account_number: "" };
  if (supabaseConfigured) {
    const db = await createClient();
    const { data, error } = await db.from("settings").select("key,value").in("key", ["workspace.booking", "payment.bank_account"]);
    if (error) throw new Error("Couldn't load booking payment details. Please try again.");
    for (const row of data ?? []) {
      if (row.key === "workspace.booking") percent = Number(row.value?.deposit_percent ?? 50);
      if (row.key === "payment.bank_account") bank = { ...bank, ...row.value };
    }
  }
  const total = Number(workspace.values.day_price);
  if (!Number.isInteger(percent) || percent < 1 || percent > 100 || !Number.isInteger(total) || total <= 0) throw new Error("Bookings are temporarily unavailable.");
  return { total, percent, deposit: Math.ceil(total * percent / 100), bank };
}

export function lagosToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
