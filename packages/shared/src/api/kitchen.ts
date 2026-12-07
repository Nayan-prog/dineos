// Response types for the /api/kitchen endpoints. Routes annotate their replies with these (out<Type> / reply<Type>); @dineos/core hooks return them.
// Timestamps are ISO strings. Money keys are not present here (kitchen data has none).
import type { ItemStatus } from '../index';

/** A kitchen station (Tandoor, Curry...) */
export type Station = { id: number; restaurantId: number; name: string };

/** One dish line in a station queue (waiting, cooking or ready) */
export type KitchenItem = {
  id: number; orderId: number; area: string; guests: number; table: string; tableId: number; name: string; qty: number; guestNo: number;
  spice: string | null; options: string[]; note: string; status: ItemStatus; remake: boolean; prepMinutes: number;
  createdAt: string; claimedAt: string | null; readyAt: string | null; claimedBy: number | null;
  /** name of the chef cooking it */
  chef: string | null;
  waiterId: number | null;
  /** name of the table's waiter */
  waiter: string | null;
};

/** A chef at this station with how many dishes they are cooking now */
export type KitchenChef = { id: number; name: string; maxParallel: number; onBreak: boolean; onDuty: boolean; cooking: number };

/** What the other stations are doing on the same tables (for the ticket view) */
export type KitchenOther = { tableId: number; station: string; status: ItemStatus; n: number };

/** GET /kitchen/queue */
export type KitchenQueue = {
  station: Station;
  /** the signed-in chef's own capacity; null for managers */
  me: { id: number; maxParallel: number; onBreak: boolean } | null;
  chefs: KitchenChef[];
  others: KitchenOther[];
  waiting: KitchenItem[];
  cooking: KitchenItem[];
  ready: KitchenItem[];
};

/** GET /kitchen/stations */
export type StationList = Station[];

/** POST /kitchen/claim */
export type KitchenClaimResult = { claimed: number };

/** POST /kitchen/items/:id/ready, /release, /remake */
export type KitchenOk = { ok: true };

/** PATCH /kitchen/dishes/:id/stock */
export type KitchenStockChange = { id: number; available: boolean };

/** One dish a chef finished today */
export type DoneRow = {
  id: number; name: string; qty: number; table: string; tableId: number; prepMinutes: number;
  claimedAt: string | null; readyAt: string | null; waiter: string | null;
};
/** GET /kitchen/done */
export type DoneList = DoneRow[];

/** A dish on the stock screen */
export type StockRow = { id: number; name: string; veg: boolean; available: boolean; made: number };
/** GET /kitchen/stock */
export type StockList = { station: Station; dishes: StockRow[] };
