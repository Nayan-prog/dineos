/** Creates the local demo database if it is missing (pnpm demo:reset runs this first). Only ever on a database on this computer. */
import postgres from 'postgres';
import { DATABASE_URL } from './client.js';

const url = new URL(DATABASE_URL);
if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname)) {
  console.error(`demo:reset only works on a local database (this one is on ${url.hostname}). Nothing was changed.`);
  process.exit(1);
}
const name = url.pathname.slice(1);
if (!/^[a-z0-9_]+$/.test(name)) { console.error('The database name must be lowercase letters, digits and underscores.'); process.exit(1); }
url.pathname = '/postgres';
const admin = postgres(url.toString(), { max: 1, onnotice: () => {} });
const exists = await admin`select 1 from pg_database where datname = ${name}`;
if (exists.length) console.log(`database ${name} exists`);
else { await admin.unsafe(`create database ${name}`); console.log(`database ${name} created`); }
await admin.end();
