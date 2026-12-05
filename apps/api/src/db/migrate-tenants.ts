/**
 * Phase 1 migration: turns an existing single-restaurant database into a multi-tenant one.
 *
 *   pnpm --filter @dineos/api db:tenants
 *
 * It is safe to run twice. It does the whole move itself, in this order:
 *   1. adds the new restaurant columns (slug nullable at first, status, features, branding) and the tenant_domains table
 *   2. gives every restaurant a slug (the current demo restaurant gets "demo", the others a slug made from their name)
 *   3. points LEGACY_HOST (dineos.scaleagee.com) at the demo restaurant in tenant_domains
 *   4. makes slug NOT NULL + unique, and makes staff phone / email unique per restaurant instead of globally
 *
 * On an EXISTING database run this BEFORE `pnpm db:push` (push would otherwise try to add a NOT NULL slug to rows that have none).
 * On an empty database there is nothing to migrate: run `pnpm db:push` and `pnpm db:seed` instead.
 */
import { ALL_ON, isSlug } from '@dineos/shared';
import postgres from 'postgres';
import { DATABASE_URL } from './client.js';

// own connection so Postgres's "already exists, skipping" notices do not clutter a second run
const sql = postgres(DATABASE_URL, { max: 1, onnotice: () => {} });

const LEGACY_HOST = (process.env.LEGACY_HOST ?? 'dineos.scaleagee.com').toLowerCase();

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

// 3. the live address opens the demo restaurant
const [d] = await sql<{ id: number }[]>`select id from restaurants where slug = 'demo'`;
const target = d ?? (demo ? { id: demo.id } : null);
if (target) {
  await sql`insert into tenant_domains (domain, restaurant_id) values (${LEGACY_HOST}, ${target.id}) on conflict (domain) do nothing`;
  console.log(`${LEGACY_HOST} → restaurant ${target.id}`);
}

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

const rows = await sql`select id, slug, status from restaurants order by id`;
console.log('Tenants:', rows.map((r) => `${r.slug} (#${r.id}, ${r.status})`).join(', '));
await sql.end();
