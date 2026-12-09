import { z } from "zod";

export type ContactFields = { whatsapp: string; phone: string; email: string };
export type ContactField = keyof ContactFields;
export type ContactErrors = Partial<Record<ContactField, string>>;

/** Check formatting before removing separators, so letters are never silently accepted. */
export function normalizeContactNumber(value: string): string | null {
  const input = value.trim();
  if (input.length > 30 || !/^\+?(?:\d|\(\d+\))+(?:[ -](?:\d|\(\d+\))+)*$/.test(input)) return null;
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return !input.startsWith("+") && /^0[789]\d{9}$/.test(digits) ? `234${digits.slice(1)}` : null;
  }
  if (digits.startsWith("234")) return /^234[789]\d{9}$/.test(digits) ? digits : null;
  // Other countries use an international number, including the country code.
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

const emailSchema = z.email().max(120);

export function validateStoreContact(fields: ContactFields): { errors: ContactErrors; data: ContactFields } {
  const whatsapp = normalizeContactNumber(fields.whatsapp);
  const phone = normalizeContactNumber(fields.phone);
  const email = fields.email.trim();
  const errors: ContactErrors = {};
  if (!fields.whatsapp.trim()) errors.whatsapp = "Enter your store's WhatsApp number.";
  else if (!whatsapp) errors.whatsapp = "Use an 11-digit Nigerian mobile number, e.g. 0801 234 5678, or a number with its country code, e.g. +234 801 234 5678.";
  if (!fields.phone.trim()) errors.phone = "Enter your store's phone number.";
  else if (!phone) errors.phone = "Use an 11-digit Nigerian mobile number or an international number with its country code. Letters and extensions are not accepted.";
  if (!email) errors.email = "Enter your store's contact email.";
  else if (!emailSchema.safeParse(email).success) errors.email = "Enter an email address like hello@example.com.";
  return { errors, data: { whatsapp: whatsapp ?? "", phone: fields.phone.trim(), email } };
}
