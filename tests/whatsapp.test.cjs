/* eslint-disable @typescript-eslint/no-require-imports -- Load the server module with an isolated mocked API and database. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { Module } = require("node:module");
const ts = require("typescript");

test("WhatsApp worker preserves queue state and distinguishes API acceptance from failure", async (t) => {
  const savedEnv = { ...process.env };
  const savedFetch = global.fetch;
  const updates = [];
  let claims = 0;
  const messages = [{ id: "message-1", recipient: "2348012345678", template_kind: "booking_confirmed", parameters: ["Ada", "booking-id", "2026-12-10", "2500", "2500"] }];
  const client = { rpc: async () => { claims++; return { data: messages }; }, from: () => ({ update: value => ({ eq: async (_key, id) => { updates.push({ id, ...value }); return { error: null }; } }) }) };
  const loaded = new Module("whatsapp-worker-test");
  loaded.require = name => {
    if (name === "server-only") return {};
    if (name === "./supabase/service") return { createServiceClient: () => client };
    throw new Error(`Unexpected dependency: ${name}`);
  };
  loaded._compile(ts.transpileModule(readFileSync("src/lib/whatsapp.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, "whatsapp-worker-test.cjs");
  const worker = loaded.exports;
  try {
    await t.test("missing credentials leave messages queued without claiming", async () => {
      delete process.env.WHATSAPP_ACCESS_TOKEN;
      assert.deepEqual(await worker.dispatchWhatsApp(), { configured: false, accepted: 0, failed: 0 });
      assert.equal(claims, 0);
    });
    Object.assign(process.env, { WHATSAPP_ACCESS_TOKEN: "fake-test-token", WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_API_VERSION: "v27.0", WHATSAPP_BOOKING_TEMPLATE: "booking_confirmed", WHATSAPP_ADMIN_TEMPLATE: "admin_alert", SUPABASE_SERVICE_ROLE_KEY: "fake-test-key" });
    await t.test("approved-template request uses the booking details in order", async () => {
      global.fetch = async (url, options) => {
        assert.equal(url, "https://graph.facebook.com/v27.0/123/messages");
        const body = JSON.parse(options.body);
        assert.equal(body.to, "2348012345678");
        assert.equal(body.type, "template");
        assert.equal(body.template.name, "booking_confirmed");
        assert.deepEqual(body.template.components[0].parameters.map(p => p.text), messages[0].parameters);
        return { ok: true, json: async () => ({ messages: [{ id: "wamid.accepted" }] }) };
      };
      assert.equal((await worker.dispatchWhatsApp()).accepted, 1);
      assert.equal(updates.at(-1).status, "accepted");
      assert.equal(updates.at(-1).provider_id, "wamid.accepted");
    });
    await t.test("provider errors remain retryable without storing raw private responses", async () => {
      global.fetch = async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 132001, message: "private provider details" } }) });
      assert.equal((await worker.dispatchWhatsApp()).failed, 1);
      assert.equal(updates.at(-1).status, "failed");
      assert.match(updates.at(-1).last_error, /132001/);
      assert(!updates.at(-1).last_error.includes("private provider details"));
    });
    await t.test("network failure does not escape into booking confirmation actions", async () => {
      global.fetch = async () => { throw new Error("Network unavailable"); };
      await assert.doesNotReject(worker.tryDispatchWhatsApp());
      assert.equal(updates.at(-1).status, "failed");
    });
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
    Object.assign(process.env, savedEnv);
    global.fetch = savedFetch;
  }
});
