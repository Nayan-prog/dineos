# What refreshes what

How a change made on one device reaches every other screen, and which cached queries each change invalidates or updates.
Everything here lives in `packages/core` (`live.ts` for events, `hooks/*` for mutations) and the API routes that emit the events.
`pnpm test:stale` walks 10 real actions with two screens open each time and checks that both update within 2 seconds, with no reload.

Query keys come from `qk` (`packages/core/src/keys.ts`). A key is a prefix: `qk.dashboard()` also refreshes `dashboard(7)` and `dashboard(28)`; `['table']` is every table detail; `['bill']` is every open bill; `['g-session']` is a guest's session.

## Rooms (who hears what)

Every room name starts with the restaurant id, so nothing sent to one restaurant can reach another restaurant's sockets. Rooms are defined in `apps/api/src/lib/live.ts`; each socket joins its rooms when it connects (`apps/api/src/index.ts`), after its token and the address's restaurant have been checked against each other.

| Room | Restaurant key | Who is in it |
|---|---|---|
| `r:<rid>:team` | `rid` | owner, manager, admin screens |
| `r:<rid>:station:<id>` | `rid` | chefs of one station |
| `r:<rid>:waiters` | `rid` | every waiter (alert hand-off) |
| `r:<rid>:staff:<id>` | `rid` | one staff member |
| `r:<rid>:all` | `rid` | every signed-in staff member, chefs included (menu, stock, settings, areas) |
| `r:<rid>:session:<id>` | `rid` | the guests of one table session |
| `r:<rid>:guests` | `rid` | every signed-in guest (menu and stock changes) |

`pnpm --filter @dineos/api test:flow` opens seven sockets (demo chef, waiter, owner and guest; xyz owner, waiter and guest), changes the menu in one restaurant and checks that only that restaurant's sockets hear it, in both directions.

## 1. Live events → queries (`AFFECTS` in `live.ts`)

The API sends a small event over the WebSocket; the client refetches only the queries listed (after 150 ms, batched). Rooms decide who hears it.

| Event | Sent by (route / service) | Rooms | Invalidates |
|---|---|---|---|
| `order.created` | place order (staff, guest) | team, session, waiters, every station involved | orders, dashboard, kitchenQueue, tables, table, tasks, activity, myStats, g-session, bill |
| `item.updated` | claim, ready, release, remake, served, cancel (staff), change/cancel (guest) | team, that station, session, waiters | kitchenQueue, done, orders, dashboard, tables, table, activity, myStats, g-session, tasks, bill |
| `task.updated` | raise alert (food ready, call, bill), take, done, escalation | waiters, team | tasks, dashboard, activity, tables, table |
| `table.updated` | open session, **table edit (area, seats, QR, on/off)**, add table, pay, guest count, guest asks for bill | team (+ waiters, session where it matters) | tables, table, dashboard, orders, bills, bill, activity, myStats, g-session, staff |
| `staff.updated` | break / shift change, section change, **new staff member** | team, waiters (+ that station) | kitchenQueue, staff, me, tables, dashboard, tasks, activity |
| `menu.updated` (new) | **add / change dish, add category, stock in / out** | all (every signed-in staff member, chefs included) and guests (this restaurant only) | menu, stock, activity, g-table |
| `settings.updated` (new) | **restaurant settings saved** | all | settings, me, tenant, staff, dashboard |
| `areas.updated` (new) | **floor area added** | all | areas, tables |

Bold = gaps found by this audit (see section 4).

## 2. Mutations → queries (what the screen that did it refreshes at once)

These run in the acting screen as soon as the server answers. Other screens learn through the events above.

