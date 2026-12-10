import "server-only";
import { createServiceClient } from "./supabase/service";

export function whatsappConfigured() {
  return Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_BOOKING_TEMPLATE && process.env.WHATSAPP_ADMIN_TEMPLATE && process.env.WHATSAPP_API_VERSION && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** API acceptance is recorded separately from actual handset delivery. */
export async function dispatchWhatsApp() {
  if (!whatsappConfigured()) return { configured: false, accepted: 0, failed: 0 };
  const db = createServiceClient();
  const { data: messages, error } = await db.rpc("claim_whatsapp_messages");
  if (error) throw new Error("Couldn't claim WhatsApp notifications.");
  let accepted = 0;
  let failed = 0;
  await Promise.all((messages ?? []).map(async (message: { id: string; recipient: string; template_kind: string; parameters: string[] }) => {
    try {
      const response = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
        method: "POST", signal: AbortSignal.timeout(10000),
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: message.recipient, type: "template", template: {
          name: message.template_kind === "booking_confirmed" ? process.env.WHATSAPP_BOOKING_TEMPLATE : process.env.WHATSAPP_ADMIN_TEMPLATE,
          language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en" },
          components: [{ type: "body", parameters: message.parameters.map((value) => ({ type: "text", text: String(value) })) }],
        } }),
      });
      const result = await response.json();
      if (!response.ok || !result.messages?.[0]?.id) {
        // Store only the provider code; raw responses can contain private data.
        throw new Error(`WhatsApp API rejected message (${result.error?.code ?? response.status}). Check credentials and template approval.`);
      }
      const saved = await db.from("whatsapp_outbox").update({ status: "accepted", provider_id: result.messages[0].id, last_error: null, updated_at: new Date().toISOString() }).eq("id", message.id);
      if (saved.error) throw new Error("API accepted message but saving its status failed.");
      accepted++;
    } catch (error) {
      failed++;
      await db.from("whatsapp_outbox").update({ status: "failed", last_error: error instanceof Error ? error.message : "Sending failed", updated_at: new Date().toISOString() }).eq("id", message.id);
    }
  }));
  return { configured: true, accepted, failed };
}

export async function tryDispatchWhatsApp() {
  try { await dispatchWhatsApp(); } catch { /* Durable queue stays available for the worker. */ }
}
