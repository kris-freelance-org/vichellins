import { timingSafeEqual } from "node:crypto";
import { dispatchWhatsApp } from "@/lib/whatsapp";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (!secret || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try { return Response.json(await dispatchWhatsApp(), { headers: { "Cache-Control": "no-store" } }); }
  catch { return Response.json({ error: "Couldn't process message queue" }, { status: 503 }); }
}