| Mutation (hook) | Optimistic update | Invalidates afterwards |
|---|---|---|
| `useClaimItems` | queue: waiting → cooking (rolled back on error) | afterService* |
| `useMarkReady` | queue: cooking → ready (rolled back) | afterService |
| `useUpdateItem().serve` | table detail: item → served (rolled back) | afterService |
| `useUpdateItem().cancel / release` | - | afterService |
| `usePlaceOrder`, `useSendOrder` | - | afterService |
| `useOpenSession` | - | afterService |
| `usePayBill` | - | afterService |
| `useTakeTask` | tasks: take → taken / done (rolled back) | tasks, tables, table, dashboard, activity |
| `useBreak` | me + queue chefs: onBreak (rolled back) | me, kitchenQueue, tables, tasks, staff, dashboard, activity |
| `useStockToggle` | - | stock, menu, activity, g-table |
| `useDishMutations` (create, update) | - | menu, stock |
| `useCategoryMutations.create` | - | menu, stock |
| `useStaffMutations` (create, update, assignTables) | - | staff, tables, kitchenQueue, dashboard, me, activity |
| `useSettings().save` | - | settings, me, tenant, staff, dashboard |
| `useAreas().add` | - | areas, tables |
| `useTableMutations` (create, update, newQr) | - | tables, table, dashboard |
| `useAddTable` | - | areas, then afterService |
| `useGuestActions` (guests, order, change / cancel item, bill) | - | g-session |
| `useLogin`, `usePinLogin`, `useLogout` | - | whole cache cleared (a different person) |

\* `afterService` = orders, dashboard, kitchenQueue, done, tables, table, tasks, activity, bills, bill, myStats.

## 3. Screens → queries (who needs what)

| Screen | Queries it shows |
|---|---|
| Manager: Dashboard | dashboard, tables, tasks, activity |
| Manager: Orders | orders, stations, dashboard |
| Manager: Kitchen display, Station queues | kitchenQueue(station), stations, dashboard |
| Manager: Tables, Table detail | tables, areas, table(id), bill(session) |
| Manager: Billing | bills, tables, dashboard |
| Manager: Menu | menu, stations |
| Manager: Staff, Shifts | staff, tables, settings, stations |
| Manager: Analytics, Settings | analytics, settings |
| Manager / chef: Notifications | tasks, activity |
| Waiter: Home, My tables, Table | me, tables, table(id), tasks, myStats |
| Waiter: Take order | menu, tables |
| Waiter: Alerts | tasks |
| Waiter: Orders, Bill | orders, table(id), bill(session) |
| Chef: Queue, Station, Ticket | kitchenQueue |
| Chef: Done | done |
| Chef: Stock | stock, menu |
| Guest | g-table (menu), g-session |

## 4. Audit result

Each event and mutation was checked against every screen in section 3 that shows the data it changes.

Gaps found and fixed:

| Gap | Effect before | Fix |
|---|---|---|
| Stock in / out sent `staff.updated` to team and waiters only | chefs' stock screen, waiters' order menu and the manager's menu stayed stale until the 30 s poll | new `menu.updated` event to every staff socket; invalidates menu and stock |
| Add / change dish, add category sent nothing | other screens never saw the new dish | `menu.updated` |
| Table edit (move to another area, seats, new QR) sent nothing | table lists on other devices were stale | `table.updated` to team and waiters |
| Add area sent nothing | area lists stale | `areas.updated` |
| Add staff sent nothing | staff list and shifts stale on other devices | `staff.updated` |
| Save settings sent nothing | alert timings and restaurant name stale | `settings.updated` |
| `staff.updated` did not refresh alerts or the activity log | a waiter going on break hands their alerts to the area; other waiters' alert lists did not change | added tasks, activity |
| `item.updated` / `order.created` did not refresh an open bill | a cancelled dish left the bill total stale | added `bill` |
| `table.updated` did not refresh staff | a table moved while the shifts screen was open | added `staff` |
| `useCategoryMutations` did not refresh stock; `useStaffMutations` did not refresh activity; `useStockToggle` did not refresh the guest menu | small stale spots on the acting screen | keys added |

Checked and fine: order placed, claim, ready, serve, cancel, release, alert raised / taken / done, break, pay, guest changes. Dashboard days (`dashboard(7)`, `dashboard(28)`) are covered by the `dashboard()` prefix.

Known limits (not gaps in keys):
- Guests hear their own table session's events and, since Phase 4.1, menu and stock changes of their restaurant (`menu.updated` → `g-table`), so a dish that runs out shows "Sold out" on an open guest menu within 2 s. If a guest still orders it, the server answers "Sorry, <dish> just ran out. Please remove it from your order and try again."
- If the socket drops silently, the 30 s safety refresh (`refetchQueries({ type: 'active' })`) catches up.
