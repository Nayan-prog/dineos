/**
 * Creates (or updates the password of) the platform panel's read-only demo account from PLATFORM_DEMO_EMAIL / PLATFORM_DEMO_PASSWORD. Safe to run twice.
 *   pnpm platform:demo-viewer
 * The panel's sign-in page offers it as "Try the panel (demo, read-only)" while demo mode is on (DEMO_SLUGS set). It can open every page and change nothing.
 */
import { sql } from './client.js';
import { upsertDemoViewer } from './demo-viewer.js';

try { console.log(await upsertDemoViewer()); } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
await sql.end();
