/**
 * Phase 1 migration: turns an existing single-restaurant database into a multi-tenant one.
 *
 *   pnpm --filter @dineos/api db:tenants
 *
 * It is safe to run twice. It does the whole move itself, in this order:
 *   1. adds the new restaurant columns (slug nullable at first, status, features, branding) and the tenant_domains table
 *   2. gives every restaurant a slug (the current demo restaurant gets "demo", the others a slug made from their name)
 *   3. removes PRODUCT_HOST (dineos.scaleagee.com) from tenant_domains: since Phase 2 that address is the DineOS product site, not a restaurant
 *      (the demo restaurant lives at demo-dineos.scaleagee.com; a plain "localhost" mapping used for local development is kept)
 *   4. makes slug NOT NULL + unique, and makes staff phone / email unique per restaurant instead of globally
 *   5. customers get a restaurant_id: each customer goes to the first restaurant they sat at; one who sat at several is split into
 *      one row per restaurant (their sessions are pointed at the right row); one who never sat anywhere goes to the demo restaurant.
 *      Phone becomes unique per restaurant instead of globally.
 *   6. otps get a restaurant_id: the old rows are deleted (they expire in 5 minutes anyway) and the key becomes (restaurant_id, phone)
 *
 * On an EXISTING database run this BEFORE `pnpm db:push` (push would otherwise try to add a NOT NULL slug to rows that have none).
 * On an empty database there is nothing to migrate: run `pnpm db:push` and `pnpm db:seed` instead.
 */
import { ALL_ON, isSlug } from '@dineos/shared';
import postgres from 'postgres';
import { DATABASE_URL } from './client.js';

// own connection so Postgres's "already exists, skipping" notices do not clutter a second run
const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });

const PRODUCT_HOST = (process.env.PRODUCT_HOST ?? 'dineos.scaleagee.com').toLowerCase();

const slugify = (name: string) => {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/g, '');
  return isSlug(base) ? base : 'restaurant';
};

const [{ exists }] = await sql`select to_regclass('public.restaurants') is not null as exists`;
if (!exists) {
  console.log('No restaurants table yet: this is an empty database. Run `pnpm db:push` and `pnpm db:seed` instead.');
  await sql.end();
  process.exit(0);
}

// 1. columns and the domains table
await sql.unsafe(`
  do $$ begin create type tenant_status as enum ('active', 'suspended', 'deactivated'); exception when duplicate_object then null; end $$;
  alter table restaurants add column if not exists slug text;
  alter table restaurants add column if not exists status tenant_status not null default 'active';
  alter table restaurants add column if not exists features jsonb not null default '${JSON.stringify(ALL_ON)}'::jsonb;
  alter table restaurants add column if not exists branding jsonb not null default '{}'::jsonb;
  create table if not exists tenant_domains (
    domain text primary key,
    restaurant_id integer not null references restaurants(id) on delete cascade,
    cf_hostname_id text,
    ssl_status text not null default 'active',
    created_at timestamptz not null default now()
  );
`);

// 2. slugs
const all = await sql<{ id: number; name: string; slug: string | null }[]>`select id, name, slug from restaurants order by id`;
const taken = new Set(all.map((r) => r.slug).filter(Boolean) as string[]);
const demo = all.find((r) => r.name === 'Spice Garden') ?? all[0];
for (const r of all) {
  if (r.slug) continue;
  let slug = r.id === demo?.id && !taken.has('demo') ? 'demo' : slugify(r.name);
  for (let i = 2; taken.has(slug); i++) slug = slugify(r.name).slice(0, 30 - String(i).length - 1) + '-' + i;
  taken.add(slug);
  await sql`update restaurants set slug = ${slug} where id = ${r.id}`;
  console.log(`restaurant ${r.id} "${r.name}" → slug "${slug}"`);
}
await sql`update restaurants set status = 'active' where status is null`;

