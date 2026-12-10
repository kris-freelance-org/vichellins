"use server";

import { redirect } from "next/navigation";
import { fail, type ActionState } from "@/lib/admin/errors";
import { formString } from "@/lib/admin/util";
import { createClient } from "@/lib/supabase/server";
import { tryDispatchWhatsApp } from "@/lib/whatsapp";
import { lagosToday } from "@/lib/workspace-booking";

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function createBooking(_prev: ActionState, form: FormData): Promise<ActionState> {
  const name = formString(form, "name");
  const phone = formString(form, "phone");
  const email = formString(form, "email").toLowerCase();
  const booking_date = formString(form, "booking_date");
  const notes = formString(form, "notes").slice(0, 500);

  if (name.length < 2 || name.length > 120) return fail("Enter your full name (up to 120 characters).");
  if (!/^(?:\+?234|0)[789][01]\d{8}$/.test(phone.replace(/[\s-]/g, ""))) {
    return fail("Enter a valid Nigerian phone number, e.g. 08012345678.");
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email or leave it blank.");
  if (!isValidDate(booking_date)) return fail("Choose a visit date.");

  const today = lagosToday();
  if (booking_date < today) return fail("Pick today or a future date.");

  const reference = formString(form, "payment_reference");
  if (reference.length < 3 || reference.length > 120) return fail("Enter the transfer reference or sender name so staff can verify your deposit.");
  if (form.get("payment_sent") !== "on") return fail("Transfer the deposit, then confirm you have sent it.");
  const digits = phone.replace(/[^0-9]/g, "");
  const normalizedPhone = digits.startsWith("0") ? `234${digits.slice(1)}` : digits;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("request_workspace_booking", {
    p_name: name, p_phone: normalizedPhone, p_email: email, p_date: booking_date, p_notes: notes,
    p_reference: reference, p_opt_in: form.get("whatsapp_opt_in") === "on",
    p_expected_total: Number(formString(form, "quoted_total")), p_expected_percent: Number(formString(form, "quoted_percent")),
  });
  if (error || !data) return fail(error?.message.includes("price changed") ? "Booking price changed. Refresh this page and check the deposit before transferring." : "Couldn't save your booking. Please try again or reach out on WhatsApp with your transfer reference.");
  await tryDispatchWhatsApp();
  redirect(`/workspace/book/success?id=${data.id}&token=${data.token}`);
}
