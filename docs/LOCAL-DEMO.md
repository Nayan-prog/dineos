# DineOS on your computer: demo cheat sheet

Everything here runs locally against the database `dineos_local` on your own PostgreSQL (port 5432). Nothing touches Supabase.

```
pnpm demo:reset     # drop and rebuild dineos_local with the demo data below (creates the database if it is missing)
pnpm dev            # api :4000, web :5173, platform :5174
```

`pnpm demo:reset` refuses to run on any database that is not on this computer. The test seed (`pnpm db:reset`) is separate and unchanged: the automated test scripts depend on it.

Addresses ending in `.localhost` open in Chrome, Edge and Firefox without any setup. Use the exact host names below: each restaurant is chosen by its address.

## Fill with demo data

Demo mode is one switch, `DEMO_SLUGS` in `.env` (here `demo,xyz,testcafe`). While it is set, forms show a small blue "Fill with demo data" link that fills them with sample values; you still press the form's own button. That covers:

- the product site: Apply (a new address such as `demo-cafe-4821`; the application is marked Demo and deleted after 24 h) and Find;
- the three restaurants: owner / manager / admin and waiter / chef sign-in, the guest's phone, code 123456, name and number of guests, dishes, tables, areas, staff, waiters' tables, settings and the website;
- the platform panel: the read-only demo viewer on the sign-in page, notes, creating a restaurant, adding a user and the Look editor.

Restaurants that are not in `DEMO_SLUGS`, such as one you create in the panel, never show the links. Empty `DEMO_SLUGS` switches everything off. The product site lists the demo restaurants and the panel under "Try the live demo".

## Links

| What | Link |
|---|---|
| Product site | http://dineos.localhost:5173 |
| Apply page | http://dineos.localhost:5173/apply |
| Find my restaurant | http://dineos.localhost:5173/find |
| **Platform panel** (our side) | http://platform-dineos.localhost:5174 |

| Restaurant | Website | Public menu | Owner / manager / admin sign-in | Waiter / chef sign-in |
|---|---|---|---|---|
| **demo** Spice Route (base theme) | http://demo-dineos.localhost:5173 | `/menu` | http://demo-dineos.localhost:5173/admin/login | http://demo-dineos.localhost:5173/staff |
| **xyz** Urban Tadka (modern theme) | http://xyz-dineos.localhost:5173 | `/menu` | http://xyz-dineos.localhost:5173/admin/login | http://xyz-dineos.localhost:5173/staff |
| **testcafe** Brew & Bite (classic theme) | http://testcafe-dineos.localhost:5173 | `/menu` | http://testcafe-dineos.localhost:5173/admin/login | http://testcafe-dineos.localhost:5173/staff |

