import Link from "next/link";
import { PageHeader, Card, Badge } from "@/components/admin/ui";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";
import { NotificationActions } from "./forms";

export const metadata = { title: "Notifications" };
export default async function NotificationsPage() {
  await requireStaff(COMMERCE);
  const db = await createClient();
  const [inbox, outbox] = await Promise.all([
    db.from("admin_notifications").select("id,title,body,href,created_at,read_at").order("created_at", { ascending: false }).limit(100),
    db.from("whatsapp_outbox").select("id,template_kind,recipient,status,attempts,last_error,created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  if (inbox.error || outbox.error) throw new Error("Couldn't load notifications. Apply migration 0012 and try again.");
  return <>
    <PageHeader title="Notifications" description="A shared inbox for workspace bookings, arrivals and order updates. New alerts refresh every 30 seconds in the top bar." />
    <NotificationActions />
    <div className="space-y-6">
      <Card title="Latest notifications" description="Marking these as read updates the shared inbox for all staff.">
        {inbox.data.length === 0 ? <p className="text-sm text-muted">New booking and order activity will appear here.</p> : <ul className="divide-y divide-line">{inbox.data.map((n) => <li key={n.id} className="py-4">
          <Link href={n.href} className="font-semibold text-marine-700 underline-offset-4 hover:underline">{n.title}</Link> {!n.read_at && <Badge tone="gold">Unread</Badge>}
          <p className="mt-2 break-words text-sm text-muted">{n.body}</p><p className="mt-2 text-xs text-muted">{new Date(n.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}</p>
        </li>)}</ul>}
      </Card>
      <Card title="WhatsApp message status" description="Accepted means the API accepted the message; handset delivery is not yet tracked. Queued messages wait until sending is configured. Failed messages retry up to five times.">
        <p className="mb-4 text-sm text-muted"><Link href="/admin/settings" className="text-marine-700 underline">Manage recipient and setup</Link></p>
        {outbox.data.length === 0 ? <p className="text-sm text-muted">Messages appear when a guest opts in and their deposit is verified, or admin WhatsApp alerts are enabled.</p> : <ul className="divide-y divide-line">{outbox.data.map((m) => <li key={m.id} className="py-4 text-sm">
          <span className="font-semibold">{m.template_kind === "booking_confirmed" ? "Customer booking confirmation" : "Admin alert"}</span> <Badge tone={m.status === "accepted" ? "green" : m.status === "failed" ? "red" : "gold"}>{m.status}</Badge>
          <p className="mt-2 text-muted">+{m.recipient} · {m.attempts}/5 attempts</p>{m.last_error && <p className="mt-2 text-red-700">{m.last_error}</p>}
        </li>)}</ul>}
      </Card>
    </div>
  </>;
}
