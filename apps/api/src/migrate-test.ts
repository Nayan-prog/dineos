/**
 * Tests db:tenants on a COPY of the database (never on the real one).
 *   pnpm --filter @dineos/api test:migrate        (stop the API first: Postgres cannot copy a database that is in use)
 * It copies DATABASE_URL's database, puts the customers and otps tables back to their old shape (no restaurant_id),
 * adds guests who visited several restaurants, runs the migration twice and checks the result. The copy is dropped at the end.
 */
import { spawnSync } from 'node:child_process';
import postgres from 'postgres';
import { DATABASE_URL } from './db/client.js';

const COPY = 'dineos_migtest';
const url = new URL(DATABASE_URL);
const withDb = (name: string) => { const u = new URL(url); u.pathname = '/' + name; return u.toString(); };
const admin = postgres(withDb('postgres'), { max: 1, onnotice: () => {} });
let failures = 0;
const ok = (cond: unknown, msg: string) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) failures++; };

await admin.unsafe(`drop database if exists ${COPY}`);
await admin.unsafe(`create database ${COPY} template ${url.pathname.slice(1)}`);
const sql = postgres(withDb(COPY), { max: 1, onnotice: () => {} });
try {
  // back to the pre-migration shape
  await sql.unsafe(`
    update table_sessions set customer_id = null; delete from customers; delete from otps;
    alter table customers drop column restaurant_id cascade;
    create unique index customers_phone on customers (phone);
    alter table otps drop column restaurant_id cascade;
    alter table otps add primary key (phone);
  `);
  const rs = await sql<{ id: number; slug: string }[]>`select id, slug from restaurants order by id`;
  const A = rs.find((r) => r.slug === 'demo')!.id, B = rs.find((r) => r.slug === 'xyz')!.id;
  const tableOf = async (r: number) => (await sql<{ id: number }[]>`select id from tables where restaurant_id = ${r} limit 1`)[0].id;
  const tA = await tableOf(A), tB = await tableOf(B);
  const cust = async (phone: string, name: string) => (await sql<{ id: number }[]>`insert into customers (phone, name, visits) values (${phone}, ${name}, 7) returning id`)[0].id;
  const visit = (c: number, r: number, t: number, daysAgo: number) => sql`insert into table_sessions (restaurant_id, table_id, customer_id, opened_at) values (${r}, ${t}, ${c}, now() - ${daysAgo + ' days'}::interval)`;
  const both = await cust('9100000001', 'Both');       // xyz first, then demo, then xyz again
  await visit(both, B, tB, 5); await visit(both, A, tA, 3); await visit(both, B, tB, 1);
  const onlyA = await cust('9100000002', 'OnlyDemo'); await visit(onlyA, A, tA, 2);
  const none = await cust('9100000003', 'NoVisits');
  // Phase 1 pointed the product address at demo; Phase 2 takes it back (the plain localhost mapping stays)
  const PRODUCT = (process.env.PRODUCT_HOST ?? 'dineos.scaleagee.com').toLowerCase();
  await sql`insert into tenant_domains (domain, restaurant_id) values (${PRODUCT}, ${A}) on conflict do nothing`;
  await sql`insert into tenant_domains (domain, restaurant_id) values ('localhost', ${A}) on conflict do nothing`;
  await sql`insert into otps (phone, code, expires_at) values ('9100000001', '111111', now() + interval '5 minutes')`;

  const run = () => spawnSync('pnpm', ['--filter', '@dineos/api', 'db:tenants'], { env: { ...process.env, DATABASE_URL: withDb(COPY) }, encoding: 'utf8', shell: true });
  const first = run(); ok(first.status === 0, 'migration runs on the copy');
  const rows = await sql<{ phone: string; slug: string; id: number; visits: number; sessions: number }[]>`
    select c.id, c.phone, r.slug, c.visits, (select count(*)::int from table_sessions s where s.customer_id = c.id) as sessions
    from customers c join restaurants r on r.id = c.restaurant_id order by c.phone, c.id`;
  const of = (p: string) => rows.filter((r) => r.phone === p);
  ok(of('9100000001').length === 2 && new Set(of('9100000001').map((r) => r.slug)).size === 2, 'a guest who visited two restaurants is split into one row per restaurant');
  ok(of('9100000001')[0].slug === 'xyz' && of('9100000001')[0].sessions === 2 && of('9100000001')[1].slug === 'demo' && of('9100000001')[1].sessions === 1, 'the original row stays with the first restaurant visited; sessions follow their restaurant');
  ok(of('9100000001').every((r) => r.visits === r.sessions), "each split row's visit count matches its sessions");
  ok(of('9100000002').length === 1 && of('9100000002')[0].slug === 'demo', 'a guest who visited one restaurant is placed there');
  ok(of('9100000003').length === 1 && of('9100000003')[0].slug === 'demo', 'a guest with no sessions goes to demo');
  const [{ bad }] = await sql`select count(*)::int as bad from table_sessions s join customers c on c.id = s.customer_id where c.restaurant_id <> s.restaurant_id`;
  ok(bad === 0, 'no session points at a customer of another restaurant');
  const [{ otps }] = await sql`select count(*)::int as otps from otps`;
  ok(otps === 0, 'old one-time codes are deleted');
  await sql`insert into customers (restaurant_id, phone) values (${A}, '9100000002')`.then(() => ok(false, 'phone is unique per restaurant'), () => ok(true, 'phone is unique per restaurant'));
  await sql`insert into customers (restaurant_id, phone) values (${B}, '9100000002')`.then(() => ok(true, 'the same phone is allowed at another restaurant'), () => ok(false, 'the same phone is allowed at another restaurant'));
  const doms = (await sql<{ domain: string }[]>`select domain from tenant_domains`).map((d) => d.domain);
  ok(!doms.includes(PRODUCT) && doms.includes('localhost'), 'the product address is no longer mapped to a restaurant; the localhost mapping stays');
  const before = JSON.stringify(await sql`select id, restaurant_id, phone, visits from customers order by id`);
  const second = run();
  ok(second.status === 0 && JSON.stringify(await sql`select id, restaurant_id, phone, visits from customers order by id`) === before, 'running the migration again changes nothing');
} finally {
  await sql.end();
  await admin.unsafe(`drop database if exists ${COPY}`);
  await admin.end();
}
console.log(`\n${failures ? failures + ' check(s) failed' : 'All checks passed'}`);
process.exit(failures ? 1 : 0);
