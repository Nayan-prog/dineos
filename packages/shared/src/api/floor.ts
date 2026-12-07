// Response types for the floor endpoints (tables, sessions, orders, menu, bills). Routes annotate their replies with these
// (out<Type> / reply<Type>) and @dineos/core hooks return them. They describe the full owner/manager reply;
// admin and chef get the same shape without the money keys. Timestamps are ISO strings.
import type { ItemStatus } from '../index';

export type FloorSessionStatus = 'open' | 'billing' | 'closed';
export type FloorTableShape = 'round' | 'square' | 'long';
/** Where a table is in its meal */
export type FloorTableState = 'free' | 'seated' | 'eating' | 'ready' | 'served' | 'billing';

/** A floor area (Main hall, Terrace...) */
export type Area = { id: number; restaurantId: number; name: string; sort: number };

/** A dish on the menu */
export type Dish = {
  id: number; restaurantId: number; categoryId: number; stationId: number; name: string; description: string;
  /** paise */
  price: number; veg: boolean; prepMinutes: number; options: string[]; hasSpice: boolean; available: boolean; createdAt: string;
};
/** A menu category with its dishes */
export type MenuCategory = { id: number; restaurantId: number; name: string; sort: number; dishes: Dish[] };
export type MenuList = MenuCategory[];

/** One row of the floor overview */
export type Table = {
  id: number; code: string; seats: number; shape: FloorTableShape; areaId: number; area: string; state: FloorTableState;
  waiterId: number | null; waiter: string | null; sessionId: number | null; guests: number; openedAt: string | null;
  /** dishes that are not cancelled */
  items: number; ready: number; amount: number;
};
export type TableList = { tables: Table[]; summary: { tables: number; occupied: number; seats: number; guests: number } };

/** A table as stored, with the link its QR code opens (reply of add table / change table) */
export type FloorTableRecord = {
  id: number; restaurantId: number; areaId: number; code: string; seats: number; shape: FloorTableShape; qrToken: string; active: boolean; createdAt: string; qrUrl: string;
};

/** A table session (guests seated at a table) */
export type Session = {
  id: number; restaurantId: number; tableId: number; customerId: number | null; waiterId: number | null; guestCount: number;
  status: FloorSessionStatus; openedAt: string; closedAt: string | null;
};

/** One dish on a table's dashboard */
export type FloorTableItem = {
  id: number; name: string; veg: boolean; qty: number; guestNo: number; spice: string | null; options: string[]; note: string;
  unitPrice: number; status: ItemStatus; createdAt: string; chef: string | null;
};
export type FloorTotals = { subtotal: number; tax: number; total: number };
/** Table dashboard: QR, current guests, every dish with its status, totals */
export type TableDetail = {
  today: { turns: number; amount: number };
  table: FloorTableRecord & { area: string; waiter: string | null };
  session: (Session & { customer: { name: string; phone: string; visits: number } | null }) | null;
  items: FloorTableItem[];
  totals: FloorTotals | null;
};

/** One dish line in the live order list */
export type OrderItem = {
  id: number; orderId: number; sessionId: number; tableId: number; table: string; name: string; qty: number; guestNo: number; note: string; spice: string | null;
  status: ItemStatus; station: string; unitPrice: number; createdAt: string; chef: string | null; placedBy: 'customer' | 'staff';
};
export type OrderList = OrderItem[];
/** A placed order (reply of take order) */
export type Order = { orderId: number; items: number };

/** Bill preview of a table session */
export type Bill = { lines: { name: string; qty: number; unitPrice: number }[]; subtotal: number; tax: number; total: number; taxPercent: number; status: FloorSessionStatus };
export type PayResult = { total: number };
/** A paid bill in the billing list */
export type PaidBill = { id: number; table: string; total: number; subtotal: number; tax: number; discount: number; method: string; paidAt: string; guests: number };
export type BillList = PaidBill[];

export type FloorOk = { ok: true };
