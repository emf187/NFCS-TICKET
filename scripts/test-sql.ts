/**
 * SQL workflow harness (no Supabase project required).
 *
 * Applies every migration to an embedded PGlite Postgres instance and checks
 * the core money, installment, seat, ticket, check-in and metrics workflows.
 * Payments are simulated at the RPC boundary with server-side verification
 * amounts — this script never touches the live Paystack API.
 *
 * Run: npm run test:sql
 */
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

type Row = Record<string, any>;

async function main() {
const root = process.cwd();
const db = new PGlite();

await db.exec(`
  create schema if not exists auth;
  create table if not exists auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb
  );
  create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create role anon;
  create role authenticated;
  create role service_role;
  create schema if not exists storage;
  create table if not exists storage.buckets (
    id text primary key,
    name text,
    public boolean,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table if not exists storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text,
    name text
  );
  alter table storage.objects enable row level security;
`);

async function loadMigrations() {
  const dir = path.join(root, "supabase", "migrations");
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".sql"))
    .sort();
}

async function applyMigrations() {
  for (const file of await loadMigrations()) {
    let sql = fs.readFileSync(path.join(root, "supabase", "migrations", file), "utf8");
    // PGlite has gen_random_uuid built in but not the pgcrypto extension.
    sql = sql.replace(/create extension if not exists pgcrypto;/i, "");
    await db.exec(sql);
  }
}

await applyMigrations();
console.log("applied all migrations");

let failures = 0;
function check(name: string, condition: boolean, extra = "") {
  if (condition) {
    console.log("PASS", name);
  } else {
    failures += 1;
    console.error("FAIL", name, extra);
  }
}

async function one<T = Row>(sql: string, params: unknown[] = []): Promise<T> {
  const result = await db.query<T>(sql, params);
  const row = result.rows[0];
  if (!row) throw new Error(`Expected a row from: ${sql}`);
  return row;
}

async function all<T = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await db.query<T>(sql, params);
  return result.rows;
}

const types = await all("select * from public.ticket_types order by sort_order");
const regular = types.find((row) => row.slug === "regular");
const premium = types.find((row) => row.slug === "premium");
check("two seeded categories", types.length === 2);
check(
  "regular pricing + installment terms",
  Number(regular?.price_kobo) === 500_000 &&
    Number(regular?.installment_total_kobo) === 600_000 &&
    Number(regular?.installment_count) === 2,
);
check(
  "premium pricing + installment terms",
  Number(premium?.price_kobo) === 1_000_000 &&
    Number(premium?.installment_total_kobo) === 1_150_000 &&
    Number(premium?.installment_count) === 3,
);

const seatStats = await one<{ n: number; min: string; max: string }>(
  `select count(*)::int as n, min(code) as min, max(code) as max
   from public.seats where event_id = '00000000-0000-0000-0000-000000000010'`,
);
check(
  "500 seats seeded with AF10-001..AF10-500 codes",
  seatStats.n === 500 && seatStats.min === "AF10-001" && seatStats.max === "AF10-500",
  JSON.stringify(seatStats),
);

const userA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const userB = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${userA}', 'ada@example.com', '{"full_name":"Ada Obi","phone":"08012345678"}'),
    ('${userB}', 'bola@example.com', '{"full_name":"Bola Eze","phone":"08087654321"}');
  update public.profiles set role = 'staff' where id = '${userB}';
