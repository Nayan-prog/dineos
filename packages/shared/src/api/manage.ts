// Response types for the manager endpoints (dashboard, analytics, menu editing, customers).
// They describe the full owner/manager reply; for admin the money keys are simply missing.
import type { ItemStatus } from '../index';

export type DashboardAttention = { kind: string; text: string };
export type DashboardKpis = {
  revenue: number; bills: number; orders: number; avgPrepMinutes: number; occupied: number; tables: number;
  prevOrders: number; openOrders: number; targetPrepMinutes: number; guests: number; seats: number;
  /** only for roles that may see money; null when there is nothing to compare with */
  revenueChangePct?: number | null;
};
/** open dishes by status, plus how many dishes of closed tables were served */
export type DashboardPipeline = Partial<Record<ItemStatus, number>> & { billed: number };
export type DashboardDish = { name: string; veg: boolean; station: string; total: number; done: number | null; cooking: number };
export type DashboardChef = {
  id: number; name: string; station: string; stationId: number | null; maxParallel: number; onBreak: boolean;
  done: number; cooking: number; avg: number; load: number;
};
export type DashboardNextItem = { table: string; qty: number; name: string; minutes: number; remake: boolean };
export type DashboardStation = {
  id: number; name: string; waiting: number; cooking: number; ready: number; oldestWaitMin: number; late: number;
  chefsOnDuty: number; chefsTotal: number; next: DashboardNextItem[];
};
/** GET /manage/dashboard?days=1|7|28 */
export type Dashboard = {
  range: { days: number; compare: string };
  attention: DashboardAttention[];
  kpis: DashboardKpis;
  pipeline: DashboardPipeline;
  dishes: DashboardDish[];
  chefs: DashboardChef[];
  queues: { stationId: number; n: number }[];
  stations: DashboardStation[];
  managerAlerts: number;
  hourly: { h: number; revenue: number }[];
};

/** GET /manage/analytics (last 7 days) */
export type Analytics = {
  days: { day: string; d: string; revenue: number; bills: number }[];
  top: { name: string; qty: number; revenue: number }[];
  methods: { method: string; revenue: number; n: number }[];
};

/** A menu category record (GET/POST /manage/categories) */
export type Category = { id: number; restaurantId: number; name: string; sort: number };

/** A dish row as stored (POST/PATCH /manage/dishes) */
export type DishRecord = {
  id: number; restaurantId: number; categoryId: number; stationId: number; name: string; description: string;
  price: number; veg: boolean; prepMinutes: number; options: string[]; hasSpice: boolean; available: boolean; createdAt: string;
};

/** GET /manage/customers */
export type Customer = { id: number; name: string; phone: string; visits: number; spend: number };

// ---------- the restaurant's website and pictures ----------
import type { BrandingTokens, LandingContent, Theme } from '../branding';
/** POST /api/manage/upload: where the picture was saved (a path on the same address) */
export type UploadResult = { url: string };
/** PATCH /api/manage/website: the website content after the change */
export type WebsiteResult = { landing: LandingContent; logoUrl: string | null };
/** One screen set (a theme, or one restaurant's own overrides) and the screens it replaces */
export type UiScreenSet = { name: string; screens: string[] };
/** GET /api/platform/tenants/:id/look */
export type LookResult = { theme: Theme; branding: BrandingTokens; landing: LandingContent; url: string; overrides: string[]; themes: UiScreenSet[] };
