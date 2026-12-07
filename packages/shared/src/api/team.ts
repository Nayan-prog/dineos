// Response types for the /api/team endpoints (alerts, staff and shifts, restaurant settings, activity, stats).
// Routes annotate their replies with these (out<Type> / reply<Type>); @dineos/core hooks return them. Timestamps are ISO strings.
import type { Role, TaskKind } from '../index';
import type { Features } from '../features';
import type { BrandingTokens as Branding } from '../branding';
import type { Station } from './kitchen';

export type AlertStatus = 'open' | 'taken' | 'done';

/** When an unanswered alert moves on: to the area's waiters, then to the manager (seconds) */
export type TeamRules = { areaSecs: number; managerSecs: number };

/** A service alert: food ready, guest call, bill request */
export type Alert = {
  id: number; kind: TaskKind; detail: string;
  /** 0 = the table's waiter, 1 = the area, 2 = the manager too */
  level: number; status: AlertStatus; table: string; tableId: number; areaId: number | null;
  assignedTo: number | null; takenBy: number | null; createdAt: string; escalatedAt: string | null; sessionId: number | null;
  assignedName: string | null; takenName: string | null;
  /** I took this alert */
  mine: boolean;
  /** it is my own table's alert */
  ownTable: boolean;
};
/** GET /team/tasks */
export type AlertList = { rules: TeamRules; tasks: Alert[] };

/** The alert row itself, as returned by POST /team/tasks/:id/take and /done */
export type TeamTaskRow = {
  id: number; restaurantId: number; tableId: number; sessionId: number | null; areaId: number | null; kind: TaskKind; detail: string;
  assignedTo: number | null; level: number; status: AlertStatus; takenBy: number | null;
  createdAt: string; escalatedAt: string | null; takenAt: string | null; doneAt: string | null;
};

/** The shift fields of a staff member: where they work, how many dishes at once, on duty / break */
export type Shift = { stationId: number | null; areaId: number | null; maxParallel: number; onDuty: boolean; onBreak: boolean; active: boolean };

/** A staff member with today's counters and the tables of their section */
export type Staff = Shift & {
  id: number; name: string; phone: string; email: string | null; role: Role;
  cooking: number; doneToday: number; ordersToday: number;
  tables: { id: number; code: string }[];
};

/** A floor area as listed with the staff */
export type TeamArea = { id: number; restaurantId: number; name: string; sort: number };

/** GET /team/staff */
export type StaffList = { staff: Staff[]; stations: Station[]; areas: TeamArea[]; rules: TeamRules };

/** POST /team/staff */
export type TeamStaffCreated = { id: number; name: string; role: Role };

/** PATCH /team/staff/:id */
export type TeamShiftChange = { id: number; onBreak: boolean; maxParallel: number; stationId: number | null; areaId: number | null };

/** PUT /team/staff/:id/tables */
export type TeamOk = { ok: true };

/** GET and PATCH /team/restaurant: the restaurant's own row */
export type RestaurantSettings = {
  id: number; name: string; city: string; address: string; taxPercent: number; alertAreaSecs: number; alertManagerSecs: number;
  slug: string; status: 'active' | 'suspended' | 'deactivated'; features: Features; branding: Branding;
  dnsRecordId: string | null; plan: string; createdFromRequestId: number | null; createdAt: string;
};

/** One line of the activity log */
export type ActivityEntry = { id: number; restaurantId: number; staffId: number | null; kind: string; text: string; createdAt: string };
/** GET /team/activity */
export type ActivityList = ActivityEntry[];

/** GET /team/stats/me */
export type MyStats = { tablesServed: number; ordersTaken: number; avgServeMin: number };
