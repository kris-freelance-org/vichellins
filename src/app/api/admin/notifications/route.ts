import { getStaff } from "@/lib/admin/auth";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const staff = await getStaff();
  if (!staff || !["owner", "staff"].includes(staff.role) || staff.mustChangePassword) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const db = await createClient();
  const { count, error } = await db.from("admin_notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (error) return Response.json({ error: "Couldn't load notifications" }, { status: 503 });
  return Response.json({ count: count ?? 0 }, { headers: { "Cache-Control": "private, no-store" } });
}
