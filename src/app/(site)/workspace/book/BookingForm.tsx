"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { createBooking } from "./actions";
import { formatPrice } from "@/lib/format";

const input =
  "mt-1.5 h-12 w-full rounded-xl border border-line bg-white px-4 text-base sm:text-sm text-marine-900 focus:border-marine-700 focus:outline-none";

export function BookingForm({ total, percent, deposit, bank, today }: { total: number; percent: number; deposit: number; bank: { bank_name: string; account_name: string; account_number: string }; today: string }) {
  const [date, setDate] = useState(today);

  return (
    <ActionForm action={createBooking} className="grid gap-5">
      <input type="hidden" name="quoted_total" value={total} />
      <input type="hidden" name="quoted_percent" value={percent} />
      <div>
        <label htmlFor="book-name" className="text-sm font-medium text-marine-900">Full name</label>
        <input id="book-name" name="name" required maxLength={120} autoComplete="name" className={input} />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="book-phone" className="text-sm font-medium text-marine-900">Phone number</label>
          <input id="book-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="08012345678" className={input} />
        </div>
        <div>
          <label htmlFor="book-email" className="text-sm font-medium text-marine-900">Email <span className="font-normal text-muted">(optional)</span></label>
          <input id="book-email" name="email" type="email" autoComplete="email" className={input} />
        </div>
      </div>
      <div>
        <label htmlFor="book-date" className="text-sm font-medium text-marine-900">Visit date</label>
        <input
          id="book-date"
          name="booking_date"
          type="date"
          required
          min={today}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={input}
        />
        <p className="mt-1.5 text-xs text-muted">Pick the day you&apos;d like to come in.</p>
      </div>
      <div>
        <label htmlFor="book-notes" className="text-sm font-medium text-marine-900">Anything we should know? <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="book-notes" name="notes" rows={3} maxLength={500} className={`${input} h-auto py-3`} />
      </div>
      <section className="rounded-2xl bg-surface p-5" aria-labelledby="deposit-title">
        <h2 id="deposit-title" className="font-semibold text-marine-900">Pay {formatPrice(deposit)} to confirm your day</h2>
        <p className="mt-2 text-sm text-muted">That&apos;s a {percent}% deposit. Your balance of {formatPrice(total - deposit)} is due when you arrive.</p>
        {bank.bank_name && bank.account_name && bank.account_number ? <dl className="mt-4 space-y-2 text-sm">
          <div><dt className="text-muted">Bank</dt><dd className="font-medium">{bank.bank_name}</dd></div>
          <div><dt className="text-muted">Account name</dt><dd className="font-medium">{bank.account_name}</dd></div>
          <div><dt className="text-muted">Account number</dt><dd className="text-lg font-semibold tracking-wide">{bank.account_number}</dd></div>
        </dl> : <p className="mt-4 text-sm text-marine-900">Contact us on WhatsApp using the link below for the transfer account before submitting.</p>}
        <p className="mt-4 text-xs leading-relaxed text-muted">Your spot is reserved only after staff verify your deposit. Save your transfer receipt until the booking is confirmed.</p>
      </section>
      <div>
        <label htmlFor="book-reference" className="text-sm font-medium text-marine-900">Transfer reference or sender name</label>
        <input id="book-reference" name="payment_reference" required minLength={3} maxLength={120} className={input} />
      </div>
      <label className="flex items-start gap-3 text-sm text-marine-900"><input type="checkbox" name="payment_sent" required className="mt-1 h-4 w-4 shrink-0" /> I have transferred the {formatPrice(deposit)} deposit.</label>
      <label className="flex items-start gap-3 text-sm text-muted"><input type="checkbox" name="whatsapp_opt_in" className="mt-1 h-4 w-4 shrink-0" /> Send my booking confirmation and details to this phone number on WhatsApp.</label>
      <div className="pt-2 [&>button]:w-full">
        <SubmitButton pendingText="Submitting…">Submit deposit for verification</SubmitButton>
      </div>
      <p className="text-center text-xs text-muted">Staff will verify your transfer before confirming your booking.</p>
    </ActionForm>
  );
}
