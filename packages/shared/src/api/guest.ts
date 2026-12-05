// Response types for the customer QR flow (/guest/...).
import type { ItemStatus } from '../index';
import type { MenuCategory } from './floor';

/** GET /guest/table/:qr */
export type GuestTable = {
  table: { id: number; code: string; seats: number };
  restaurant: { name: string; city: string; address: string; taxPercent: number };
  menu: MenuCategory[];
};
/** POST /guest/table/:qr/start */
export type GuestStartResult = { sent: boolean; knownName: string | null; devCode?: string };
/** POST /guest/table/:qr/verify */
export type GuestVerifyResult = {
  token: string; customer: { name: string; phone: string }; needsName: boolean; needsGuests: boolean; sessionId: number;
};
/** POST /guest/me/name, /guests, /call, /bill and DELETE /guest/me/items/:id */
export type GuestOk = { ok: true };
/** POST /guest/me/orders */
export type GuestOrderResult = { orderId: number };
export type GuestItem = {
  id: number; dishId: number; name: string; veg: boolean; qty: number; guestNo: number; spice: string | null;
  options: string[]; note: string; unitPrice: number; status: ItemStatus; createdAt: string;
};
export type GuestTotals = { subtotal: number; tax: number; total: number };
/** GET /guest/me/session */
export type GuestSession = {
  session: { id: number; status: 'open' | 'billing' | 'closed'; guestCount: number };
  table: string;
  items: GuestItem[];
  totals: GuestTotals;
  taxPercent: number;
  paid: boolean;
};
/** PATCH /guest/me/items/:id: the changed dish row as stored */
export type GuestItemRecord = {
  id: number; restaurantId: number; orderId: number; sessionId: number; dishId: number; stationId: number; qty: number; guestNo: number;
  spice: string | null; options: string[]; note: string; unitPrice: number; status: ItemStatus; remake: boolean;
  claimedBy: number | null; claimedAt: string | null; readyAt: string | null; servedAt: string | null; createdAt: string;
};
