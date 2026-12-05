# DineOS — restaurant management (Spice Garden demo)

Chefs, dishes, table orders, QR ordering and live dashboards for one restaurant.

**Built with:** PostgreSQL, TypeScript, TanStack (Router and Query), React Native, Supabase and AWS. The web app is styled with Tailwind CSS.

| Part | Folder | Stack |
|---|---|---|
| API + live updates | `apps/api` | TypeScript, Hono, Drizzle ORM, PostgreSQL, WebSockets |
| Web (manager, admin, waiter, chef, customer QR) | `apps/web` | React, TanStack Router, TanStack Query, Tailwind CSS v4, Vite |
| Staff app (waiter, chef, manager) | `apps/mobile` | React Native (Expo, expo-router) |
| Shared types, rules, validation | `packages/shared` | TypeScript, zod |

## 1. Set up once

You need **Node.js 20+**, **pnpm** (`npm i -g pnpm`) and **PostgreSQL 16** with an empty database called `dineos`.

```bash
cp .env.example .env          # then put your Postgres password into DATABASE_URL
pnpm install
pnpm db:push                  # creates the tables
pnpm db:seed                  # Spice Garden: 26 tables, 20 dishes, 16 staff, a live evening
```

## 2. Run

```bash
pnpm dev                      # API on :4000 and web on :5173
```

Open http://localhost:5173

| Role | Sign in |
|---|---|
| Owner | owner@spicegarden.in · dineos123 |
| Manager | manager@spicegarden.in · dineos123 |
| Admin (no money) | admin@spicegarden.in · dineos123 |
| Waiter (Priya, T1–T7) | Staff → 9811111111 · PIN 1111 |
| Chef (Ravi, Tandoor) | Staff → 9822222221 · PIN 2222 |
| Customer | open any table → "Open guest view", any 10-digit number, code **123456** |

Open two browser windows (e.g. waiter + chef) to see live updates.

## 3. Staff app on your phone (Expo Go)

```bash
cd apps/mobile
cp .env.example .env          # set EXPO_PUBLIC_API_URL=http://<your laptop Wi-Fi IP>:4000
pnpm start                    # scan the QR with Expo Go (phone and laptop on the same Wi-Fi)
```

The app is on Expo SDK 58. If your Expo Go asks for another SDK, run `npx expo install --fix` in `apps/mobile`.
For the table QR codes to open on phones, set `PUBLIC_WEB_URL=http://<laptop IP>:5173` in `.env`.

## 4. Many restaurants (multi-tenant)

One database serves many restaurants. There are three kinds of address:

| Address | What it is |
|---|---|
| `dineos.scaleagee.com` (local `dineos.localhost:5173`) | the DineOS **product site**: home, Apply form, Find your restaurant. Not a restaurant |
| `platform-dineos.scaleagee.com` (local `platform-dineos.localhost:5174`) | our **platform panel** (apps/platform): requests pipeline, restaurants, features, users, audit |
| `<slug>-dineos.scaleagee.com` (local `demo-dineos.localhost:5173`) | one **restaurant** each. The demo restaurant is `demo-dineos...` |

Set `TENANT_SUFFIX`, `PRODUCT_HOST`, `PLATFORM_HOST`, `PLATFORM_JWT_SECRET`, `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` in `.env` (see `.env.example`). Reserved addresses: platform, customers, www, api, admin; demo is for the demo restaurant only.
New restaurants are not self-service: a restaurant applies on the product site, we move the request through the pipeline in the platform panel and press **Create restaurant** (it makes the restaurant, starter data from a template, the owner with a one-time password, and the DNS record when `CF_API_TOKEN` is set).
Locally use `TENANT_SUFFIX=-dineos.localhost` and open http://demo-dineos.localhost:5173 or http://xyz-dineos.localhost:5173 (plain http://localhost:5173 also opens demo after `pnpm db:seed`).

