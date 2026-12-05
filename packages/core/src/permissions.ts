import type { Role } from '@dineos/shared';

/** Who may see money. The API removes money fields for the others; the screens use this to hide the empty spaces. */
export const canSeeMoney = (role: Role | string | null | undefined): boolean => role === 'owner' || role === 'manager' || role === 'waiter';
/** Owner and manager see the full money screens (billing, analytics). A waiter sees a bill only to take payment. */
const FULL_MONEY: string[] = ['owner', 'manager'];

export type Action =
  | 'viewBilling' | 'viewAnalytics' | 'editMenu' | 'editStaff' | 'editSettings' | 'editShifts' | 'editTables' | 'voidItem'
  | 'releaseItem' | 'takeOrder' | 'payBill' | 'claimItems' | 'markReady' | 'toggleStock' | 'handleAlerts' | 'viewKitchen' | 'viewAllTables'
  | 'giveDiscount' | 'addDish' | 'addManagers' | 'editRestaurant' | 'assignSections';

// Add new actions here (and to the Action type above). Keep one line per action.
const RULES: Record<Action, Role[]> = {
  viewBilling: ['owner', 'manager'],
  viewAnalytics: ['owner', 'manager'],
  editMenu: ['owner', 'manager', 'admin'],
  editStaff: ['owner', 'manager', 'admin'],
  editSettings: ['owner', 'manager', 'admin'],
  editShifts: ['owner', 'manager', 'admin'],
  editTables: ['owner', 'manager', 'admin'],
  voidItem: ['owner', 'manager', 'admin'],
  releaseItem: ['owner', 'manager', 'admin'],
  takeOrder: ['owner', 'manager', 'waiter'],
  payBill: ['owner', 'manager', 'waiter'],
  claimItems: ['chef'],
  markReady: ['chef', 'owner', 'manager', 'admin'],
  toggleStock: ['chef', 'owner', 'manager', 'admin'],
  handleAlerts: ['owner', 'manager', 'admin', 'waiter'],
  viewKitchen: ['owner', 'manager', 'admin', 'chef'],
  viewAllTables: ['owner', 'manager', 'admin'],
  giveDiscount: ['owner', 'manager', 'admin'],
  addDish: ['owner', 'manager'],
  addManagers: ['owner', 'manager'],
  editRestaurant: ['owner', 'manager'],
  assignSections: ['owner', 'manager', 'admin', 'waiter'],
};

/** can('manager', 'editMenu'): what each role may do (the API enforces the same rules; this only decides what to show) */
export const can = (role: Role | string | null | undefined, action: Action): boolean => !!role && (RULES[action] as string[]).includes(role);
export const seesFullMoney = (role: string | null | undefined) => !!role && FULL_MONEY.includes(role);
