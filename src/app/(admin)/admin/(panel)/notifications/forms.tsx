"use client";
import { ActionForm, SubmitButton } from "@/components/admin/forms";
import { markRead, retryMessages } from "./actions";

export function NotificationActions() {
  return <div className="mb-6 flex flex-wrap gap-3">
    <ActionForm action={markRead}><SubmitButton variant="secondary">Mark shared inbox as read</SubmitButton></ActionForm>
    <ActionForm action={retryMessages}><SubmitButton>Process WhatsApp queue</SubmitButton></ActionForm>
  </div>;
}