// 3. the old live address stops being a restaurant (Phase 1 had pointed it at demo)
const gone = await sql`delete from tenant_domains where domain = ${PRODUCT_HOST} returning domain`;
if (gone.length) console.log(`${PRODUCT_HOST} is now the product site (removed from tenant_domains)`);

// 4. constraints
await sql.unsafe(`
  alter table restaurants alter column slug set not null;
  create unique index if not exists restaurants_slug on restaurants (slug);
  do $$ begin alter table restaurants add constraint restaurants_slug_format check (slug ~ '^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$'); exception when duplicate_object then null; end $$;
  drop index if exists staff_phone;
  drop index if exists staff_email;
  create unique index if not exists staff_rest_phone on staff (restaurant_id, phone);
  create unique index if not exists staff_rest_email on staff (restaurant_id, email);
`);

// 5. customers belong to one restaurant
const [{ hasCust }] = await sql`select to_regclass('public.customers') is not null as "hasCust"`;
if (hasCust) {
  await sql.unsafe(`
    alter table customers add column if not exists restaurant_id integer references restaurants(id) on delete cascade;
    drop index if exists customers_phone;
  `);
  const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from customers where restaurant_id is null`;
  if (n > 0) {
    const [dm] = await sql<{ id: number }[]>`select id from restaurants where slug = 'demo'`;
    const fallback = dm?.id ?? demo?.id;
    let moved = 0, split = 0, orphan = 0;
    await sql.begin(async (tx) => {
      const todo = await tx<{ id: number; phone: string; name: string; visits: number }[]>`select id, phone, name, visits from customers where restaurant_id is null order by id`;
      for (const cu of todo) {
        const seen = await tx<{ restaurant_id: number; n: number }[]>`
          select restaurant_id, count(*)::int as n from table_sessions where customer_id = ${cu.id}
          group by restaurant_id order by min(opened_at), min(id)`;
        if (seen.length === 0) {
          await tx`update customers set restaurant_id = ${fallback!} where id = ${cu.id}`;
          orphan++; continue;
        }
        await tx`update customers set restaurant_id = ${seen[0].restaurant_id} where id = ${cu.id}`;
        moved++;
        if (seen.length > 1) {
          split++;
          await tx`update customers set visits = ${seen[0].n} where id = ${cu.id}`;
          for (const sr of seen.slice(1)) {
            const [nc] = await tx<{ id: number }[]>`insert into customers (restaurant_id, phone, name, visits) values (${sr.restaurant_id}, ${cu.phone}, ${cu.name}, ${sr.n}) returning id`;
            await tx`update table_sessions set customer_id = ${nc.id} where customer_id = ${cu.id} and restaurant_id = ${sr.restaurant_id}`;
          }
        }
      }
    });
    console.log(`customers: ${moved} placed by their sessions (${split} split across restaurants), ${orphan} with no sessions → restaurant ${fallback}`);
  }
  await sql.unsafe(`
    alter table customers alter column restaurant_id set not null;
    create unique index if not exists customers_rest_phone on customers (restaurant_id, phone);
  `);
}

// 6. one-time codes belong to one restaurant
const [{ hasOtp }] = await sql`select to_regclass('public.otps') is not null as "hasOtp"`;
if (hasOtp) {
  const [{ hasCol }] = await sql`select exists (select 1 from information_schema.columns where table_name = 'otps' and column_name = 'restaurant_id') as "hasCol"`;
  if (!hasCol) {
    await sql.unsafe(`
      delete from otps;
      alter table otps add column restaurant_id integer not null references restaurants(id) on delete cascade;
      alter table otps drop constraint if exists otps_pkey;
      alter table otps add constraint otps_restaurant_id_phone_pk primary key (restaurant_id, phone);
    `);
    console.log('otps: old codes cleared, key is now (restaurant_id, phone)');
  }
}

const rows = await sql`select id, slug, status from restaurants order by id`;
console.log('Tenants:', rows.map((r) => `${r.slug} (#${r.id}, ${r.status})`).join(', '));
await sql.end();