`);

const eventId = "00000000-0000-0000-0000-000000000010";
const attendeeList = (name: string, email: string, qty = 1) =>
  JSON.stringify(
    Array.from({ length: qty }, (_, index) => ({
      full_name: qty > 1 ? `${name} ${index + 1}` : name,
      email,
      phone: "08012345678",
    })),
  );
const dates = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    new Date(Date.now() + index * 14 * 86_400_000).toISOString().slice(0, 10),
  );
const scheduleFor = (amounts: number[]) => {
  const due = dates(amounts.length);
  return JSON.stringify(
    amounts.map((amount, index) => ({
      sequence: index + 1,
      amount_due_kobo: amount,
      due_date: due[index],
    })),
  );
};

async function createOrder(input: {
  ref: string;
  typeId: string;
  plan: "full" | "installment";
  amounts?: number[];
  qty?: number;
  userId?: string;
  email?: string;
  name?: string;
  evtId?: string;
}) {
  const {
    ref,
    typeId,
    plan,
    amounts = [],
    qty = 1,
    userId = userA,
    email = "ada@example.com",
    name = "Ada Obi",
    evtId = eventId,
  } = input;
  const installments = plan === "installment" ? scheduleFor(amounts) : "[]";
  const rows = await all(
    `select * from public.create_ticket_order($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,30)`,
    [userId, evtId, typeId, qty, plan, attendeeList(name, email, qty), installments, ref],
  );
  return rows[0]!;
}

async function recordPayment(input: {
  orderId: string;
  reference: string;
  amount: number;
  purpose?: string;
  installmentId?: string | null;
  userId?: string;
}) {
  const {
    orderId,
    reference,
    amount,
    purpose = "full",
    installmentId = null,
    userId = userA,
  } = input;
  await db.query(
    `insert into public.payments
       (order_id, user_id, installment_id, reference, provider, amount_kobo, currency, purpose, status)
     values ($1,$2,$3,$4,'paystack',$5,'NGN',$6,'pending')`,
    [orderId, userId, installmentId, reference, amount, purpose],
  );
}

async function applyPayment(reference: string, amount: number, txn?: string) {
  return one<{ r: Row }>(
    `select public.apply_payment($1,$2,$3,'card','NGN',now(),'{}'::jsonb) as r`,
    [reference, txn ?? `txn-${reference}`, amount],
  ).then((row) => row.r);
}

const installmentId = async (orderId: string, sequence: number) =>
  (
    await one<{ id: string }>(
      "select id from public.installments where order_id=$1 and sequence=$2",
      [orderId, sequence],
    )
  ).id;

// ── Regular full payment ────────────────────────────────────────────────
const regFull = await createOrder({ ref: "AF10-TEST-RFULL", typeId: regular!.id, plan: "full" });
check("regular full order total 500000 kobo", Number(regFull.total_amount_kobo) === 500_000);
const regSeat = await one<{ code: string; status: string }>(
  `select code, status from public.seats
   where id = (select seat_id from public.attendees where order_id = $1)`,
  [regFull.id],
);
check("regular seat reserved AF10-001", regSeat.status === "reserved" && regSeat.code === "AF10-001");
await recordPayment({ orderId: regFull.id, reference: "PAY-RFULL", amount: 500_000 });
const rf = await applyPayment("PAY-RFULL", 500_000);
check(
  "regular full applied and ticket issued",
  rf.status === "applied" && rf.order_status === "paid" && Number(rf.tickets_issued) === 1,
  JSON.stringify(rf),
);
const regTicket = await one<{ id: string; ticket_code: string; qr_token: string; seat_id: string }>(
  "select * from public.tickets where order_id = $1",
  [regFull.id],
);
check("ticket code is AF10-XXXX-XXXX", /^AF10-[0-9A-F]{4}-[0-9A-F]{4}$/.test(regTicket.ticket_code), regTicket.ticket_code);
check("QR token is opaque 64 hex", /^[a-f0-9]{64}$/.test(regTicket.qr_token));
check(
  "seat is sold after issue",
  (await one<{ status: string }>("select status from public.seats where id=$1", [regTicket.seat_id])).status === "sold",
);
const dup = await applyPayment("PAY-RFULL", 500_000, "txn-dup-retry");
check("duplicate payment application is idempotent", dup.status === "already_applied", JSON.stringify(dup));
const afterDup = await one<{ paid: string; tickets: number }>(
  `select (select amount_paid_kobo from public.orders where id=$1)::bigint as paid,
          (select count(*) from public.tickets where order_id=$1)::int as tickets`,
  [regFull.id],
);
check(
  "duplicate does not double the paid balance or tickets",
  Number(afterDup.paid) === 500_000 && afterDup.tickets === 1,
  JSON.stringify(afterDup),
);

// ── Premium full payment ────────────────────────────────────────────────
const premFull = await createOrder({ ref: "AF10-TEST-PFULL", typeId: premium!.id, plan: "full" });
check("premium full order total 1000000 kobo", Number(premFull.total_amount_kobo) === 1_000_000);
await recordPayment({ orderId: premFull.id, reference: "PAY-PFULL", amount: 1_000_000 });
const pf = await applyPayment("PAY-PFULL", 1_000_000);
check("premium full applied and ticket issued", pf.order_status === "paid" && Number(pf.tickets_issued) === 1);

// ── Regular installments: 300000 + 300000 ───────────────────────────────
const regInst = await createOrder({
  ref: "AF10-TEST-RINST",
  typeId: regular!.id,
  plan: "installment",
  amounts: [300_000, 300_000],
});
check("regular installment order total 600000 kobo", Number(regInst.total_amount_kobo) === 600_000);
const regRows = await all<{ amount_due_kobo: string }>(
  "select amount_due_kobo from public.installments where order_id=$1 order by sequence",
  [regInst.id],
);
check(
  "regular schedule is 300000 + 300000 kobo",
  JSON.stringify(regRows.map((row) => Number(row.amount_due_kobo))) === "[300000,300000]",
  JSON.stringify(regRows),
);
await recordPayment({
  orderId: regInst.id,
  reference: "PAY-RINST-1",
  amount: 300_000,
  purpose: "initial",
  installmentId: await installmentId(regInst.id, 1),
});
const r1 = await applyPayment("PAY-RINST-1", 300_000);
check(
  "regular first installment: part paid, 300000 left, no ticket",
  r1.order_status === "partially_paid" && Number(r1.outstanding_kobo) === 300_000 && Number(r1.tickets_issued) === 0,
  JSON.stringify(r1),
);
const regPartial = await one<{ tickets: number; seat: string }>(
  `select (select count(*) from public.tickets where order_id=$1)::int as tickets,
          (select status from public.seats where id=(select seat_id from public.attendees where order_id=$1)) as seat`,
  [regInst.id],
);
check("regular partial: seat reserved, no admission ticket", regPartial.tickets === 0 && regPartial.seat === "reserved");
await recordPayment({
  orderId: regInst.id,
  reference: "PAY-RINST-2",
  amount: 300_000,
  purpose: "installment",
  installmentId: await installmentId(regInst.id, 2),
});
const r2 = await applyPayment("PAY-RINST-2", 300_000);
check(
  "regular second installment: paid in full and ticket issued",
  r2.order_status === "paid" && Number(r2.tickets_issued) === 1 && Number(r2.outstanding_kobo) === 0,
  JSON.stringify(r2),
);

// ── Premium installments: 383333 + 383333 + 383334 ──────────────────────
const premInst = await createOrder({
  ref: "AF10-TEST-PINST",
  typeId: premium!.id,
  plan: "installment",
  amounts: [383_333, 383_333, 383_334],
  userId: userB,
  email: "bola@example.com",
  name: "Bola Eze",
});
check("premium installment order total 1150000 kobo", Number(premInst.total_amount_kobo) === 1_150_000);
const premRows = await all<{ amount_due_kobo: string }>(
  "select amount_due_kobo from public.installments where order_id=$1 order by sequence",
  [premInst.id],
);
check(
  "premium schedule is 383333/383333/383334 kobo",
  JSON.stringify(premRows.map((row) => Number(row.amount_due_kobo))) === "[383333,383333,383334]",
  JSON.stringify(premRows),
);
await recordPayment({
  orderId: premInst.id,
  userId: userB,
  reference: "PAY-PINST-1",
  amount: 383_333,
  purpose: "initial",
  installmentId: await installmentId(premInst.id, 1),
});
const p1 = await applyPayment("PAY-PINST-1", 383_333);
check(
  "premium after first: 383333 paid, 766667 remaining",
  Number(p1.amount_paid_kobo) === 383_333 && Number(p1.outstanding_kobo) === 766_667 && p1.order_status === "partially_paid",
  JSON.stringify(p1),
);
await recordPayment({
  orderId: premInst.id,
  userId: userB,
  reference: "PAY-PINST-2",
  amount: 383_333,
  purpose: "installment",
  installmentId: await installmentId(premInst.id, 2),
});
const p2 = await applyPayment("PAY-PINST-2", 383_333);
check(
  "premium after second: 766666 paid, 383334 remaining",
  Number(p2.amount_paid_kobo) === 766_666 && Number(p2.outstanding_kobo) === 383_334 && p2.order_status === "partially_paid",
  JSON.stringify(p2),
);
await recordPayment({
  orderId: premInst.id,
  userId: userB,
  reference: "PAY-PINST-3",
  amount: 383_334,
  purpose: "installment",
  installmentId: await installmentId(premInst.id, 3),
});
const p3 = await applyPayment("PAY-PINST-3", 383_334);
check(
  "premium after third: 1150000 paid and ticket issued",
  Number(p3.amount_paid_kobo) === 1_150_000 &&
    Number(p3.outstanding_kobo) === 0 &&
    p3.order_status === "paid" &&
    Number(p3.tickets_issued) === 1,
  JSON.stringify(p3),
);

// ── Rejected schedules and failed transactions ───────────────────────────
let rejectedTotal = false;
try {
  await createOrder({
    ref: "AF10-TEST-BADINST",
    typeId: premium!.id,
    plan: "installment",
    amounts: [383_333, 383_333, 383_332],
  });
} catch {
  rejectedTotal = true;
}
check("wrong installment total rejected", rejectedTotal);
check(
  "rejected order leaves no order row",
  Number((await one<{ n: number }>("select count(*)::int as n from public.orders where reference='AF10-TEST-BADINST'")).n) === 0,
);
let rejectedSplit = false;
try {
  await createOrder({
    ref: "AF10-TEST-BADINST2",
    typeId: regular!.id,
    plan: "installment",
    amounts: [333_333, 266_667],
  });
} catch {
  rejectedSplit = true;
}
check("tampered split rejected by database", rejectedSplit);

// A failed Paystack attempt must not change the paid balance.
await recordPayment({
  orderId: regInst.id,
  reference: "PAY-FAILED",
  amount: 300_000,
  purpose: "balance",
});
await db.query("update public.payments set status='failed' where reference='PAY-FAILED'");
const paidBeforeFailed = await one<{ amount_paid_kobo: string }>(
  "select amount_paid_kobo from public.orders where id=$1",
  [regInst.id],
);
let applyingFailed = false;
try {
  await applyPayment("PAY-FAILED", 300_000);
} catch {
  applyingFailed = true;
}
const paidAfterFailed = await one<{ amount_paid_kobo: string }>(
  "select amount_paid_kobo from public.orders where id=$1",
  [regInst.id],
);
check(
  "failed transaction cannot change paid balance",
  applyingFailed && Number(paidBeforeFailed.amount_paid_kobo) === Number(paidAfterFailed.amount_paid_kobo),
);

// ── Door scanner ─────────────────────────────────────────────────────────
const ci1 = (
  await one<{ r: Row }>(`select public.check_in_ticket($1,$2,true) as r`, [
    regTicket.ticket_code,
    userB,
  ])
).r;
check(
  "scanner admits a valid ticket with attendee, seat and category",
  ci1.result === "valid" &&
    ci1.attendeeName === "Ada Obi" &&
    ci1.seatNumber === "AF10-001" &&
    ci1.ticketCategory === "Regular",
  JSON.stringify(ci1),
);
const ci2 = (
  await one<{ r: Row }>(`select public.check_in_ticket($1,$2,true) as r`, [
    regTicket.ticket_code,
    userB,
  ])
).r;
check("scanner rejects a duplicate scan", ci2.result === "already_checked_in", JSON.stringify(ci2));
const ci3 = (
  await one<{ r: Row }>(`select public.check_in_ticket($1,$2,true) as r`, [
    "AF10-NOPE-NOPE",
    userB,
  ])
).r;
check("scanner rejects an invalid code", ci3.result === "invalid");

// ── Dashboard metrics ────────────────────────────────────────────────────
const metrics = (await one<{ m: Row }>("select public.admin_dashboard_metrics() as m")).m;
check(
  "dashboard metrics break down categories, plans and check-ins",
  Number(metrics.tickets_issued) === 4 &&
    Number(metrics.regular_tickets_sold) === 2 &&
    Number(metrics.premium_tickets_sold) === 2 &&
    Number(metrics.full_payments) === 2 &&
    Number(metrics.partial_payments) === 0 &&
    Number(metrics.registered_attendees) === 2 &&
    Number(metrics.tickets_checked_in) === 1,
  JSON.stringify(metrics),
);

// ── Door verification outside the event window + live seats-left stats ───
const instTicket = await one<{ ticket_code: string; seat_code: string }>(
  `select t.ticket_code, s.code as seat_code
   from public.tickets t
   join public.seats s on s.id = t.seat_id
   where t.order_id = $1`,
  [regInst.id],
);
const statsBefore = (await one<{ s: Row }>("select public.event_door_stats($1) as s", [eventId])).s;
const scanNoForce = (
  await one<{ r: Row }>("select public.check_in_ticket($1,$2,false) as r", [
    instTicket.ticket_code,
    userB,
  ])
).r;
const statsAfter = (await one<{ s: Row }>("select public.event_door_stats($1) as s", [eventId])).s;
check(
  "scanner admits a valid pass at any time without a force flag",
  scanNoForce.result === "valid" && scanNoForce.seatNumber === instTicket.seat_code,
  JSON.stringify(scanNoForce),
);
check(
  "door stats confirm the admission and reduce seats left on the event",
  Number(statsAfter.admitted) === Number(statsBefore.admitted) + 1 &&
    Number(statsAfter.seatsLeft) === Number(statsBefore.seatsLeft) - 1 &&
    Number(statsAfter.admitted) === 2 &&
    Number(statsAfter.capacity) === 500 &&
    Number(statsAfter.ticketsAdmitted) === 2,
  JSON.stringify({ statsBefore, statsAfter }),
);

// ── Shared house limit / last seats ──────────────────────────────────────
await db.exec(`
  insert into public.events
    (id, slug, name, event_date, venue, address, city, capacity, status)
  values
    ('00000000-0000-0000-0000-000000000099', 'small-test', 'Small Test',
     '2027-05-22T19:00:00+01:00', 'Hall', 'Addr', 'Warri', 2, 'published');
  insert into public.ticket_types
    (event_id, name, slug, price_kobo, installment_total_kobo, installment_count, capacity)
  values
    ('00000000-0000-0000-0000-000000000099', 'Regular', 'regular', 500000, 600000, 2, 2);
