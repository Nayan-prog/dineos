import type { WSContext } from 'hono/ws';
import type { LiveEvent } from '@dineos/shared';

/**
 * Rooms. EVERY room name starts with the restaurant id (r:<rid>:...), so a message sent to one restaurant's room can never reach another
 * restaurant's socket, even if two ids were ever to collide.
 *
 *   r:<rid>:team            owner / manager / admin screens of restaurant <rid>
 *   r:<rid>:station:<id>    chefs on station <id> of restaurant <rid>
 *   r:<rid>:waiters         every waiter of restaurant <rid> (alert hand-off)
 *   r:<rid>:staff:<id>      one staff member of restaurant <rid>
 *   r:<rid>:all             every signed-in staff member of restaurant <rid> (chefs included): menu, stock, settings, areas
 *   r:<rid>:session:<id>    the guests at one table session of restaurant <rid>
 *   r:<rid>:guests          every guest of restaurant <rid> that is signed in (menu and stock changes)
 */
const rooms = new Map<string, Set<WSContext>>();

export function join(room: string, ws: WSContext) {
  if (!rooms.has(room)) rooms.set(room, new Set());
  rooms.get(room)!.add(ws);
}

export function leaveAll(ws: WSContext) {
  for (const set of rooms.values()) set.delete(ws);
}

export function emit(roomsTo: string[], event: LiveEvent) {
  const msg = JSON.stringify(event);
  const sent = new Set<WSContext>();
  for (const r of roomsTo) {
    for (const ws of rooms.get(r) ?? []) {
      if (sent.has(ws)) continue;
      sent.add(ws);
      try { ws.send(msg); } catch { /* socket closed */ }
    }
  }
}

export const room = {
  team: (rid: number) => `r:${rid}:team`,
  station: (rid: number, sid: number) => `r:${rid}:station:${sid}`,
  waiters: (rid: number) => `r:${rid}:waiters`,
  staff: (rid: number, id: number) => `r:${rid}:staff:${id}`,
  session: (rid: number, id: number) => `r:${rid}:session:${id}`,
  /** every signed-in staff member of the restaurant (chefs included): for changes that every screen shows, like the menu */
  all: (rid: number) => `r:${rid}:all`,
  /** every signed-in guest of the restaurant */
  guests: (rid: number) => `r:${rid}:guests`,
};

/** The menu or stock changed: every staff screen and every guest menu of THIS restaurant refreshes */
export function emitMenuUpdated(rid: number) {
  emit([room.all(rid), room.guests(rid)], { type: 'menu.updated' });
}
