import { Badge, Card, EmptyState, LinkButton, PageHeader, Table, td, th } from "@/components/admin/ui";
import { COMMERCE, requireStaff } from "@/lib/admin/auth";
import { dateOnly } from "@/lib/admin/util";
import { formatPrice } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { lagosToday } from "@/lib/workspace-booking";
import {
  AddMemberForm,
  CancelBookingButton,
  CancelButton,
  ConfirmBookingForm,
  NoShowButton,
  RecordPaymentForm,
  RemoveMemberButton,
} from "./forms";

type Booking = {
  id: string;
  name: string;
  phone: string;
  email: string;
  booking_date: string;
  notes: string;
  created_at: string;
  status: "pending" | "confirmed" | "cancelled" | "no_show";
  total_amount: number;
  deposit_amount: number;
  payment_reference: string;
  checked_in_at: string | null;
  confirmed_at: string | null;
};

export const metadata = { title: "Workspace" };

type Sub = {
  id: string;
  plan: string;
  amount: number;
  payment_method: string;
  start_date: string;
  end_date: string;
  status: "active" | "expired" | "cancelled";
  notes: string;
  created_at: string;
};

type Member = {
  id: string;
  name: string;
  phone: string;
  email: string;
  notes: string;
  created_at: string;
  workspace_subscriptions: Sub[];
};

function BookingRow({ booking }: { booking: Booking }) {
  const date = new Date(`${booking.booking_date}T12:00:00Z`);
  return (
    <tr>
      <td className={td}>
        <span className="font-medium text-marine-900">{booking.name}</span>
        <span className="mt-1 block text-xs text-muted">Ref: {booking.id}</span>
        <Badge tone={booking.checked_in_at ? "green" : booking.status === "confirmed" ? "green" : booking.status === "pending" ? "gold" : "neutral"}>{booking.checked_in_at ? "Checked in" : booking.status === "confirmed" ? "Confirmed" : booking.status === "pending" ? "Awaiting deposit verification" : booking.status.replace("_", " ")}</Badge>
        {booking.notes && <span className="mt-1 block text-xs text-muted">“{booking.notes}”</span>}
      </td>
      <td className={td}>
        <span className="block text-sm text-marine-900">{booking.phone || <span className="text-muted">—</span>}</span>
        {booking.email && <span className="block text-xs text-muted">{booking.email}</span>}
      </td>
      <td className={td}>{dateOnly.format(date)}</td>
      <td className={td}>
        <p className="mb-2 text-xs text-muted">Total {formatPrice(booking.total_amount)} · Deposit {booking.confirmed_at ? "verified" : "due"} {formatPrice(booking.deposit_amount)} · Balance {booking.checked_in_at ? "paid" : "due"} {formatPrice(booking.total_amount-booking.deposit_amount)}</p>
        {booking.payment_reference && <p className="mb-3 break-words text-xs">Transfer reference: {booking.payment_reference}</p>}
        {booking.status === "pending" ? <ConfirmBookingForm id={booking.id} defaultAmount={booking.deposit_amount} /> : booking.status === "confirmed" && !booking.checked_in_at ? booking.booking_date === lagosToday() ? <ConfirmBookingForm id={booking.id} defaultAmount={booking.total_amount-booking.deposit_amount} checkIn /> : <p className="text-xs text-muted">Check-in opens on the visit date.</p> : null}
      </td>
      <td className={`${td} text-right`}>
        <div className="flex flex-wrap justify-end gap-2">
          {!booking.checked_in_at && ["pending","confirmed"].includes(booking.status) && <>
            <CancelBookingButton id={booking.id} name={booking.name} />
            {booking.booking_date <= lagosToday() && <NoShowButton id={booking.id} name={booking.name} />}
          </>}
        </div>
      </td>
    </tr>
  );
}

function BookingsTable({ bookings }: { bookings: Booking[] }) {
  return (
    <Table>
      <thead className="border-b border-line">
        <tr>
          <th className={th}>Guest</th>
          <th className={th}>Contact</th>
          <th className={th}>Visit date</th>
          <th className={th}>Payments & arrival</th>
          <th className={`${th} text-right`}>Other actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {bookings.map((b) => <BookingRow key={b.id} booking={b} />)}
      </tbody>
    </Table>
  );
}

