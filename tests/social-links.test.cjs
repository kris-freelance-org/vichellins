/* eslint-disable @typescript-eslint/no-require-imports -- Use the project's installed compiler for the shared validator. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { validSocialUrl } = require("../src/lib/social-links.ts");
test("social links allow blank fields and HTTPS profiles on their platform", () => {
  for (const platform of ["instagram", "facebook", "tiktok", "x"]) assert(validSocialUrl("", platform));
  assert(validSocialUrl("https://www.instagram.com/vichellins/", "instagram"));
  assert(validSocialUrl("https://tiktok.com/@vichellins", "tiktok"));
  assert(validSocialUrl("https://www.facebook.com/vichellins", "facebook"));
  assert(validSocialUrl("https://x.com/vichellins", "x"));
  assert(validSocialUrl("https://twitter.com/vichellins", "x"));
});
test("social links reject script URLs, credentials, unrelated platforms and deceptive hosts", () => {
  for (const url of ["javascript:alert(1)", "http://instagram.com/vichellins", "https://instagram.com.evil.test/me", "https://evilinstagram.com/me", "https://instagram.com@evil.test/me", "https://user:password@instagram.com/me", "https://facebook.com/me", "not a url"]) assert.equal(validSocialUrl(url, "instagram"), false, url);
});
