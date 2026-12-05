// @dineos/core: everything a screen needs that is not drawing. Platform-neutral (web and React Native).
export { createCore, type Core, type CoreOptions, type Me, type StaffSession, type GuestSaved } from './core';
export { CoreProvider, useCore } from './provider';
export { ApiError, type Api, type ApiOptions } from './client';
export type { Storage } from './storage';
export { qk } from './keys';
export { useLive, invalidateFor } from './live';
export { can, canSeeMoney, seesFullMoney, type Action } from './permissions';
export * from './format';
export type { QueryOpts } from './hooks/util';

export * from './hooks/session';
export * from './hooks/tenant';
export * from './hooks/dashboard';
export * from './hooks/orders';
export * from './hooks/kitchen';
export * from './hooks/floor';
export * from './hooks/team';
export * from './hooks/menu';
export * from './hooks/billing';
export * from './hooks/analytics';
export * from './hooks/manage';
export * from './hooks/guest';
export * from './hooks/notifications';
export * from './hooks/tick';
export * from './hooks/site';
export * from './public';

export * from './lib/chef';
export * from './lib/waiter';
export * from './lib/manager';
export * from './lib/managerMobile';
export * from './lib/guest';

// types from @dineos/shared
export type * from '@dineos/shared';
