import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

/** Where uploaded images (logos, hero and gallery pictures) are kept: UPLOADS_DIR, or apps/api/uploads. Served at /uploads/<restaurant>/<file>. */
export const UPLOAD_DIR = resolve(process.env.UPLOADS_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'uploads'));
export const MAX_UPLOAD = 2 * 1024 * 1024;

export const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' } as const;
export type ImageExt = keyof typeof IMAGE_TYPES;

/** What the bytes really are (the file name and the browser's content type are not trusted). SVG is not accepted: it can carry scripts. */
export function sniff(b: Uint8Array): ImageExt | null {
  const at = (i: number, s: string) => [...s].every((ch, k) => b[i + k] === ch.charCodeAt(0));
  if (b[0] === 0x89 && at(1, 'PNG')) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'webp';
  if (at(0, 'GIF87a') || at(0, 'GIF89a')) return 'gif';
  return null;
}

export class UploadError extends Error { constructor(public status: 400 | 413, message: string) { super(message); } }

/** Saves an uploaded image for a restaurant and returns its public path, e.g. /uploads/3/k3f9...png */
export async function saveUpload(restaurantId: number, file: unknown): Promise<string> {
  if (!file || typeof file === 'string' || typeof (file as File).arrayBuffer !== 'function') throw new UploadError(400, 'Choose an image file');
  const f = file as File;
  if (f.size > MAX_UPLOAD) throw new UploadError(413, 'The image must be 2 MB or smaller');
  const bytes = new Uint8Array(await f.arrayBuffer());
  const ext = sniff(bytes);
  if (!ext) throw new UploadError(400, 'Use a PNG, JPG, WebP or GIF image');
  const dir = join(UPLOAD_DIR, String(restaurantId));
  await mkdir(dir, { recursive: true });
  const name = `${randomBytes(9).toString('base64url')}.${ext}`;
  await writeFile(join(dir, name), bytes, { flag: 'wx' }); // the name is random and chosen here; an existing file is never overwritten
  return `/uploads/${restaurantId}/${name}`;
}

const FILE_RE = /^[A-Za-z0-9_-]{8,40}\.(png|jpg|webp|gif)$/;

/** Deletes one picture of ONE restaurant: the path is built from the restaurant id given by the caller (never from the request) and a file name that has no slashes. */
export async function deleteUpload(restaurantId: number, file: string): Promise<boolean> {
  if (!FILE_RE.test(file) || !Number.isInteger(restaurantId) || restaurantId < 1) return false;
  try { await unlink(join(UPLOAD_DIR, String(restaurantId), file)); return true; } catch { return false; }
}

/** Does this address point at another restaurant's uploads? (A restaurant may only use its own pictures or outside web addresses.) */
export const isForeignUpload = (restaurantId: number, url: string | undefined | null) => {
  const m = url ? /^\/uploads\/(\d+)\//.exec(url) : null;
  return !!m && Number(m[1]) !== restaurantId;
};

export async function readUpload(restaurantId: string, file: string): Promise<{ bytes: Buffer; type: string } | null> {
  const m = FILE_RE.exec(file);
  if (!m || !/^\d{1,9}$/.test(restaurantId)) return null;
  try { return { bytes: await readFile(join(UPLOAD_DIR, restaurantId, file)), type: IMAGE_TYPES[m[1] as ImageExt] }; } catch { return null; }
}