- New database: `pnpm db:push` then `pnpm db:seed` (restaurants "demo" and "xyz", the first platform admin, 3 sample requests).
- **Existing database** (before this change): run `pnpm db:tenants` first, then `pnpm db:push`. It is safe to run twice. It also gives every guest (customer) and one-time code a restaurant: a guest who visited several restaurants is split into one row per restaurant.
- Existing database without a platform admin: `pnpm platform:admin` (creates or resets it from `PLATFORM_ADMIN_EMAIL` / `PLATFORM_ADMIN_PASSWORD`). `db:tenants` also removes `dineos.scaleagee.com` from the restaurant addresses, because it is now the product site.
- Phone testing over a LAN IP: set `DEV_DEFAULT_SLUG=demo` in `.env` (works only when `NODE_ENV` is not `production`).
- Tests: `pnpm --filter @dineos/api test:flow` (API running, fresh seed) and `pnpm --filter @dineos/api test:migrate` (copies the database, stop the API first).
- nginx needs `proxy_set_header Host $host;` on `/api/` and `/ws`, plus a second server block for the platform panel (see `deploy/nginx.conf`).

## 5. Check it works

```bash
pnpm --filter @dineos/api test:flow   # with pnpm dev running and a fresh seed: 34 end-to-end checks
pnpm typecheck
pnpm db:reset                         # wipe and reseed
```

## Where the logic lives

`packages/core` (`@dineos/core`) holds all the logic that is not drawing: the API client, live updates, query keys, one hook per job (`useKitchenQueue`, `useClaimItems`, `useTables`, `usePayBill`...), permissions (`can`, `canSeeMoney`), formatting and the pure helpers the screens use. The web pages only draw and call these hooks; `pnpm lint` fails if a page imports the API client, calls `fetch` or uses `useQuery` directly. Core has no browser or React Native code, so the staff app can use it later. Web creates it once in `apps/web/src/app.tsx` with its own storage adapter (`apps/web/src/adapters.ts`).

## Each restaurant its own look

Every screen of the restaurant app has a name (`apps/web/src/screens.ts`). For each screen the app picks the first file that exists: `ui/tenants/<slug>/<Name>.tsx` (made only for one restaurant), then `ui/themes/<theme>/<Name>.tsx` (base, modern, classic), then `ui/base/<Name>.tsx`. Only the chosen file is downloaded. Screens take their data from `@dineos/core` hooks, so a new look never touches the logic.
Colours, font, corner radius and density are design tokens (`docs/design-tokens.md`); a restaurant's website (`/` and `/menu`) is filled from its landing content. The platform panel's **Look & website** tab sets the theme, tokens and content with a live preview; owners edit their website text and logo in Settings. Pictures are uploaded to `/uploads` (set `UPLOADS_DIR` to keep them elsewhere; nginx must proxy `/uploads`).
After adding or removing a theme or tenant screen run `pnpm ui:manifest` (the platform panel lists a restaurant's own screens from it). Checks: `pnpm test:tenants` (three restaurants must look different), `pnpm test:parity` (same actions behave the same), `pnpm test:bundle` (no restaurant downloads another's screens), `pnpm test:stale`.

## How the important rules work

- **Roles.** Owner and Manager see everything. Admin runs operations but the API strips every money field (`stripMoney` in `packages/shared`). Waiters only see and work their own tables. Chefs only see their station.
- **Orders.** Dish status is Placed → Cooking → Ready → Served. Guests can edit or cancel only while a dish is Placed; after that only the manager can void it.
- **Kitchen queue.** Every dish goes to its station. Chefs at a station share one queue (remake → running late → oldest). Start claims a dish with `SELECT … FOR UPDATE SKIP LOCKED`, so two chefs can never take the same dish. Each chef has a "max at once" limit.
- **Waiter alerts.** Food ready, guest calls and bill requests go to the table's waiter first. If nobody taps "On it" in 60 s, every on-duty waiter in that area sees it; after 120 s the manager does (timers in Shifts & Sections). First tap wins.
- **Live updates.** The API sends small events over `/ws`; screens refetch what they show.

## Not built yet

- SMS for the customer sign-in code (plug MSG91/Twilio into `apps/api/src/routes/guest.ts`; dev mode prints the code).
- Online payment (UPI/card are recorded as methods; no gateway).
- Google sign-in.
- Printing kitchen tickets.
