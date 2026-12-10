"use client";

import { useRef, useState, type FormEvent } from "react";
import { ActionForm, PendingProvider, SubmitButton, useServerAction } from "@/components/admin/forms";
import { Field, inputClass, Notice } from "@/components/admin/ui";
import { validateStoreContact, type ContactFields, type ContactField } from "@/lib/store-contact-validation";
import { updateStoreContact, updateSocialLinks, updateDepositSettings, updateWhatsAppSettings } from "./actions";
import { SOCIAL_PLATFORMS, type SocialLinks } from "@/lib/social-links";

export function SocialLinksForm({ links }: { links: SocialLinks }) {
  return <ActionForm action={updateSocialLinks} className="grid gap-5 sm:grid-cols-2">
    {SOCIAL_PLATFORMS.map((p) => <Field key={p.key} label={p.label} htmlFor={`social-${p.key}`}>
      <input id={`social-${p.key}`} name={p.key} type="url" maxLength={500} defaultValue={links[p.key]} placeholder={`https://${p.host}/your-profile`} className={inputClass} />
    </Field>)}
    <div className="col-span-full"><SubmitButton>Save social links</SubmitButton></div>
  </ActionForm>;
}

export function DepositSettingsForm({ percent }: { percent: number }) {
  return <ActionForm action={updateDepositSettings} className="grid max-w-md gap-4">
    <Field label="Deposit percentage (%)" htmlFor="deposit-percent" hint="Applies to new online day-pass bookings. 100% means full payment upfront.">
      <input id="deposit-percent" name="deposit_percent" type="number" min={1} max={100} required defaultValue={percent} className={inputClass} />
    </Field>
    <SubmitButton>Save deposit percentage</SubmitButton>
  </ActionForm>;
}

export function WhatsAppSettingsForm({ enabled, phone }: { enabled: boolean; phone: string }) {
  return <ActionForm action={updateWhatsAppSettings} className="grid max-w-xl gap-4">
    <Field label="Admin WhatsApp recipient" htmlFor="notification-phone" hint="This private number receives alerts from the shared notification inbox.">
      <input id="notification-phone" name="notification_phone" type="tel" defaultValue={phone} placeholder="+234 801 234 5678" className={inputClass} />
    </Field>
    <label className="flex items-start gap-3 text-sm"><input name="enabled" type="checkbox" defaultChecked={enabled} className="mt-1 h-4 w-4" /> Send admin alerts to this WhatsApp number</label>
    <label className="flex items-start gap-3 text-sm"><input name="notification_consent" type="checkbox" className="mt-1 h-4 w-4" /> The recipient has agreed to receive booking and order notifications on WhatsApp.</label>
    <SubmitButton>Save notification preferences</SubmitButton>
  </ActionForm>;
}

const fields = [
  { name: "whatsapp", label: "WhatsApp number", description: "The number customers chat with when they tap a WhatsApp button.", placeholder: "+234 801 234 5678", hint: "Use 0801 234 5678 or +234 801 234 5678. We add the country code for Nigerian numbers.", type: "tel", autoComplete: "off" },
  { name: "phone", label: "Phone number", description: "Your public number for customer calls and printed invoices.", placeholder: "+234 801 234 5678", hint: "Spaces, brackets and hyphens are welcome. Include the country code for numbers outside Nigeria.", type: "tel", autoComplete: "tel" },
  { name: "email", label: "Contact email", description: "The public inbox your customers can write to.", placeholder: "hello@vichellinsnation.com", hint: "Use a complete address, like hello@example.com.", type: "email", autoComplete: "email" },
] as const;

export function StoreContactForm(initial: ContactFields) {
  const [saved, setSaved] = useState(initial);
  const { state, onSubmit: save, pending } = useServerAction(async (previous, form) => {
    const result = await updateStoreContact(previous, form);
    if (result?.ok) {
      setSaved({
        whatsapp: String(form.get("whatsapp") ?? ""),
        phone: String(form.get("phone") ?? ""),
        email: String(form.get("email") ?? ""),
      });
    }
    return result;
  });
  const [values, setValues] = useState(initial);
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [submitted, setSubmitted] = useState<ContactFields | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const { errors } = validateStoreContact(values);
  const dirty = fields.some(({ name }) => values[name] !== saved[name]);
  const showingResult = submitted && fields.every(({ name }) => values[name] === submitted[name]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    setTouched({ whatsapp: true, phone: true, email: true });
    const invalid = fields.find(({ name }) => errors[name]);
    if (invalid) {
      event.preventDefault();
      formRef.current?.querySelector<HTMLInputElement>(`[name="${invalid.name}"]`)?.focus();
      return;
    }
    setSubmitted({ ...values });
    save(event);
  }

  return (
    <PendingProvider pending={pending}>
      <form ref={formRef} onSubmit={onSubmit} noValidate aria-busy={pending}>
        <fieldset disabled={pending} className="min-w-0">
          <legend className="sr-only">Store contact details. All fields are required.</legend>
          <div className="divide-y divide-line">
            {fields.map((field) => {
              const error = touched[field.name] ? errors[field.name] : undefined;
              const id = `store-${field.name}`;
              return (
                <div key={field.name} className="grid gap-3 py-6 first:pt-0 @min-[44rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] @min-[44rem]:gap-10">
                  <div>
                    <label htmlFor={id} className="text-sm font-semibold text-foreground">{field.label}</label>
                    <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted">{field.description}</p>
                  </div>
                  <div className="min-w-0">
                    <input
                      id={id}
                      name={field.name}
                      type={field.type}
                      inputMode={field.type === "email" ? "email" : "tel"}
                      autoComplete={field.autoComplete}
                      autoCapitalize="none"
                      spellCheck={false}
                      required
                      maxLength={field.name === "email" ? 120 : 30}
                      value={values[field.name]}
                      onChange={(event) => setValues({ ...values, [field.name]: event.target.value })}
                      onBlur={() => setTouched((previous) => ({ ...previous, [field.name]: true }))}
                      aria-invalid={Boolean(error)}
                      aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
                      className={`${inputClass} !mt-0 aria-invalid:border-danger-700 aria-invalid:focus:border-danger-700 aria-invalid:focus:ring-danger-50`}
                      placeholder={field.placeholder}
                    />
                    <p id={`${id}-hint`} className="mt-2 text-sm leading-relaxed text-muted">{field.hint}</p>
                    {error && <p id={`${id}-error`} aria-live="polite" className="mt-2 text-sm font-medium leading-relaxed text-danger-700">{error}</p>}
                  </div>
                </div>
              );
            })}
          </div>
          {!pending && showingResult && state?.message && <Notice tone={state.ok ? "green" : "red"}>{state.message}</Notice>}
          <div className="flex flex-col gap-4 border-t border-line pt-5 @min-[34rem]:flex-row @min-[34rem]:items-center @min-[34rem]:justify-between">
            <p role="status" className="text-sm text-muted">{pending ? "Saving your contact details…" : dirty ? "You have unsaved changes." : "Changes appear on the next storefront page load."}</p>
            <SubmitButton pendingText="Saving details…">Save contact details</SubmitButton>
          </div>
        </fieldset>
      </form>
    </PendingProvider>
  );
}
