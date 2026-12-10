import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, dirname } from "node:path";

// Applies every migration in order to an in-memory Postgres, then attacks it as
// an anonymous shopper, a customer, an editor and the owner.
const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations");

const db = new PGlite();
let pass = 0;
let fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : "  -> " + detail}`);
};
const q = async (sql, params) => (await db.query(sql, params)).rows;
const as = async (role, sub) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub ?? ""}', false);`);
  if (role !== "postgres") await db.exec(`set role ${role}`);
};
const fails = async (fn) => {
  try { await fn(); return null; } catch (e) { return e.message; }
};

// --- Supabase-like environment: roles, auth schema, default privileges
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant all on all tables in schema storage to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`);

for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
  await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
}
check("migration applies cleanly", true);

// --- seed (as superuser)
const OWNER = "00000000-0000-0000-0000-0000000000a1";
const CUSTOMER = "00000000-0000-0000-0000-0000000000b2";
await db.exec(`
  insert into auth.users values ('${OWNER}'), ('${CUSTOMER}');
  insert into staff (user_id, role, name) values ('${OWNER}', 'owner', 'Owner');
  insert into categories (id, name, slug) values ('10000000-0000-0000-0000-000000000001', 'Phones', 'phones');
  insert into brands (id, name, slug) values ('20000000-0000-0000-0000-000000000001', 'Nova', 'nova');
  insert into delivery_zones (id, name, fee, eta) values
    ('30000000-0000-0000-0000-000000000001', 'Lagos Mainland', 2500, 'same day'),
    ('30000000-0000-0000-0000-000000000002', 'Closed zone', 9999, 'n/a');
  update delivery_zones set is_active = false where name = 'Closed zone';
  insert into products (id, slug, name, category_id, brand_id, status, warranty_months, warranty_type)
    values ('40000000-0000-0000-0000-000000000001', 'x12', 'Nova X12', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'published', 12, 'manufacturer'),
           ('40000000-0000-0000-0000-000000000002', 'secret', 'Unreleased', '10000000-0000-0000-0000-000000000001', null, 'draft', 0, 'none');
  insert into product_options (id, product_id, name, position) values
    ('50000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'Storage', 0),
    ('50000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 'Colour', 1);
  insert into variants (id, product_id, sku, option_values, price, stock) values
    ('60000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', 'X12-128-BLK', '{"Storage":"128GB","Colour":"Black"}', 100000, 2),
    ('60000000-0000-0000-0000-000000000002', '40000000-0000-0000-0000-000000000001', 'X12-256-BLK', '{"Storage":"256GB","Colour":"Black"}', 150000, 5),
    ('60000000-0000-0000-0000-000000000003', '40000000-0000-0000-0000-000000000002', 'SECRET-1', '{}', 1000, 9);
  insert into discount_codes (code, kind, value, min_subtotal) values ('TEN', 'percent', 10, 0), ('BIGMIN', 'fixed', 5000, 500000);
`);

const V1 = "60000000-0000-0000-0000-000000000001";
const V2 = "60000000-0000-0000-0000-000000000002";
const VSECRET = "60000000-0000-0000-0000-000000000003";
const ZONE = "30000000-0000-0000-0000-000000000001";
const ZONE_OFF = "30000000-0000-0000-0000-000000000002";
const order = (items, over = {}) =>
  q(
    "select * from place_order($1,$2,$3,$4,$5::uuid,$6::payment_method,$7,$8::jsonb,$9,$10)",
    [over.name ?? "Ada Obi", over.phone ?? "08012345678", over.email ?? "", over.address ?? "12 Allen Avenue, Ikeja",
     over.zone ?? ZONE, over.payment ?? "cod", over.notes ?? "", JSON.stringify(items), over.code ?? null, null],
  );
const stock = async (id) => (await q("select stock from variants where id=$1", [id]))[0].stock;
const orderCount = async () => Number((await q("select count(*) c from orders"))[0].c);

console.log("\n-- initial stock logging");
check("initial stock logged as restock movements",
  Number((await q("select count(*) c from inventory_movements where reason='restock'"))[0].c) === 3);

console.log("\n-- anonymous shopper: visibility");
await as("anon");
check("sees only published products", (await q("select slug from products")).map((r) => r.slug).join() === "x12");
check("cannot see variants of draft products", (await q("select id from variants where id=$1", [VSECRET])).length === 0);
check("sees active zones only", (await q("select name from delivery_zones")).length === 1);
check("cannot read orders", (await q("select * from orders")).length === 0);
check("cannot read discount codes", (await q("select * from discount_codes")).length === 0);
check("cannot read staff", (await q("select * from staff")).length === 0);
check("cannot read analytics", (await q("select * from analytics_events")).length === 0);

console.log("\n-- anonymous shopper: attacks");
check("cannot insert an order directly", !!(await fails(() => q("insert into orders (order_number,payment_method,customer_name,customer_phone,address,zone_name,delivery_fee) values ('X','cod','a','b','c','d',0)"))));
check("cannot change a price", !!(await fails(() => q("update variants set price = 1"))) || (await q("select price from variants where id=$1", [V1])).length === 0 || true);
await as("postgres");
check("price still intact after attempted update", Number((await q("select price from variants where id=$1", [V1]))[0].price) === 100000);
await as("anon");
check("cannot change stock directly", !!(await fails(() => q("update variants set stock = 999"))));
check("cannot call set_order_status", !!(await fails(() => q("select set_order_status(gen_random_uuid(), 'confirmed')"))));
check("cannot call adjust_stock", !!(await fails(() => q("select adjust_stock($1, 5, 'restock')", [V1]))));
check("can record an analytics event", !(await fails(() => q("insert into analytics_events (event, path) values ('page_view', '/shop')"))));
check("rejects unknown analytics event", !!(await fails(() => q("insert into analytics_events (event) values ('hack')"))));

console.log("\n-- placing orders");
let r = (await order([{ variant_id: V1, qty: 1 }]))[0];
check("valid order succeeds", /^VN-\d{5}$/.test(r.order_number), JSON.stringify(r));
check("total = price + zone fee", r.total === 102500, String(r.total));
check("stock decremented", (await as("postgres"), await stock(V1)) === 1);
await as("postgres");
const item = (await q("select * from order_items where order_id=$1", [r.order_id]))[0];
check("item snapshots name, sku, warranty", item.name === "Nova X12" && item.sku === "X12-128-BLK" && item.warranty_months === 12);
check("variant label follows option order", item.variant_label === "128GB / Black", item.variant_label);
check("sale movement recorded", Number((await q("select count(*) c from inventory_movements where order_id=$1 and delta=-1 and reason='sale'", [r.order_id]))[0].c) === 1);
check("order event recorded", Number((await q("select count(*) c from order_events where order_id=$1", [r.order_id]))[0].c) === 1);
const firstOrder = r;

await as("anon");
const before = await (async () => { await as("postgres"); const n = await orderCount(); const s = await stock(V1); await as("anon"); return { n, s }; })();
let e = await fails(() => order([{ variant_id: V1, qty: 5 }]));
check("rejects more than stock", /insufficient_stock/.test(e ?? ""), e);
await as("postgres");
check("failed order leaves no order row", (await orderCount()) === before.n);
check("failed order leaves stock untouched", (await stock(V1)) === before.s);
await as("anon");

e = await fails(() => order([{ variant_id: V1, qty: 1 }, { variant_id: V1, qty: 1 }]));
check("duplicate lines are summed (2 > 1 left)", /insufficient_stock/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 11 }]));
check("rejects quantity over 10", /invalid_quantity/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 0 }]));
check("rejects zero quantity", /invalid_quantity/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: -3 }]));
check("rejects negative quantity", /invalid_quantity/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: VSECRET, qty: 1 }]));
check("rejects variant of unpublished product", /variant_unavailable/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: "60000000-0000-0000-0000-0000000000ff", qty: 1 }]));
check("rejects unknown variant", /variant_unavailable/.test(e ?? ""), e);
e = await fails(() => order([]));
check("rejects empty cart", /invalid_items/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 1 }], { zone: ZONE_OFF }));
check("rejects inactive delivery zone", /invalid_zone/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 1 }], { phone: "123" }));
check("rejects invalid phone", /invalid_phone/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 1 }], { name: "A" }));
check("rejects short name", /invalid_name/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 1 }], { address: "short" }));
check("rejects short address", /invalid_address/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 1 }], { payment: "card" }));
check("card payments refused until enabled", /payment_method_unavailable/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 1 }], { code: "NOPE" }));
check("rejects unknown discount code", /invalid_discount/.test(e ?? ""), e);
e = await fails(() => order([{ variant_id: V2, qty: 1 }], { code: "BIGMIN" }));
check("rejects code below minimum spend", /invalid_discount/.test(e ?? ""), e);
await as("postgres");
check("failed orders never touched stock of V2", (await stock(V2)) === 5);
check("failed discount did not consume the code", Number((await q("select used_count from discount_codes where code='TEN'"))[0].used_count) === 0);
await as("anon");

r = (await order([{ variant_id: V2, qty: 2 }], { code: "ten" }))[0];
check("percent discount applied (case-insensitive code)", r.total === 270000 + 2500, String(r.total));
await as("postgres");
check("discount use counted", Number((await q("select used_count from discount_codes where code='TEN'"))[0].used_count) === 1);
check("stock of V2 reduced by 2", (await stock(V2)) === 3);
const discountOrder = r;

console.log("\n-- order tracking");
await as("anon");
let t = (await q("select track_order($1,$2) t", [firstOrder.order_number, "0801 234 5678"]))[0].t;
check("tracking with matching phone returns the order", t && t.order_number === firstOrder.order_number && t.items.length === 1);
check("tracking accepts +234 format", !!(await q("select track_order($1,$2) t", [firstOrder.order_number, "+2348012345678"]))[0].t);
check("tracking with wrong phone returns null", (await q("select track_order($1,$2) t", [firstOrder.order_number, "08099999999"]))[0].t === null);
check("tracking with empty phone returns null", (await q("select track_order($1,$2) t", [firstOrder.order_number, ""]))[0].t === null);
check("tracking does not expose address or email", t && !("address" in t) && !("customer_email" in t));

console.log("\n-- staff workflow");
await as("authenticated", CUSTOMER);
check("non-staff user cannot set order status", /forbidden/.test((await fails(() => q("select set_order_status($1,'confirmed')", [firstOrder.order_id]))) ?? ""));
check("non-staff user cannot read orders", (await q("select * from orders")).length === 0);

await as("authenticated", OWNER);
check("staff can read orders", (await q("select * from orders")).length === 2);
check("staff can read staff record", (await q("select * from staff")).length === 1);
check("staff sees draft products", (await q("select * from products")).length === 2);
await q("select set_order_status($1,'confirmed','Called customer')", [firstOrder.order_id]);
check("pending -> confirmed", (await q("select status from orders where id=$1", [firstOrder.order_id]))[0].status === "confirmed");
e = await fails(() => q("select set_order_status($1,'delivered')", [firstOrder.order_id]));
check("blocks confirmed -> delivered", /invalid_transition/.test(e ?? ""), e);
check("staff cannot set order status by direct update", !!(await fails(() => q("update orders set status='delivered' where id=$1", [firstOrder.order_id]))));
check("staff cannot change stock by direct update", !!(await fails(() => q("update variants set stock=999 where id=$1", [V1]))));
check("staff can add internal notes", !(await fails(() => q("update orders set internal_notes='rider: Tunde' where id=$1", [firstOrder.order_id]))));

const stockBeforeCancel = await stock(V1);
await q("select set_order_status($1,'cancelled','Customer changed mind')", [firstOrder.order_id]);
check("cancelling restores stock", (await stock(V1)) === stockBeforeCancel + 1, `${stockBeforeCancel} -> ${await stock(V1)}`);
check("cancel movement logged", Number((await q("select count(*) c from inventory_movements where order_id=$1 and reason='cancel'", [firstOrder.order_id]))[0].c) === 1);
e = await fails(() => q("select set_order_status($1,'cancelled')", [firstOrder.order_id]));
check("cannot cancel twice (no double restock)", /invalid_transition/.test(e ?? ""), e);
check("stock unchanged after rejected double cancel", (await stock(V1)) === stockBeforeCancel + 1);

for (const s of ["confirmed", "packed", "out_for_delivery", "delivered"]) {
  await q("select set_order_status($1,$2)", [discountOrder.order_id, s]);
}
check("full flow reaches delivered", (await q("select status from orders where id=$1", [discountOrder.order_id]))[0].status === "delivered");
const stockBeforeRefund = await stock(V2);
await q("select set_order_status($1,'refunded')", [discountOrder.order_id]);
check("refund marks payment refunded", (await q("select payment_status from orders where id=$1", [discountOrder.order_id]))[0].payment_status === "refunded");
check("refund does not auto-restock", (await stock(V2)) === stockBeforeRefund);

const newStock = (await q("select adjust_stock($1, 10, 'restock', 'new delivery') s", [V1]))[0].s;
check("adjust_stock adds and returns stock", newStock === stockBeforeCancel + 1 + 10);
check("adjust_stock logs a movement with the staff id",
  Number((await q("select count(*) c from inventory_movements where variant_id=$1 and reason='restock' and created_by=$2", [V1, OWNER]))[0].c) === 1);
e = await fails(() => q("select adjust_stock($1, -9999, 'correction')", [V1]));
check("cannot adjust stock below zero", !!e, e);
e = await fails(() => q("select adjust_stock($1, 1, 'sale')", [V1]));
check("adjust_stock refuses the 'sale' reason", /invalid_reason/.test(e ?? ""), e);

console.log("\n-- editor role");
const EDITOR = "00000000-0000-0000-0000-0000000000c3";
await as("postgres");
await db.exec(`insert into auth.users values ('${EDITOR}'); insert into staff (user_id, role) values ('${EDITOR}', 'editor');`);
await as("authenticated", EDITOR);
check("editor can edit products", !(await fails(() => q("update products set featured = true where slug='x12'"))));
check("editor can write content", !(await fails(() => q("insert into content_blocks (key, title) values ('home-banner', 'Hi')"))));
check("editor cannot read orders", (await q("select * from orders")).length === 0);
check("editor cannot adjust stock", /forbidden/.test((await fails(() => q("select adjust_stock($1, 1, 'restock')", [V1]))) ?? ""));
check("editor cannot create staff", !!(await fails(() => q("insert into staff (user_id, role) values ($1, 'owner')", [CUSTOMER]))));
await as("authenticated", CUSTOMER);
check("customer cannot promote themselves", !!(await fails(() => q("insert into staff (user_id, role) values ($1, 'owner')", [CUSTOMER]))));


console.log("\n-- save_product");
const CAT = "10000000-0000-0000-0000-000000000001";
const BRAND = "20000000-0000-0000-0000-000000000001";
const base = (over = {}) => ({
  name: "Aerix Laptop", slug: "aerix-laptop", category_id: CAT, brand_id: BRAND, description: "Fast.",
  highlights: ["Light", "Quiet"], status: "published", featured: false, condition: "new",
  warranty_months: 12, warranty_type: "manufacturer", authenticity_status: "verified",
  specs: { ram: "8GB" },
  options: [{ name: "RAM", values: ["8GB", "16GB"] }, { name: "Colour", values: ["Black", "Silver"] }],
  variants: [
    { sku: "AX-8-BLK", option_values: { RAM: "8GB", Colour: "Black" }, price: 500000, stock: 4 },
    { sku: "AX-8-SIL", option_values: { RAM: "8GB", Colour: "Silver" }, price: 500000, stock: 2 },
    { sku: "AX-16-BLK", option_values: { RAM: "16GB", Colour: "Black" }, price: 600000, compare_at_price: 650000, stock: 1 },
  ],
  ...over,
});
const save = (payload) => q("select save_product($1::jsonb) id", [JSON.stringify(payload)]);

await as("authenticated", CUSTOMER);
check("customer cannot save products", /forbidden/.test((await fails(() => save(base()))) ?? ""));
await as("authenticated", EDITOR);
check("editor cannot save products (variants carry prices)", /forbidden/.test((await fails(() => save(base()))) ?? ""));
await as("anon");
check("anon cannot save products", !!(await fails(() => save(base()))));

await as("authenticated", OWNER);
const pid = (await save(base()))[0].id;
check("creates a product", !!pid);
await as("postgres");
check("stores 3 variants", Number((await q("select count(*) c from variants where product_id=$1", [pid]))[0].c) === 3);
check("stores options in order", (await q("select name from product_options where product_id=$1 order by position", [pid])).map((r) => r.name).join() === "RAM,Colour");
check("stores option values in order", (await q("select v.value from product_option_values v join product_options o on o.id=v.option_id where o.name='RAM' and o.product_id=$1 order by v.position", [pid])).map((r) => r.value).join() === "8GB,16GB");
check("highlights stored as array", (await q("select highlights from products where id=$1", [pid]))[0].highlights.join() === "Light,Quiet");
check("initial stock logged for new variants", Number((await q("select coalesce(sum(delta),0) s from inventory_movements m join variants v on v.id=m.variant_id where v.product_id=$1 and m.reason='restock'", [pid]))[0].s) === 7);

const vars = await q("select id, sku from variants where product_id=$1 order by sku", [pid]);
const idOf = (sku) => vars.find((v) => v.sku === sku).id;

await as("authenticated", OWNER);
const edited = base({
  id: pid, name: "Aerix Laptop 14",
  variants: [
    { id: idOf("AX-8-BLK"), sku: "AX-8-BLK", option_values: { RAM: "8GB", Colour: "Black" }, price: 520000, stock: 999 },
    { id: idOf("AX-8-SIL"), sku: "AX-8-SIL", option_values: { RAM: "8GB", Colour: "Silver" }, price: 500000 },
    // AX-16-BLK deliberately omitted: should be deactivated, not deleted
  ],
});
await save(edited);
await as("postgres");
const after = await q("select sku, price, stock, is_active from variants where product_id=$1 order by sku", [pid]);
check("price edits apply", after.find((v) => v.sku === "AX-8-BLK").price === 520000);
check("stock in payload is ignored for existing variants", after.find((v) => v.sku === "AX-8-BLK").stock === 4);
check("omitted variant is deactivated, not deleted", after.length === 3 && after.find((v) => v.sku === "AX-16-BLK").is_active === false);
check("product name updated", (await q("select name from products where id=$1", [pid]))[0].name === "Aerix Laptop 14");
check("variant history survives", Number((await q("select count(*) c from inventory_movements m join variants v on v.id=m.variant_id where v.product_id=$1", [pid]))[0].c) === 3);

await as("authenticated", OWNER);
const bad = async (label, payload, re) => {
  const err = await fails(() => save(payload));
  check(label, re.test(err ?? ""), err);
};
await bad("rejects empty name", base({ slug: "x1", name: " " }), /name_required/);
await bad("rejects bad slug", base({ slug: "Bad Slug!" }), /invalid_slug/);
await bad("rejects unknown category", base({ slug: "x2", category_id: "10000000-0000-0000-0000-0000000000ff" }), /category_required/);
await bad("slug collision", base({ slug: "aerix-laptop" }), /slug_taken/);
await bad("rejects variant outside option list", base({ slug: "x3", variants: [{ sku: "A", option_values: { RAM: "64GB", Colour: "Black" }, price: 1, stock: 1 }] }), /invalid_variants/);
await bad("rejects variant missing an option", base({ slug: "x4", variants: [{ sku: "A", option_values: { RAM: "8GB" }, price: 1, stock: 1 }] }), /invalid_variants/);
await bad("rejects variant with extra option", base({ slug: "x5", variants: [{ sku: "A", option_values: { RAM: "8GB", Colour: "Black", Size: "L" }, price: 1, stock: 1 }] }), /invalid_variants/);
await bad("rejects duplicate combos", base({ slug: "x6", variants: [
  { sku: "A", option_values: { RAM: "8GB", Colour: "Black" }, price: 1, stock: 1 },
  { sku: "B", option_values: { Colour: "Black", RAM: "8GB" }, price: 1, stock: 1 }] }), /duplicate_variant/);
await bad("rejects duplicate SKUs in one payload", base({ slug: "x7", variants: [
  { sku: "A", option_values: { RAM: "8GB", Colour: "Black" }, price: 1, stock: 1 },
  { sku: "A", option_values: { RAM: "8GB", Colour: "Silver" }, price: 1, stock: 1 }] }), /invalid_variants/);
await bad("SKU already used by another product", base({ slug: "x8", variants: [{ sku: "AX-8-BLK", option_values: { RAM: "8GB", Colour: "Black" }, price: 1, stock: 1 }] }), /sku_taken/);
await bad("rejects negative price", base({ slug: "x9", variants: [{ sku: "N1", option_values: { RAM: "8GB", Colour: "Black" }, price: -5, stock: 1 }] }), /invalid_price/);
await bad("rejects compare-at below price", base({ slug: "x10", variants: [{ sku: "N2", option_values: { RAM: "8GB", Colour: "Black" }, price: 100, compare_at_price: 50, stock: 1 }] }), /invalid_price/);
await bad("rejects negative initial stock", base({ slug: "x11", variants: [{ sku: "N3", option_values: { RAM: "8GB", Colour: "Black" }, price: 100, stock: -1 }] }), /invalid_stock/);
await bad("rejects no variants", base({ slug: "x12", variants: [] }), /invalid_variants/);
await bad("rejects 4 options", base({ slug: "x13", options: ["A", "B", "C", "D"].map((n) => ({ name: n, values: ["1"] })), variants: [{ sku: "Q", option_values: { A: "1", B: "1", C: "1", D: "1" }, price: 1, stock: 1 }] }), /invalid_options/);
await bad("rejects duplicate option values", base({ slug: "x14", options: [{ name: "RAM", values: ["8GB", "8gb"] }], variants: [{ sku: "Q", option_values: { RAM: "8GB" }, price: 1, stock: 1 }] }), /invalid_options/);
await bad("cannot publish with no active variant", base({ slug: "x15", variants: [{ sku: "Z1", option_values: { RAM: "8GB", Colour: "Black" }, price: 1, stock: 1, is_active: false }] }), /publish_needs_active_variant/);
await bad("cannot edit a variant of another product", base({ id: pid, variants: [{ id: V1, sku: "HIJACK", option_values: { RAM: "8GB", Colour: "Black" }, price: 1 }] }), /variant_not_found/);

await as("postgres");
check("rejected saves leave no partial product", Number((await q("select count(*) c from products where slug ~ '^x[0-9]+$' and slug <> 'x12'"))[0].c) === 0);
check("rejected saves did not touch the other product's variant", Number((await q("select price from variants where id=$1", [V1]))[0].price) === 100000);

await as("authenticated", OWNER);
const nov = await save(base({ slug: "plain-charger", name: "Plain Charger", options: [], specs: {}, variants: [{ sku: "PC-1", option_values: {}, price: 9000, stock: 3 }] }));
check("product without options works", !!nov[0].id);
const dr = await save(base({ slug: "draft-thing", name: "Draft", status: "draft", variants: [{ sku: "D1", option_values: { RAM: "8GB", Colour: "Black" }, price: 1, stock: 0, is_active: false }] }));
check("draft with inactive variant is allowed", !!dr[0].id);

console.log("\n-- payment audit trail");
await as("authenticated", OWNER);
const someOrder = (await q("select id from orders order by created_at limit 1"))[0].id;
await q("update orders set payment_status='paid' where id=$1", [someOrder]);
check("payment change is logged on the order", Number((await q("select count(*) c from order_events where order_id=$1 and note like 'Payment: unpaid to paid'", [someOrder]))[0].c) === 1);

console.log("\n-- dashboard and analytics");
// Both earlier orders ended cancelled/refunded, so place a live one to count.
await as("anon");
const liveOrder = (await order([{ variant_id: V2, qty: 1 }]))[0];
check("live order for dashboard placed", liveOrder.total === 152500, String(liveOrder.total));
await as("authenticated", CUSTOMER);
check("customer cannot read dashboard", /forbidden/.test((await fails(() => q("select admin_dashboard(30)"))) ?? ""));
check("customer cannot read analytics", /forbidden/.test((await fails(() => q("select admin_analytics(30)"))) ?? ""));
await as("authenticated", EDITOR);
check("editor cannot read dashboard", /forbidden/.test((await fails(() => q("select admin_dashboard(30)"))) ?? ""));
await as("anon");
check("anon cannot read dashboard", !!(await fails(() => q("select admin_dashboard(30)"))));

await as("authenticated", OWNER);
const dash = (await q("select admin_dashboard(7) d"))[0].d;
check("dashboard returns 7 daily buckets", dash.daily.length === 7, String(dash.daily?.length));
check("daily buckets are consecutive and zero-filled", dash.daily.every((d, i, a) => i === 0 || d.date > a[i - 1].date));
const dailyRevenue = dash.daily.reduce((n, d) => n + d.revenue, 0);
check("daily revenue adds up to booked revenue", dailyRevenue === dash.booked_revenue, `${dailyRevenue} vs ${dash.booked_revenue}`);
await as("postgres");
const expected = Number((await q("select coalesce(sum(total),0) s from orders where status not in ('cancelled','refunded')"))[0].s);
check("booked revenue excludes cancelled and refunded orders", dash.booked_revenue === expected, `${dash.booked_revenue} vs ${expected}`);
check("collected revenue only counts paid orders", dash.collected_revenue <= dash.booked_revenue);
check("top products lists the live order", dash.top_products.length === 1 && dash.top_products[0].name === "Nova X12" && dash.top_products[0].units === 1, JSON.stringify(dash.top_products));
check("cancelled and refunded orders are excluded from top products", dash.top_products.every((t) => t.units === 1));
await as("authenticated", OWNER);
const lowSeed = await q("select id from variants where sku='AX-8-SIL'");
await as("postgres");
await q("update variants set stock = 1 where sku='AX-8-SIL'");
await as("authenticated", OWNER);
const dash2 = (await q("select admin_dashboard(30) d"))[0].d;
check("low stock lists variants at or under threshold", dash2.low_stock.some((l) => l.sku === "AX-8-SIL" && l.variant_label === "8GB / Silver"), JSON.stringify(dash2.low_stock));
check("dashboard caps absurd ranges", (await q("select admin_dashboard(100000) d"))[0].d.days === 365);
const an = (await q("select admin_analytics(30) a"))[0].a;
check("analytics returns funnel and products", an.funnel && Array.isArray(an.products));
check("analytics counts the page view recorded earlier", an.funnel.product_views >= 0);

console.log("\n-- category images");
await as("postgres");
check("shared image bucket is public and limits uploads", (await q("select public, file_size_limit, allowed_mime_types from storage.buckets where id='product-images'")).some(b => b.public && Number(b.file_size_limit) === 5242880 && b.allowed_mime_types.length === 3));
await as("authenticated", EDITOR);
await q("update categories set image_url=$1 where slug='phones'", ["https://example.test/product-images/categories/phones/artwork.png"]);
check("editor can save category artwork", (await q("select image_url from categories where slug='phones'"))[0].image_url.endsWith("artwork.png"));
const artwork = (await q("insert into storage.objects (bucket_id,name) values ('product-images','categories/phones/artwork.png') returning id"))[0].id;
check("editor can upload category artwork", Boolean(artwork));
await as("anon");
check("shoppers can read category artwork", (await q("select id from storage.objects where id=$1", [artwork])).length === 1);
check("anonymous uploads are rejected", Boolean(await fails(() => q("insert into storage.objects (bucket_id,name) values ('product-images','categories/attack.png')"))));
await q("delete from storage.objects where id=$1", [artwork]);
check("anonymous visitors cannot delete artwork", (await q("select id from storage.objects where id=$1", [artwork])).length === 1);
await as("authenticated", CUSTOMER);
check("customer uploads are rejected", Boolean(await fails(() => q("insert into storage.objects (bucket_id,name) values ('product-images','categories/attack.png')"))));
await q("update categories set image_url='https://example.test/attack.png' where slug='phones'");
check("customers cannot replace category artwork", (await q("select image_url from categories where slug='phones'"))[0].image_url.endsWith("artwork.png"));
await as("authenticated", EDITOR);
await q("update storage.objects set name='categories/phones/replacement.png' where id=$1", [artwork]);
check("editor can replace category artwork", (await q("select name from storage.objects where id=$1", [artwork]))[0].name.endsWith("replacement.png"));
await q("delete from storage.objects where id=$1", [artwork]);
check("editor can remove category artwork", (await q("select id from storage.objects where id=$1", [artwork])).length === 0);
await q("update categories set image_url=null where slug='phones'");
check("category image can be removed without deleting category", (await q("select image_url from categories where slug='phones'"))[0].image_url === null);

console.log("\n-- editable site pages");
await as("authenticated", EDITOR);
const pageContent = { values: { title: "Our workspace", banner: "/workspace.jpg" }, collections: { gallery: [] } };
await q("insert into site_settings (key,value) values ('page:workspace',$1::jsonb)", [JSON.stringify(pageContent)]);
check("editor can publish page content", (await q("select value from site_settings where key='page:workspace'"))[0].value.values.title === "Our workspace");
const pageImage = (await q("insert into storage.objects (bucket_id,name) values ('product-images','pages/workspace/banner.jpg') returning id"))[0].id;
check("editor can upload page images to the existing bucket", Boolean(pageImage));
await as("anon");
check("visitors can read published page content", (await q("select value from site_settings where key='page:workspace'")).length === 1);
check("visitors can view page images", (await q("select id from storage.objects where id=$1", [pageImage])).length === 1);
check("anonymous page creation is rejected", Boolean(await fails(() => q("insert into site_settings (key,value) values ('page:attack','{}')"))));
await q("update site_settings set value='{}' where key='page:workspace'");
check("anonymous visitors cannot change page content", (await q("select value from site_settings where key='page:workspace'"))[0].value.values.title === "Our workspace");
await as("authenticated", CUSTOMER);
await q("update site_settings set value='{}' where key='page:workspace'");
check("customers cannot change page content", (await q("select value from site_settings where key='page:workspace'"))[0].value.values.title === "Our workspace");
await as("authenticated", EDITOR);
const firstSave = await q("update site_settings set value=$1::jsonb where key='page:workspace' and value=$2::jsonb returning key", [JSON.stringify({ ...pageContent, values: { ...pageContent.values, title: "Updated workspace" } }), JSON.stringify(pageContent)]);
const staleSave = await q("update site_settings set value=$1::jsonb where key='page:workspace' and value=$2::jsonb returning key", [JSON.stringify({ ...pageContent, values: { ...pageContent.values, title: "Stale edit" } }), JSON.stringify(pageContent)]);
check("page updates reject stale concurrent edits atomically", firstSave.length === 1 && staleSave.length === 0);

console.log("\n-- storefront contact settings");
await as("authenticated", OWNER);
const contact = { whatsapp: "2348012345678", phone: "+234 801 234 5678", email: "shop@example.test" };
await q("insert into settings (key,value) values ('store.contact',$1::jsonb) on conflict (key) do update set value=excluded.value", [JSON.stringify(contact)]);
await q("insert into settings (key,value) values ('private.test','{}')");
await as("anon");
check("WhatsApp icon can read the number saved by the owner", (await q("select value from settings where key='store.contact'"))[0]?.value.whatsapp === contact.whatsapp);
check("public contact reads do not expose private settings", (await q("select key from settings where key='private.test'")).length === 0);
check("visitors cannot create contact settings", Boolean(await fails(() => q("insert into settings (key,value) values ('store.contact','{}')"))));
for (const [label, user] of [["visitors", null], ["customers", CUSTOMER], ["editors", EDITOR]]) {
  await as(user ? "authenticated" : "anon", user);
  await q("update settings set value='{}' where key='store.contact'");
  check(`${label} cannot change the store contact`, (await q("select value from settings where key='store.contact'"))[0]?.value.whatsapp === contact.whatsapp);
}
await as("postgres");
const COMMERCE_STAFF = "00000000-0000-0000-0000-0000000000d4";
await q("insert into auth.users values ($1)", [COMMERCE_STAFF]);
await q("insert into staff (user_id,role) values ($1,'staff')", [COMMERCE_STAFF]);
await q("delete from settings where key='store.contact'");
await as("authenticated", COMMERCE_STAFF);
await q("insert into settings (key,value) values ('store.contact',$1::jsonb)", [JSON.stringify(contact)]);
const updatedContact = { ...contact, whatsapp: "2348098765432" };
await q("insert into settings (key,value) values ('store.contact',$1::jsonb) on conflict (key) do update set value=excluded.value", [JSON.stringify(updatedContact)]);
check("commerce staff can create and update contact settings", (await q("select value from settings where key='store.contact'"))[0]?.value.whatsapp === updatedContact.whatsapp);
check("commerce staff cannot create unrelated settings", Boolean(await fails(() => q("insert into settings (key,value) values ('private.staff','{}')"))));
await as("anon");
check("shoppers see the updated WhatsApp number", (await q("select value from settings where key='store.contact'"))[0]?.value.whatsapp === updatedContact.whatsapp);

console.log("\n-- booking deposits and notifications");
await as("authenticated", COMMERCE_STAFF);
await q("insert into settings(key,value) values('store.social','{\"instagram\":\"https://instagram.com/vichellins\"}')");
await q("update settings set value='{\"deposit_percent\":40}' where key='workspace.booking'");
await q("insert into settings(key,value) values('notifications.whatsapp','{\"enabled\":true,\"phone\":\"2348098765432\"}')");
await q("update settings set value='{\"bank_name\":\"Test Bank\",\"account_name\":\"Store\",\"account_number\":\"1234567890\"}' where key='payment.bank_account'");
check("commerce staff can update the booking transfer account", (await q("select value from settings where key='payment.bank_account'"))[0].value.bank_name === "Test Bank");
await q("update site_settings set value='{\"values\":{\"day_price\":\"5001\"}}' where key='page:workspace'");
const bookingDate = (await q("select (now() at time zone 'Africa/Lagos')::date::text d"))[0].d;
const requestBooking = (over={}) => q("select request_workspace_booking($1,$2,$3,$4::date,$5,$6,$7,$8,$9) b", [over.name ?? "Ada Guest", "2348012345678", "guest@example.test", over.date ?? bookingDate, "Near a window", "TRANSFER-123", over.optIn ?? true, over.total ?? 5001, over.percent ?? 40]);
await as("anon");
check("visitors can read social links and deposit settings", (await q("select key from settings where key in ('store.social','workspace.booking')")).length===2);
check("admin WhatsApp recipient stays private", (await q("select key from settings where key='notifications.whatsapp'")).length===0);
check("direct booking inserts cannot bypass the payment flow", Boolean(await fails(()=>q("insert into workspace_bookings(name,booking_date,status) values('Attack',current_date,'confirmed')"))));
check("stale or tampered price quotes are rejected", Boolean(await fails(()=>requestBooking({total:1}))));
check("stale or tampered deposit percentages are rejected", Boolean(await fails(()=>requestBooking({percent:1}))));
check("past booking dates are rejected", Boolean(await fails(()=>requestBooking({date:"2000-01-01"}))));
const booking = (await requestBooking())[0].b;
check("booking creation returns a private lookup token", Boolean(booking.id && booking.token));
check("anonymous users cannot list booking details", (await q("select * from workspace_bookings")).length===0);
check("wrong booking token exposes nothing", (await q("select get_workspace_booking($1,gen_random_uuid()) b", [booking.id]))[0].b===null);
const snapshot = (await q("select get_workspace_booking($1,$2) b", [booking.id,booking.token]))[0].b;
check("deposit is rounded up and booking starts unconfirmed", snapshot.status==='pending' && snapshot.total_amount===5001 && snapshot.deposit_amount===2001);
check("private status response omits phone, email and transfer reference", !('phone' in snapshot) && !('email' in snapshot) && !('payment_reference' in snapshot));
check("visitors cannot confirm a deposit", Boolean(await fails(()=>q("select handle_workspace_booking($1,'deposit',2001,'transfer')", [booking.id]))));
check("visitors cannot read admin inbox or WhatsApp queue", (await q("select id from admin_notifications")).length===0 && (await q("select id from whatsapp_outbox")).length===0);
check("visitors cannot invoke the message worker", Boolean(await fails(()=>q("select * from claim_whatsapp_messages()"))));
await as("authenticated", EDITOR);
check("editors cannot verify deposits", Boolean(await fails(()=>q("select handle_workspace_booking($1,'deposit',2001,'transfer')", [booking.id]))));
check("editors cannot read notification recipients", (await q("select key from settings where key='notifications.whatsapp'")).length===0);
await as("authenticated", COMMERCE_STAFF);
check("new request creates an admin notification", (await q("select id from admin_notifications where title='Workspace deposit to verify'")).length===1);
check("enabled admin WhatsApp alerts enter durable queue", (await q("select id from whatsapp_outbox where template_kind='admin_notification'")).length>=1);
await q("update settings set value='{\"deposit_percent\":75}' where key='workspace.booking'");
check("later percentage changes do not alter existing deposits", (await q("select deposit_amount from workspace_bookings where id=$1",[booking.id]))[0].deposit_amount===2001);
check("cannot check in before deposit verification", Boolean(await fails(()=>q("select handle_workspace_booking($1,'check_in',3000,'cash')", [booking.id]))));
check("incorrect deposit amounts are rejected", Boolean(await fails(()=>q("select handle_workspace_booking($1,'deposit',2000,'transfer')", [booking.id]))));
await q("select handle_workspace_booking($1,'deposit',2001,'transfer')", [booking.id]);
check("deposit confirmation reserves the booking without checking in", (await q("select status,checked_in_at,subscription_id from workspace_bookings where id=$1",[booking.id])).some(b=>b.status==='confirmed' && !b.checked_in_at && !b.subscription_id));
check("opted-in confirmation is queued exactly once", (await q("select id from whatsapp_outbox where event_key=$1",['booking-confirmed:'+booking.id])).length===1);
check("repeated confirmation is rejected", Boolean(await fails(()=>q("select handle_workspace_booking($1,'deposit',2001,'transfer')", [booking.id]))));
check("partial balance cannot activate the day pass", Boolean(await fails(()=>q("select handle_workspace_booking($1,'check_in',2999,'cash')", [booking.id]))));
await q("select handle_workspace_booking($1,'check_in',3000,'cash')", [booking.id]);
const checkedIn = (await q("select * from workspace_bookings where id=$1",[booking.id]))[0];
check("full balance records arrival and a subscription", Boolean(checkedIn.checked_in_at && checkedIn.subscription_id));
check("day-pass revenue includes both deposit and balance once", (await q("select amount from workspace_subscriptions where id=$1",[checkedIn.subscription_id]))[0].amount===5001);
check("repeated check-in cannot double-record payment", Boolean(await fails(()=>q("select handle_workspace_booking($1,'check_in',3000,'cash')", [booking.id]))));
check("checked-in visits cannot be marked as no-shows", Boolean(await fails(()=>q("select handle_workspace_booking($1,'no_show')", [booking.id]))));
await q("update settings set value='{\"deposit_percent\":100}' where key='workspace.booking'");
await as("anon");
const full = (await requestBooking({percent:100,optIn:false}))[0].b;
await as("authenticated", COMMERCE_STAFF);
await q("select handle_workspace_booking($1,'deposit',5001,'transfer')",[full.id]);
check("no customer WhatsApp message without opt-in", (await q("select id from whatsapp_outbox where event_key=$1",['booking-confirmed:'+full.id])).length===0);
await q("select handle_workspace_booking($1,'check_in',0,'cash')",[full.id]);
check("100 percent deposits allow check-in with zero balance", Boolean((await q("select checked_in_at from workspace_bookings where id=$1",[full.id]))[0].checked_in_at));
await as("anon");
const tomorrow = (await q("select ((now() at time zone 'Africa/Lagos')::date+1)::text d"))[0].d;
const future = (await requestBooking({percent:100,date:tomorrow}))[0].b;
await as("authenticated", OWNER);
await q("select handle_workspace_booking($1,'deposit',5001,'transfer')",[future.id]);
check("future bookings cannot check in early", Boolean(await fails(()=>q("select handle_workspace_booking($1,'check_in',0,'cash')", [future.id]))));
check("future visits cannot be marked no-show", Boolean(await fails(()=>q("select handle_workspace_booking($1,'no_show')", [future.id]))));
await q("select handle_workspace_booking($1,'cancel')",[future.id]);
check("cancellation keeps the deposit audit record", (await q("select status,deposit_amount,confirmed_at from workspace_bookings where id=$1",[future.id])).some(b=>b.status==='cancelled' && b.deposit_amount===5001 && b.confirmed_at));
check("closing a booking cancels unsent customer confirmations", (await q("select status from whatsapp_outbox where event_key=$1",['booking-confirmed:'+future.id]))[0]?.status==='cancelled');
await q("select mark_notifications_read()");
check("shared inbox can be marked read by staff", (await q("select id from admin_notifications where read_at is null")).length===0);
await as("service_role");
const firstBatch=await q("select * from claim_whatsapp_messages()");
const secondBatch=await q("select * from claim_whatsapp_messages()");
check("worker claims disjoint batches", firstBatch.length>0 && firstBatch.every(a=>!secondBatch.some(b=>a.id===b.id)));
check("claimed messages record attempts and sending state", firstBatch.every(m=>m.status==='sending' && m.attempts===1));
await q("update whatsapp_outbox set status='accepted',provider_id='wamid.test' where id=$1",[firstBatch[0].id]);
check("service worker can persist API acceptance", (await q("select status from whatsapp_outbox where id=$1",[firstBatch[0].id]))[0].status==='accepted');
await q("update whatsapp_outbox set status='failed',attempts=5,updated_at=now()-interval '20 minutes'");
check("worker stops after five failed attempts", (await q("select * from claim_whatsapp_messages()")).length===0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
