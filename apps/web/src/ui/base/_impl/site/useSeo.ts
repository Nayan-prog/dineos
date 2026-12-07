import { useEffect } from 'react';

export type SeoInput = { title: string; description?: string; image?: string; /** 'restaurant.restaurant' (default) or 'website' */ type?: string; /** path of this page, for og:url (default: the current path) */ path?: string; /** JSON-LD Restaurant data; omit for pages that are not about the restaurant itself */ restaurant?: { name: string; address?: string; telephone?: string } };

const absolute = (u: string) => { try { return new URL(u, location.origin).href; } catch { return u; } };

function setMeta(attr: 'name' | 'property', key: string, value: string | undefined, created: HTMLElement[]) {
  const sel = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(sel);
  if (!value) { if (el && created.includes(el)) el.remove(); return; }
  if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); created.push(el); }
  el.setAttribute('content', value);
}

/**
 * Sets the page title and the tags that search engines and link previews read: description, Open Graph, Twitter card and a JSON-LD
 * Restaurant block. Tags are created or updated in <head>; the previous title is put back when the screen goes away.
 * Screens and themes call it as: useSeo({ title, description, image, path })
 */
export function useSeo({ title, description, image, type = 'restaurant.restaurant', path, restaurant }: SeoInput) {
  useEffect(() => {
    const prevTitle = document.title;
    const created: HTMLElement[] = [];
    document.title = title;
    const img = image ? absolute(image) : undefined;
    setMeta('name', 'description', description, created);
    setMeta('property', 'og:title', title, created);
    setMeta('property', 'og:description', description, created);
    setMeta('property', 'og:image', img, created);
    setMeta('property', 'og:type', type, created);
    setMeta('property', 'og:url', absolute(path ?? location.pathname), created);
    setMeta('property', 'og:site_name', restaurant?.name ?? title, created);
    setMeta('name', 'twitter:card', img ? 'summary_large_image' : 'summary', created);
    let ld: HTMLScriptElement | null = null;
    if (restaurant) {
      ld = document.createElement('script');
      ld.type = 'application/ld+json';
      ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Restaurant', name: restaurant.name, ...(restaurant.address ? { address: restaurant.address } : {}), ...(restaurant.telephone ? { telephone: restaurant.telephone } : {}), ...(img ? { image: img } : {}), url: absolute(path ?? '/') });
      document.head.appendChild(ld);
    }
    return () => { document.title = prevTitle; created.forEach((e) => e.remove()); ld?.remove(); };
  }, [title, description, image, type, path, restaurant?.name, restaurant?.address, restaurant?.telephone]);
}