(Plain http://localhost:5173 also opens the demo restaurant.)

### Table QR links (free tables, nobody is sitting there yet)

| Restaurant | Table | Link |
|---|---|---|
| demo | T3 (Main hall) | http://demo-dineos.localhost:5173/t/demo-t3 |
| demo | T8 (Terrace) | http://demo-dineos.localhost:5173/t/demo-t8 |
| xyz | U4 (Floor) | http://xyz-dineos.localhost:5173/t/xyz-u4 |
| xyz | U8 (Rooftop) | http://xyz-dineos.localhost:5173/t/xyz-u8 |
| testcafe | C4 (Indoor) | http://testcafe-dineos.localhost:5173/t/testcafe-c4 |
| testcafe | C7 (Courtyard) | http://testcafe-dineos.localhost:5173/t/testcafe-c7 |

Every table has a link of the form `/t/<restaurant>-<table code in lower case>`, for example `/t/demo-t5`. The tables that already have guests tonight are demo T1, T2, T7, P1; xyz U1, U2, U3, U7; testcafe C1, C2, C3, C6.

A guest signs in with any phone number. The one-time code is always **123456** in this setup.

## Logins

### Platform panel (http://platform-dineos.localhost:5174)

| Email | Password |
|---|---|
| admin@dineos.local | admin12345 |
| viewer@dineos.local | viewer-demo-2026 (read-only demo viewer: every page, no changes) |

### Spice Route (demo)

| Role | Sign in with | Password / PIN |
|---|---|---|
| Owner | owner@spiceroute.in | demo12345 |
| Manager | manager@spiceroute.in | demo12345 |
| Admin (no money screens) | admin@spiceroute.in | demo12345 |
| Waiter Priya Sharma (Main hall) | 9811100001 | PIN 1111 |
| Waiter Rahul Desai (Terrace) | 9811100002 | PIN 1111 |
| Waiter Neha Kulkarni (Private room) | 9811100003 | PIN 1111 |
| Chef Ravi Kumar (Tandoor) | 9812200001 | PIN 2222 |
| Chef Anita Shah (Curry) | 9812200002 | PIN 2222 |
| Chef Imran Shaikh (Bar) | 9812200003 | PIN 2222 |

### Urban Tadka (xyz), basic plan: analytics and shifts are off

| Role | Sign in with | Password / PIN |
|---|---|---|
| Owner | owner@urbantadka.in | xyz12345 |
| Manager | manager@urbantadka.in | xyz12345 |
| Admin | admin@urbantadka.in | xyz12345 |
| Waiter Sameer Ali (Floor) | 9821100001 | PIN 1111 |
| Waiter Tanya Shah (Floor) | 9821100002 | PIN 1111 |
| Waiter Omkar Jadhav (Rooftop) | 9821100003 | PIN 1111 |
| Chef Rohit Yadav (Tandoor) | 9822200001 | PIN 2222 |
| Chef Lata Pawar (Kitchen) | 9822200002 | PIN 2222 |
| Chef Faisal Qureshi (Bar) | 9822200003 | PIN 2222 |

### Brew & Bite (testcafe), cafe plan: no kitchen queue, shifts or analytics

| Role | Sign in with | Password / PIN |
|---|---|---|
| Owner | owner@brewandbite.in | cafe12345 |
| Manager | manager@brewandbite.in | cafe12345 |
| Admin | admin@brewandbite.in | cafe12345 |
| Waiter Alisha Khan (Indoor) | 9833100001 | PIN 1111 |
| Waiter Dhruv Menon (Indoor) | 9833100002 | PIN 1111 |
| Waiter Pallavi More (Courtyard) | 9833100003 | PIN 1111 |
| Chef Barista Joel (Coffee bar) | 9833200001 | PIN 2222 |
| Chef Sheetal Gokhale (Kitchen) | 9833200002 | PIN 2222 |
| Chef Baker Anwar (Bakery) | 9833200003 | PIN 2222 |

## What is in the data

- Each restaurant has a website (hero, about, hours, address, gallery pictures, highlighted dishes), areas, three kitchen stations, 8 to 12 tables, a 23 to 30 dish Indian menu with spice levels and options, and two dishes out of stock.
- 14 days of closed sessions, orders and paid bills, so the dashboard and analytics have a history. The numbers are the same every time you reset.
- Tonight, in each restaurant: four open tables in different states (a dish ready to serve, dishes cooking and waiting, a table that asked for the bill), one open pick-up alert and one bill request.
- The platform panel has five requests, one in each stage: applied, contacted (follow-up due today), planning, building, rejected, each with notes.
- Alerts that nobody takes climb from the table's waiter to the area (after 60 s) and then to the manager (after 120 s), so by the time you look, the demo alerts are usually already with the manager.

## Ten things to try

1. **Apply as a new restaurant.** Open http://dineos.localhost:5173/apply, fill in a name, owner, phone, email, and a web address such as `riverside`, and send it.
2. **Create it in the panel.** Sign in at http://platform-dineos.localhost:5174, open your new request, move it to *planning* and add a note, then create the restaurant from it (pick a starter menu and a plan). DNS is skipped locally. Its colours and theme can be changed afterwards in the restaurant's *Look* section of the panel. The restaurant opens at `riverside-dineos.localhost:5173`.
3. **Log in as its owner.** The panel shows the owner's first sign-in details after you create the restaurant. Use them at `http://riverside-dineos.localhost:5173/admin/login` and look around the empty restaurant.
4. **Compare the three themes.** Open the three websites and `/menu` pages, then sign in as each owner and compare the dashboards: Spice Route (base, amber on dark), Urban Tadka (modern, violet) and Brew & Bite (classic, warm light with a serif font).
5. **Try demo's owner on xyz.** At http://xyz-dineos.localhost:5173/admin/login enter `owner@spiceroute.in` / `demo12345`. It must fail: each restaurant has its own people.
6. **Place a guest order.** Open http://demo-dineos.localhost:5173/t/demo-t3, enter any phone, code `123456`, a name and the number of guests, pick dishes and place the order. Try a dish marked *Sold out*: it cannot be added.
7. **Watch it move: chef.** In a second window sign in at `/staff` as chef Ravi (9812200001, PIN 2222). Your order's tandoor dishes appear in his queue: claim them, then mark them ready.
8. **Watch it move: waiter and dashboard.** In a third window sign in as waiter Priya (9811100001, PIN 1111): a pick-up alert for T3 appears; take it and mark the dish served. Keep the owner dashboard open in a fourth window: the order, the alert and the table state change without reloading.
9. **Turn a feature off.** In the panel open Spice Route, switch off *Analytics*, then reload the owner's dashboard: the Analytics page is gone. Switch it back on.
10. **Suspend a restaurant.** In the panel suspend Urban Tadka. Its website, owner sign-in and staff screens now show the paused message, while the other two restaurants carry on. Make it active again when you are done.

## Start over

`pnpm demo:reset` wipes `dineos_local` and rebuilds everything above. Stop `pnpm dev` first if you want a clean reset (open connections do not block it, but the running API will keep stale caches for about a minute).