`);
const smallType = await one<{ id: string }>(
  "select id from public.ticket_types where event_id='00000000-0000-0000-0000-000000000099'",
);
const smallSeats = (
  await all<{ code: string }>(
    "select code from public.seats where event_id='00000000-0000-0000-0000-000000000099' order by code",
  )
).map((row) => row.code);
check(
  "a new event generates AF10-001.. codes",
  JSON.stringify(smallSeats) === '["AF10-001","AF10-002"]',
  JSON.stringify(smallSeats),
);
await createOrder({
  ref: "SMALL-1",
  typeId: smallType.id,
  plan: "full",
  evtId: "00000000-0000-0000-0000-000000000099",
});
let oversold = false;
try {
  await createOrder({
    ref: "SMALL-2",
    typeId: smallType.id,
    plan: "full",
    qty: 2,
    evtId: "00000000-0000-0000-0000-000000000099",
  });
} catch {
  oversold = true;
}
check("cannot reserve seats beyond the house capacity", oversold);

// ── Maintenance sweep ────────────────────────────────────────────────────
const planOrder = await createOrder({
  ref: "SMALL-3",
  typeId: smallType.id,
  plan: "installment",
  amounts: [300_000, 300_000],
  evtId: "00000000-0000-0000-0000-000000000099",
});
await db.query(
  `update public.installments set due_date = current_date - 30 where order_id = $1`,
  [planOrder.id],
);
const sweep = (await one<{ r: Row }>("select public.release_expired_reservations() as r")).r;
const planAfter = await one<{ status: string }>(
  "select status from public.orders where id = $1",
  [planOrder.id],
);
const planSeats = await one<{ n: number }>(
  "select count(*)::int as n from public.seats where order_id = $1",
  [planOrder.id],
);
check(
  "maintenance sweep cancels a past-grace installment plan and frees its seat",
  planAfter.status === "cancelled" && planSeats.n === 0 && Number(sweep.cancelled_plans) === 1,
  JSON.stringify({ sweep, planAfter, planSeats }),
);

// ── Released seats can be booked again ──────────────────────────────────
const rebooked = await createOrder({
  ref: "SMALL-4",
  typeId: smallType.id,
  plan: "full",
  evtId: "00000000-0000-0000-0000-000000000099",
});
check("a seat freed by a cancelled plan can be booked again", Boolean(rebooked?.id));

await recordPayment({ orderId: rebooked.id, reference: "PAY-SMALL-4", amount: 500_000 });
const rebookPay = await applyPayment("PAY-SMALL-4", 500_000);
check(
  "the rebooked seat can be paid and issued a ticket",
  rebookPay.status === "applied" && Number(rebookPay.tickets_issued) === 1,
  JSON.stringify(rebookPay),
);

const refund = (
  await one<{ r: Row }>("select public.record_refund($1,$2,$3::bigint,$4,$5) as r", [
    rebooked.id,
    userA,
    500_000,
    "REF-SMALL-4",
    "test refund",
  ])
).r;
const seatAfterRefund = await one<{ status: string }>(
  `select s.status from public.seats s
   join public.attendees a on a.seat_id = s.id
   where a.order_id = $1`,
  [rebooked.id],
);
check(
  "a full refund releases the seat",
  refund.status === "recorded" && seatAfterRefund.status === "available",
  JSON.stringify({ refund, seatAfterRefund }),
);

const rebooked2 = await createOrder({
  ref: "SMALL-5",
  typeId: smallType.id,
  plan: "full",
  evtId: "00000000-0000-0000-0000-000000000099",
});
await recordPayment({ orderId: rebooked2.id, reference: "PAY-SMALL-5", amount: 500_000 });
const rebookPay2 = await applyPayment("PAY-SMALL-5", 500_000);
check(
  "a refunded seat can be rebooked and issued a fresh ticket",
  rebookPay2.status === "applied" && Number(rebookPay2.tickets_issued) === 1,
  JSON.stringify(rebookPay2),
);

// ── Migrations are re-runnable ───────────────────────────────────────────
try {
  for (const file of await loadMigrations()) {
    if (file < "0006") continue;
    const sql = fs.readFileSync(path.join(root, "supabase", "migrations", file), "utf8");
    await db.exec(sql);
  }
  console.log("PASS latest migrations are re-runnable");
} catch (error) {
  failures += 1;
  console.error("FAIL migration re-run", error instanceof Error ? error.message : error);
}

await db.close();
if (failures > 0) {
  console.error(`FAILED: ${failures} SQL workflow check(s)`);
  process.exit(1);
}
console.log("ALL SQL WORKFLOW CHECKS PASSED");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
