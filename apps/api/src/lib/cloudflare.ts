/**
 * DNS for new restaurants: one proxied A record "<slug>-dineos" in the scaleagee.com zone.
 * Safety: this file can only create records whose name ends with "-dineos" (or "-dineos.scaleagee.com"), and only delete
 * a record after reading it back and seeing that its name is one of ours. It never lists or edits other records.
 */
const API = 'https://api.cloudflare.com/client/v4';
const ZONE_NAME = 'scaleagee.com';
const OURS = /^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?-dineos(\.scaleagee\.com)?$/;

export const dnsEnabled = () => !!process.env.CF_API_TOKEN && !!process.env.CF_ZONE_ID;
const headers = () => ({ authorization: `Bearer ${process.env.CF_API_TOKEN}`, 'content-type': 'application/json' });

/** name must look like "<slug>-dineos" (optionally with .scaleagee.com) or we refuse to touch it */
export function assertOurName(name: string) {
  if (!OURS.test(name.toLowerCase())) throw new Error(`Refusing DNS name "${name}": only <slug>-dineos records are managed here`);
}

/** Creates <slug>-dineos -> DINEOS_SERVER_IP (proxied). Returns the record id, or null when DNS is not configured (local development). */
export async function createDnsRecord(slug: string): Promise<string | null> {
  const name = `${slug}-dineos`;
  assertOurName(name);
  if (!dnsEnabled()) { console.log(`DNS skipped (dev): ${name}.${ZONE_NAME}`); return null; }
  const ip = process.env.DINEOS_SERVER_IP;
  if (!ip) throw new Error('DINEOS_SERVER_IP is not set');
  const res = await fetch(`${API}/zones/${process.env.CF_ZONE_ID}/dns_records`, {
    method: 'POST', headers: headers(), body: JSON.stringify({ type: 'A', name, content: ip, proxied: true, ttl: 1, comment: 'DineOS restaurant' }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) throw new Error(json.errors?.[0]?.message ?? `Cloudflare answered ${res.status}`);
  return json.result.id as string;
}

/** Deletes one of our records by id (checks its name first). */
export async function deleteDnsRecord(id: string): Promise<void> {
  if (!dnsEnabled()) { console.log('DNS skipped (dev): delete'); return; }
  const url = `${API}/zones/${process.env.CF_ZONE_ID}/dns_records/${encodeURIComponent(id)}`;
  const got: any = await fetch(url, { headers: headers() }).then((r) => r.json()).catch(() => ({}));
  const name: string = got?.result?.name ?? '';
  assertOurName(name); // the record we read back must be <slug>-dineos.scaleagee.com
  const res = await fetch(url, { method: 'DELETE', headers: headers() });
  if (!res.ok) throw new Error(`Cloudflare answered ${res.status}`);
}
