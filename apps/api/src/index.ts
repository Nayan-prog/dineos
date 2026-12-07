import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { HTTPException } from 'hono/http-exception';
import { serve } from '@hono/node-server';
import { createNodeWebSocket } from '@hono/node-ws';
import { eq } from 'drizzle-orm';
import { db, schema as s } from './db/client.js';
import { verify } from './lib/auth.js';
import { join, leaveAll, room } from './lib/live.js';
import { escalate } from './lib/service.js';
import { resolveTenant, tenantForHost } from './lib/tenant.js';
import { auth } from './routes/auth.js';
import { guest } from './routes/guest.js';
import { floor } from './routes/floor.js';
import { kitchen } from './routes/kitchen.js';
import { team } from './routes/team.js';
import { manage } from './routes/manage.js';
import { site } from './routes/site.js';
import { readUpload } from './lib/uploads.js';
import { publicApi } from './routes/public.js';
import { reply } from './lib/util.js';
import type { Tenant as TenantInfo } from '@dineos/shared';
import { platform } from './routes/platform.js';
import { otpStartupWarnings } from './lib/otp.js';
import { checkSecrets } from './lib/secrets.js';
import { isDemoSlug, purgeDemoRequests } from './lib/demo.js';

export const app = new Hono();
const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app });

app.use('*', logger());
app.use('/api/*', cors({ origin: (o) => o ?? '*', allowHeaders: ['Content-Type', 'Authorization'], allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'] }));

// every /api request belongs to one restaurant, found from the Host header.
// Exempt: the health check, /api/public (product site) and /api/platform (our panel); those two check their own host.
const hostless = (p: string) => p === '/api/health' || p === '/api/public' || p.startsWith('/api/public/') || p === '/api/platform' || p.startsWith('/api/platform/');
app.use('/api/*', (c, next) => (hostless(c.req.path) ? next() : resolveTenant(c, next)));

app.get('/api/health', (c) => c.json({ ok: true }));

// uploaded pictures (logos, hero and gallery images): public files with random names, served on every address
app.get('/uploads/:rid/:file', async (c) => {
  const f = await readUpload(c.req.param('rid'), c.req.param('file'));
  if (!f) return c.json({ error: 'Not found' }, 404);
  return new Response(new Uint8Array(f.bytes), { headers: { 'content-type': f.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
});
// who am I talking to: the restaurant behind this address (restaurant hosts only; the product and platform hosts have no restaurant, so they get 404)
app.get('/api/tenant', (c) => { const t = c.get('tenant'); return reply<TenantInfo>(c, { name: t.name, slug: t.slug, plan: t.plan, features: t.features, branding: t.branding, theme: t.theme, landing: t.landing, city: t.city, address: t.address, demo: isDemoSlug(t.slug) }); });
app.route('/api/site', site);
app.route('/api/public', publicApi);
app.route('/api/platform', platform);
app.route('/api/auth', auth);
app.route('/api/guest', guest);
app.route('/api/floor', floor);
app.route('/api/kitchen', kitchen);
app.route('/api/team', team);
app.route('/api/manage', manage);

/**
 * Live updates: connect to /ws?token=<jwt> on the restaurant's own address (the token must belong to that restaurant). The server only sends small events
 * ({ type: 'item.updated', ... }); clients refetch what they show.
 */
app.get('/ws', upgradeWebSocket(async (c) => {
  const t = c.req.query('token') ?? '';
  const tenant = await tenantForHost(c.req.header('host'));
  return {
    async onOpen(_e, ws) {
      try {
        if (!tenant) { ws.close(4004, 'restaurant not found'); return; }
        if (tenant.status !== 'active') { ws.close(4003, 'restaurant paused'); return; }
        const cl = await verify(t);
        if (cl.rid !== tenant.id) { ws.close(4003, 'wrong restaurant'); return; }
        if (cl.kind === 'guest') { join(room.session(cl.rid, cl.sessionId), ws); join(room.guests(cl.rid), ws); return; }
        join(room.staff(cl.rid, cl.sub), ws);
        join(room.all(cl.rid), ws);
        if (cl.role === 'waiter') join(room.waiters(cl.rid), ws);
        else if (cl.role === 'chef') {
          const [x] = await db.select({ stationId: s.staff.stationId }).from(s.staff).where(eq(s.staff.id, cl.sub));
          if (x?.stationId) join(room.station(cl.rid, x.stationId), ws);
        } else join(room.team(cl.rid), ws);
      } catch { ws.close(4001, 'unauthorized'); }
    },
    onClose(_e, ws) { leaveAll(ws); },
  };
}));

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  console.error(err);
  return c.json({ error: 'Something went wrong. Try again.' }, 500);
});
app.notFound((c) => c.json({ error: 'Not found' }, 404));

const port = Number(process.env.PORT ?? 4000);
checkSecrets();
otpStartupWarnings();
const server = serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, () => console.log(`DineOS API on http://localhost:${port}`));
injectWebSocket(server);

// alerts nobody took move on: table's waiter → area → manager
setInterval(() => { escalate().catch((e) => console.error('escalate', e)); }, 5000);

// demo applications (sent with "Fill with demo data") are deleted after 24 h, which frees their addresses: once at start, then hourly
const purge = () => { purgeDemoRequests().catch((e) => console.error('purge demo requests', e)); };
purge(); setInterval(purge, 60 * 60 * 1000);
