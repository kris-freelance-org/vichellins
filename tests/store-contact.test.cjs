/* eslint-disable @typescript-eslint/no-require-imports -- Compile the shared validator with the existing TypeScript compiler. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");

require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
};
const { normalizeContactNumber, validateStoreContact } = require("../src/lib/store-contact-validation.ts");
const valid = { whatsapp: "0801 234 5678", phone: "+234 (801) 234-5678", email: "hello@example.com" };

test("Nigerian local and international formats produce the same WhatsApp destination", () => {
  for (const input of ["08012345678", "0801 234 5678", "+234 (801) 234-5678", "2348012345678"]) {
    assert.equal(normalizeContactNumber(input), "2348012345678", input);
  }
  assert.equal(normalizeContactNumber("+44 7700 900123"), "447700900123");
});

test("letters, misplaced symbols, incorrect lengths and invalid Nigerian prefixes are rejected", () => {
  for (const input of ["call08012345678", "08012345678abc", "++2348012345678", "234+8012345678", "0801.234.5678", "(08012345678", "08012345678)", "0801  234 5678", "0801", "080123456789", "234801234567", "+08012345678", "01234567890", "00000000000", "1234567890123456"]) {
    assert.equal(normalizeContactNumber(input), null, input);
    assert(validateStoreContact({ ...valid, whatsapp: input }).errors.whatsapp, input);
    assert(validateStoreContact({ ...valid, phone: input }).errors.phone, input);
  }
});

test("all contact fields are required", () => {
  assert.deepEqual(Object.keys(validateStoreContact({ whatsapp: " ", phone: "", email: "" }).errors), ["whatsapp", "phone", "email"]);
});

test("malformed email addresses are rejected", () => {
  for (const email of ["hello", "hello@", "hello@example", "hello@@example.com", "hello world@example.com", "hello..there@example.com", ".hello@example.com", "hello@-example.com", `${"a".repeat(110)}@example.com`]) {
    assert(validateStoreContact({ ...valid, email }).errors.email, email);
  }
});

test("saving trims values, preserves phone formatting and normalizes WhatsApp", () => {
  const result = validateStoreContact({ ...valid, email: " hello+sales@example.com ", phone: " +234 (801) 234-5678 " });
  assert.deepEqual(result.errors, {});
  assert.deepEqual(result.data, { whatsapp: "2348012345678", phone: "+234 (801) 234-5678", email: "hello+sales@example.com" });
});
