"use client";

import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { Field, inputClass } from "@/components/admin/ui";
import { updateStoreContact } from "./actions";

export function StoreContactForm({
  whatsapp,
  phone,
  email,
}: {
  whatsapp: string;
  phone: string;
  email: string;
}) {
  return (
    <ActionForm action={updateStoreContact} className="space-y-4">
      <p className="text-sm text-muted">
        These details appear on the storefront&apos;s WhatsApp buttons, the header, footer, contact page, and printed invoices.
        Shoppers see the updated details on the next page load — no redeploy needed.
      </p>
      <div className="grid gap-4 @min-[34rem]:grid-cols-2">
        <Field
          label="WhatsApp number"
          htmlFor="store-whatsapp"
          hint="International format, digits only. A Nigerian number starting with 0 (e.g. 0801 234 5678) is converted automatically."
        >
          <input
            id="store-whatsapp"
            name="whatsapp"
            inputMode="tel"
            defaultValue={whatsapp}
            maxLength={20}
            className={inputClass}
            placeholder="2348012345678"
          />
        </Field>
        <Field
          label="Phone number (display)"
          htmlFor="store-phone"
          hint="How you want the phone number shown on receipts and the contact page."
        >
          <input
            id="store-phone"
            name="phone"
            inputMode="tel"
            defaultValue={phone}
            maxLength={30}
            className={inputClass}
            placeholder="+234 801 234 5678"
          />
        </Field>
        <Field label="Contact email" htmlFor="store-email" hint="Public inbox shoppers can email.">
          <input
            id="store-email"
            name="email"
            type="email"
            defaultValue={email}
            maxLength={120}
            className={inputClass}
            placeholder="hello@vichellinsnation.com"
          />
        </Field>
      </div>
      <SubmitButton>Save contact details</SubmitButton>
    </ActionForm>
  );
}