function statusOf(sub: Sub | undefined, today: string): { label: string; tone: "green" | "gold" | "red" | "neutral"; detail: string } {
  if (!sub) return { label: "No subscription", tone: "neutral", detail: "Record a payment to activate." };
  if (sub.status === "cancelled") return { label: "Cancelled", tone: "red", detail: `Was ${sub.plan}` };
  if (sub.end_date < today) return { label: "Expired", tone: "red", detail: `Ended ${dateOnly.format(new Date(sub.end_date))}` };
  const daysLeft = Math.ceil((new Date(sub.end_date).getTime() - new Date(today).getTime()) / 86400000);
  if (daysLeft <= 3) return { label: `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`, tone: "gold", detail: `${sub.plan} · ends ${dateOnly.format(new Date(sub.end_date))}` };
  return { label: "Active", tone: "green", detail: `${sub.plan} · ends ${dateOnly.format(new Date(sub.end_date))}` };
}

export default async function WorkspacePage() {
  await requireStaff(COMMERCE);
  const supabase = await createClient();
  const today = lagosToday();

  const [{ data: memberRows, error: memberError }, { data: bookingRows, error: bookingError }] = await Promise.all([
    supabase
      .from("workspace_members")
      .select("id, name, phone, email, notes, created_at, workspace_subscriptions(id, plan, amount, payment_method, start_date, end_date, status, notes, created_at)")
      .order("created_at", { ascending: false }),
    supabase
      .from("workspace_bookings")
      .select("id, name, phone, email, booking_date, notes, created_at, status, total_amount, deposit_amount, payment_reference, checked_in_at, confirmed_at")
      .order("booking_date", { ascending: false })
      .order("created_at")
      .limit(1000),
  ]);

  if (memberError || bookingError) throw new Error("Couldn't load workspace data. Check that migration 0012 has been applied.");
  const members = (memberRows ?? []) as unknown as Member[];
  const bookings = ((bookingRows ?? []) as Booking[]).sort((a,b) => a.booking_date.localeCompare(b.booking_date) || a.created_at.localeCompare(b.created_at));
  const openBookings = bookings.filter((b) => ["pending","confirmed"].includes(b.status) && !b.checked_in_at);
  const bookingsToday = openBookings.filter((b) => b.booking_date === today);
  const bookingsUpcoming = openBookings.filter((b) => b.booking_date > today);
  const overdue = openBookings.filter((b) => b.booking_date < today);
  const history = bookings.filter((b) => !openBookings.includes(b)).slice(-50).reverse();

  for (const m of members) {
    m.workspace_subscriptions.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  }

  const latest = members.map((m) => ({ member: m, current: m.workspace_subscriptions[0] }));
  const active = latest.filter((r) => r.current && r.current.status === "active" && r.current.end_date >= today).length;
  const expiring = latest.filter((r) => {
    if (!r.current || r.current.status !== "active" || r.current.end_date < today) return false;
    const daysLeft = Math.ceil((new Date(r.current.end_date).getTime() - new Date(today).getTime()) / 86400000);
    return daysLeft <= 3;
  }).length;

  return (
    <>
      <PageHeader
        title="Workspace"
        description="Verify online deposits, then collect balances and check guests in. Walk-in payments are recorded below."
          actions={<LinkButton href="/admin/pages/workspace" icon="homepage">Edit workspace page</LinkButton>}
      />

      <div className="mb-6 grid gap-3 text-sm @min-[42rem]:grid-cols-4">
        <div className="rounded-xl bg-white p-4 ring-1 ring-line">
          <p className="text-xs uppercase tracking-wide text-muted">Bookings today</p>
          <p className="mt-1 text-2xl font-semibold text-marine-900">{bookingsToday.length}</p>
        </div>
        <div className="rounded-xl bg-white p-4 ring-1 ring-line">
          <p className="text-xs uppercase tracking-wide text-muted">Total members</p>
          <p className="mt-1 text-2xl font-semibold text-marine-900">{members.length}</p>
        </div>
        <div className="rounded-xl bg-white p-4 ring-1 ring-line">
          <p className="text-xs uppercase tracking-wide text-muted">Active now</p>
          <p className="mt-1 text-2xl font-semibold text-marine-900">{active}</p>
        </div>
        <div className="rounded-xl bg-white p-4 ring-1 ring-line">
          <p className="text-xs uppercase tracking-wide text-muted">Expiring in 3 days</p>
          <p className="mt-1 text-2xl font-semibold text-marine-900">{expiring}</p>
        </div>
      </div>

      <div className="space-y-6">
        <Card
          title={`Today's bookings${bookingsToday.length ? ` (${bookingsToday.length})` : ""}`}
          description="Only confirmed deposits reserve a spot. Collect the remaining balance and check the guest in when they arrive."
        >
          {bookingsToday.length === 0 ? (
            <p className="text-sm text-muted">No bookings for today yet.</p>
          ) : (
            <BookingsTable bookings={bookingsToday} />
          )}
        </Card>

        {bookingsUpcoming.length > 0 && (
          <Card title={`Upcoming bookings (${bookingsUpcoming.length})`} description="Verify deposits now. Check guests in on their visit date.">
            <BookingsTable bookings={bookingsUpcoming} />
          </Card>
        )}

        {overdue.length > 0 && <Card title={`Past dates needing action (${overdue.length})`} description="Mark missed visits as no-shows or cancel them. Deposit records are kept."><BookingsTable bookings={overdue} /></Card>}
        {history.length > 0 && <Card title="Recent booking history" description="Checked-in, cancelled and no-show bookings."><BookingsTable bookings={history} /></Card>}

        <Card title="Add a walk-in guest" description="Capture the person first; record their payment next.">
          <AddMemberForm />
        </Card>

        <Card title="Record a payment" description="Links the payment to a guest and sets the subscription window.">
          {members.length === 0
            ? <p className="text-sm text-muted">Add a guest first, then come back here to record their payment.</p>
            : <RecordPaymentForm members={members.map((m) => ({ id: m.id, name: m.name }))} />}
        </Card>

        {latest.length === 0 ? (
          <EmptyState title="No members yet" body="Guests you add will show up here with their subscription status." />
        ) : (
          <Table>
            <thead className="border-b border-line">
              <tr>
                <th className={th}>Member</th>
                <th className={th}>Contact</th>
                <th className={th}>Current plan</th>
                <th className={th}>Status</th>
                <th className={th}>History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {latest.map(({ member, current }) => {
                const s = statusOf(current, today);
                return (
                  <tr key={member.id}>
                    <td className={td}>
                      <span className="font-semibold text-marine-900">{member.name}</span>
                      <span className="block text-xs text-muted">Joined {dateOnly.format(new Date(member.created_at))}</span>
                    </td>
                    <td className={td}>
                      <span className="block">{member.phone || <span className="text-muted">—</span>}</span>
                      <span className="block text-xs text-muted">{member.email}</span>
                    </td>
                    <td className={td}>
                      {current ? (
                        <>
                          <span className="font-medium">{current.plan}</span>
                          <span className="block text-xs text-muted">{formatPrice(current.amount)} · {current.payment_method}</span>
                        </>
                      ) : <span className="text-muted">—</span>}
                    </td>
                    <td className={td}>
                      <Badge tone={s.tone}>{s.label}</Badge>
                      <span className="mt-1 block text-xs text-muted">{s.detail}</span>
                    </td>
                    <td className={td}>
                      <details>
                        <summary className="cursor-pointer text-sm text-marine-700 underline">
                          {member.workspace_subscriptions.length} payment{member.workspace_subscriptions.length === 1 ? "" : "s"}
                        </summary>
                        <div className="mt-3 space-y-2">
                          {member.workspace_subscriptions.map((sub) => (
                            <div key={sub.id} className="rounded-lg bg-surface/60 p-2 text-xs">
                              <div className="flex justify-between gap-2">
                                <span className="font-medium">{sub.plan}</span>
                                <span>{formatPrice(sub.amount)}</span>
                              </div>
                              <div className="text-muted">
                                {dateOnly.format(new Date(sub.start_date))} → {dateOnly.format(new Date(sub.end_date))} · {sub.payment_method} · {sub.status}
                              </div>
                              {sub.notes && <div className="mt-1 text-muted">{sub.notes}</div>}
                            </div>
                          ))}
                          <div className="flex flex-wrap gap-2 pt-2">
                            {current && current.status === "active" && current.end_date >= today && (
                              <CancelButton id={current.id} memberName={member.name} />
                            )}
                            <RemoveMemberButton id={member.id} name={member.name} />
                          </div>
                        </div>
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </div>
    </>
  );
}
