import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DemoFill, demoBranding, demoLanding, writeProps } from '../demo';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_TOKENS, DENSITIES, FONTS, RADII, THEMES, contrastRatio, readableOn,
  type BrandingTokens, type LandingContent, type LookResult, type Theme,
} from '@dineos/shared';
import { api } from '../api';
import { btn, btnGhost, Empty, input, label, Section } from '../ui';

type Social = NonNullable<LandingContent['social']>;
type ColorKey = 'primary' | 'accent' | 'background' | 'surface' | 'text';
const COLORS: [ColorKey, string][] = [['primary', 'Primary (buttons, active tabs)'], ['accent', 'Accent (links, small highlights)'], ['background', 'Background'], ['surface', 'Surface (cards, inputs)'], ['text', 'Text']];

const THEME_INFO: Record<Theme, string> = {
  base: 'The DineOS default: sidebar for managers, plain landing page.',
  modern: 'Top navigation for managers, big number cards, full-bleed hero on the website.',
  classic: 'Centred serif website with a two-column menu card.',
};

/** Drops empty values so "left blank" means "use the default" */
const cleanBranding = (b: BrandingTokens): BrandingTokens => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined && v !== '')) as BrandingTokens;
const cleanLanding = (l: LandingContent): LandingContent => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(l)) {
    if (v === undefined || v === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (k === 'social') { const s = Object.fromEntries(Object.entries(v as Social).filter(([, x]) => x)); if (Object.keys(s).length) out[k] = s; continue; }
    out[k] = v;
  }
  return out as LandingContent;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Small drawings of what each theme looks like */
function Thumb({ theme }: { theme: Theme }) {
  const line = '#3a3a40', fill = '#232327', hi = '#7db0f9';
  return (
    <svg viewBox="0 0 120 76" className="w-full h-auto block" aria-hidden="true">
      <rect width="120" height="76" fill="#0b0b0c" />
      {theme === 'base' && <>
        <rect x="0" y="0" width="26" height="76" fill="#111113" /><rect x="5" y="8" width="16" height="3" fill={hi} /><rect x="5" y="16" width="16" height="3" fill={line} /><rect x="5" y="22" width="16" height="3" fill={line} /><rect x="5" y="28" width="16" height="3" fill={line} />
        <rect x="34" y="8" width="50" height="6" fill="#f2f2f3" /><rect x="34" y="20" width="76" height="3" fill={line} /><rect x="34" y="28" width="76" height="3" fill={line} /><rect x="34" y="36" width="60" height="3" fill={line} />
        <rect x="34" y="48" width="24" height="16" fill={fill} /><rect x="62" y="48" width="24" height="16" fill={fill} /><rect x="90" y="48" width="20" height="16" fill={fill} />
      </>}
      {theme === 'modern' && <>
        <rect x="0" y="0" width="120" height="9" fill="#111113" /><rect x="6" y="3" width="14" height="3" fill="#f2f2f3" /><rect x="60" y="3" width="10" height="3" fill={line} /><rect x="74" y="3" width="10" height="3" fill={line} /><rect x="88" y="3" width="10" height="3" fill={hi} />
        <rect x="0" y="9" width="120" height="34" fill="#17353a" /><rect x="10" y="20" width="56" height="7" fill="#f2f2f3" /><rect x="10" y="31" width="38" height="3" fill="#9ab" /><rect x="10" y="37" width="18" height="4" fill={hi} />
        <rect x="8" y="50" width="30" height="20" fill={fill} /><rect x="45" y="50" width="30" height="20" fill={fill} /><rect x="82" y="50" width="30" height="20" fill={fill} /><rect x="12" y="56" width="14" height="7" fill={hi} />
      </>}
      {theme === 'classic' && <>
        <rect width="120" height="76" fill="#f4eee2" /><rect x="40" y="6" width="40" height="6" fill="#2b2118" /><rect x="30" y="15" width="60" height="2" fill="#a08c70" /><line x1="20" y1="22" x2="100" y2="22" stroke="#a08c70" strokeWidth=".6" />
        <rect x="14" y="28" width="40" height="3" fill="#2b2118" /><rect x="14" y="35" width="40" height="2" fill="#a08c70" /><rect x="14" y="41" width="40" height="3" fill="#2b2118" /><rect x="14" y="48" width="40" height="2" fill="#a08c70" /><rect x="14" y="54" width="40" height="3" fill="#2b2118" />
        <rect x="66" y="28" width="40" height="3" fill="#2b2118" /><rect x="66" y="35" width="40" height="2" fill="#a08c70" /><rect x="66" y="41" width="40" height="3" fill="#2b2118" /><rect x="66" y="48" width="40" height="2" fill="#a08c70" /><rect x="66" y="54" width="40" height="3" fill="#2b2118" />
        <line x1="60" y1="26" x2="60" y2="62" stroke="#a08c70" strokeWidth=".6" />
      </>}
    </svg>
  );
}

function Field({ children, text }: { children: ReactNode; text: string }) { return <label className={label}>{text}{children}</label>; }

/** one upload button that gives back the new address */
function useUpload(id: number) {
  return useMutation({
    mutationFn: async (file: File) => { const f = new FormData(); f.append('file', file); return api<{ url: string }>(`/tenants/${id}/upload`, { body: f }); },
  });
}

function ColorField({ k, text, value, onChange }: { k: ColorKey; text: string; value: string | undefined; onChange: (v: string | undefined) => void }) {
  const shown = value ?? DEFAULT_TOKENS[k];
  return (
    <div className={label}>
      <span>{text}</span>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={text} className="w-11 h-11 p-0 border border-edge rounded-[10px] bg-transparent" value={shown} onChange={(e) => onChange(e.target.value)} />
        <input className={input} value={value ?? ''} placeholder={DEFAULT_TOKENS[k]} maxLength={7} onChange={(e) => onChange(e.target.value.trim() === '' ? undefined : e.target.value.trim())} />
      </div>
    </div>
  );
}

const ratio = (a: string, b: string) => (/^#[0-9a-fA-F]{6}$/.test(a) && /^#[0-9a-fA-F]{6}$/.test(b) ? contrastRatio(a, b) : null);
function Contrast({ what, r }: { what: string; r: number | null }) {
  if (r === null) return <div className="text-dim text-[12.5px]">{what}: enter a full colour like #3b82f6</div>;
  const pass = r >= 4.5;
  return <div className={'text-[12.5px] ' + (pass ? 'text-green' : 'text-amber')}>{what}: {r.toFixed(1)}:1 {pass ? 'AA ok' : 'below AA (4.5:1)'}</div>;
}

export function RestaurantLook({ id }: { id: number }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['look', id], queryFn: () => api<LookResult>(`/tenants/${id}/look`) });
  const [theme, setTheme] = useState<Theme>('base');
  const [branding, setBranding] = useState<BrandingTokens>({});
  const [landing, setLanding] = useState<LandingContent>({});
  const [dishIds, setDishIds] = useState('');
  const [page, setPage] = useState('/');
  const [msg, setMsg] = useState('');
  const loaded = useRef(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const upload = useUpload(id);

  // fill the form once from the saved look
  useEffect(() => {
    if (!q.data || loaded.current) return;
    loaded.current = true;
    setTheme(q.data.theme); setBranding(q.data.branding); setLanding(q.data.landing); setDishIds((q.data.landing.highlightDishIds ?? []).join(', '));
  }, [q.data]);

  const draftLanding = useMemo(() => cleanLanding({ ...landing, highlightDishIds: dishIds.split(/[\s,]+/).map(Number).filter((n) => Number.isInteger(n) && n > 0) }), [landing, dishIds]);
  const draftBranding = useMemo(() => cleanBranding(branding), [branding]);
  const saved = q.data;
  const dirty = !!saved && (theme !== saved.theme || !same(draftBranding, cleanBranding(saved.branding)) || !same(draftLanding, cleanLanding(saved.landing)));

  const save = useMutation({
    mutationFn: () => api<LookResult>(`/tenants/${id}/look`, { method: 'PATCH', body: { theme, branding: draftBranding, landing: draftLanding } }),
    onSuccess: (r) => { qc.setQueryData(['look', id], r); qc.invalidateQueries({ queryKey: ['audit'] }); setMsg('Saved. The restaurant shows it now.'); },
    onError: (e) => setMsg((e as Error).message),
  });

  // live preview: send the unsaved look to the restaurant page in the iframe
  const origin = useMemo(() => { try { return saved ? new URL(saved.url).origin : null; } catch { return null; } }, [saved]);
  const send = () => { if (origin && frame.current?.contentWindow) frame.current.contentWindow.postMessage({ type: 'dineos-preview', theme, branding: draftBranding, landing: draftLanding }, origin); };
  useEffect(() => { const t = setTimeout(send, 150); return () => clearTimeout(t); }, [theme, draftBranding, draftLanding, origin]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!saved) return <Empty text={q.isError ? 'Could not load' : 'Loading…'} />;

  const setB = (k: keyof BrandingTokens, v: unknown) => { setMsg(''); setBranding((b) => ({ ...b, [k]: v === undefined || v === '' ? undefined : v })); };
  const setL = (k: keyof LandingContent, v: unknown) => { setMsg(''); setLanding((l) => ({ ...l, [k]: v })); };
  const setSocial = (k: keyof Social, v: string) => { setMsg(''); setLanding((l) => ({ ...l, social: { ...(l.social ?? {}), [k]: v } })); };
  const pick = async (file: File | undefined, done: (url: string) => void) => { if (!file) return; setMsg(''); try { done((await upload.mutateAsync(file)).url); } catch (e) { setMsg((e as Error).message); } };

  const primary = branding.primary ?? DEFAULT_TOKENS.primary, bg = branding.background ?? DEFAULT_TOKENS.background, fg = branding.text ?? DEFAULT_TOKENS.text;
  const gallery = landing.gallery ?? [];
  const themeScreens = (t: Theme) => saved.themes.find((x) => x.name === t)?.screens ?? [];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,420px)] gap-10 phone:grid-cols-1 phone:gap-0">
      <div>
        <Section title="Theme">
          <div className="grid grid-cols-3 gap-3 phone:grid-cols-1">
            {THEMES.map((t) => (
              <button key={t} type="button" onClick={() => { setMsg(''); setTheme(t); }} aria-pressed={theme === t}
                className={'text-left p-2 rounded-[12px] border bg-transparent ' + (theme === t ? 'border-blue' : 'border-edge')}>
                <Thumb theme={t} />
                <div className="mt-2 font-semibold capitalize flex justify-between"><span>{t}</span>{theme === t && <span className="text-blue text-[12.5px]">Selected</span>}</div>
                <div className="text-muted text-[12.5px] mt-0.5">{THEME_INFO[t]}</div>
                <div className="text-dim text-[12px] mt-1">{t === 'base' ? 'Replaces no screens' : `Replaces: ${themeScreens(t).join(', ') || 'none yet'}`}</div>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Branding" right={<button type="button" className={btnGhost + ' !h-8 !px-3 text-[12.5px]'} onClick={() => { setMsg(''); setBranding({}); }}>Reset to defaults</button>}>
          <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
            {COLORS.map(([k, text]) => <ColorField key={k} k={k} text={text} value={branding[k]} onChange={(v) => setB(k, v)} />)}
            <div className="flex flex-col gap-1 justify-end">
              <Contrast what={`Text on primary (${readableOn(primary) === '#ffffff' ? 'white' : 'black'})`} r={ratio(readableOn(primary), primary)} />
              <Contrast what="Text on background" r={ratio(fg, bg)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4 phone:grid-cols-1">
            <Field text="Font (loaded only on this restaurant)">
              <select className={input} value={branding.font ?? ''} onChange={(e) => setB('font', e.target.value)}>
                <option value="">Default ({DEFAULT_TOKENS.font})</option>{FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
              </select>
            </Field>
            <Field text="Density">
              <select className={input} value={branding.density ?? ''} onChange={(e) => setB('density', e.target.value)}>
                <option value="">Default ({DEFAULT_TOKENS.density})</option>{DENSITIES.map((d) => <option key={d} value={d} className="capitalize">{d}</option>)}
              </select>
            </Field>
          </div>
          <div className="mt-4">
            <div className={label}>Corner radius</div>
            <div className="flex gap-2 mt-1.5 flex-wrap" role="group" aria-label="Corner radius">
              {['', ...RADII].map((r) => (
                <button key={r || 'default'} type="button" aria-pressed={(branding.radius ?? '') === r} onClick={() => setB('radius', r)}
                  className={'h-9 px-4 rounded-[18px] border font-medium capitalize ' + ((branding.radius ?? '') === r ? 'bg-fg text-bg border-fg' : 'border-edge text-muted bg-transparent')}>{r || 'Default'}</button>
              ))}
            </div>
          </div>
          <div className="mt-4">
            <div className={label}>Logo</div>
            <div className="flex items-center gap-3 mt-1.5 flex-wrap">
              {branding.logoUrl ? <img src={branding.logoUrl} alt="Logo" className="h-12 max-w-[160px] object-contain border border-edge rounded-[8px] p-1" /> : <span className="text-dim">No logo</span>}
              <label className={btnGhost + ' cursor-pointer'}>Upload<input type="file" {...writeProps()} accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { void pick(e.target.files?.[0], (u) => setB('logoUrl', u)); e.target.value = ''; }} /></label>
              {branding.logoUrl && <button type="button" className={btnGhost} onClick={() => setB('logoUrl', undefined)}>Remove</button>}
            </div>
          </div>
        </Section>

        <Section title="Website content">
          <div className="grid grid-cols-2 gap-4 phone:grid-cols-1">
            <Field text="Hero title"><input className={input} value={landing.heroTitle ?? ''} maxLength={120} onChange={(e) => setL('heroTitle', e.target.value)} /></Field>
            <Field text="Hero subtitle"><input className={input} value={landing.heroSubtitle ?? ''} maxLength={240} onChange={(e) => setL('heroSubtitle', e.target.value)} /></Field>
          </div>
          <div className="mt-4">
            <div className={label}>Hero image</div>
            <div className="flex items-center gap-3 mt-1.5 flex-wrap">
              {landing.heroImage ? <img src={landing.heroImage} alt="Hero" className="h-14 w-24 object-cover border border-edge rounded-[8px]" /> : <span className="text-dim">No image</span>}
              <label className={btnGhost + ' cursor-pointer'}>Upload<input type="file" {...writeProps()} accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => { void pick(e.target.files?.[0], (u) => setL('heroImage', u)); e.target.value = ''; }} /></label>
              {landing.heroImage && <button type="button" className={btnGhost} onClick={() => setL('heroImage', undefined)}>Remove</button>}
            </div>
          </div>
          <div className="mt-4"><Field text="About"><textarea className={input + ' h-28 py-3 resize-none'} value={landing.about ?? ''} maxLength={2000} onChange={(e) => setL('about', e.target.value)} /></Field></div>
          <div className="grid grid-cols-2 gap-4 mt-4 phone:grid-cols-1">
            <Field text="Opening hours (one line per row)"><textarea className={input + ' h-24 py-3 resize-none'} value={landing.hours ?? ''} maxLength={500} onChange={(e) => setL('hours', e.target.value)} placeholder={'Mon to Fri  12:00 to 23:00'} /></Field>
            <div className="flex flex-col gap-4">
              <Field text="Address"><input className={input} value={landing.address ?? ''} maxLength={240} onChange={(e) => setL('address', e.target.value)} /></Field>
              <Field text="Phone"><input className={input} value={landing.phone ?? ''} maxLength={40} onChange={(e) => setL('phone', e.target.value)} /></Field>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4 phone:grid-cols-1">
            <Field text="Map link"><input className={input} value={landing.mapLink ?? ''} maxLength={500} onChange={(e) => setL('mapLink', e.target.value)} placeholder="https://maps.google.com/..." /></Field>
            <Field text="Highlight dish ids (comma separated)"><input className={input} value={dishIds} inputMode="numeric" onChange={(e) => { setMsg(''); setDishIds(e.target.value); }} placeholder="3, 8, 12" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4 phone:grid-cols-1">
            {(['instagram', 'facebook', 'x', 'website'] as const).map((k) => <Field key={k} text={k === 'x' ? 'X (Twitter)' : k[0].toUpperCase() + k.slice(1)}><input className={input} value={landing.social?.[k] ?? ''} maxLength={500} onChange={(e) => setSocial(k, e.target.value)} placeholder="https://" /></Field>)}
          </div>
          <div className="mt-4">
            <div className={label}>Gallery</div>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {gallery.map((u) => (
                <span key={u} className="relative">
                  <img src={u} alt="Gallery" className="h-14 w-20 object-cover border border-edge rounded-[8px]" />
                  <button type="button" aria-label="Remove picture" className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full border border-edge bg-bg text-red text-[12px] leading-none p-0" onClick={() => setL('gallery', gallery.filter((x) => x !== u))}>×</button>
                </span>
              ))}
              {gallery.length < 12 && <label className={btnGhost + ' cursor-pointer'}>Add picture<input type="file" {...writeProps()} accept="image/png,image/jpeg,image/webp,image/gif" multiple className="hidden" onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void (async () => { let next = gallery; for (const f of files) { await pick(f, (u) => { next = [...next, u].slice(0, 12); }); setL('gallery', next); } })(); }} /></label>}
            </div>
          </div>
        </Section>

        <Section title="This restaurant's own screens">
          {saved.overrides.length ? <div>This restaurant has its own version of: <b>{saved.overrides.join(', ')}</b>. <span className="text-dim">They are files in the web app and cannot be edited here.</span></div> : <div className="text-muted">No restaurant-specific screens.</div>}
        </Section>

        <div className="flex items-center gap-3 flex-wrap sticky bottom-0 py-3 bg-bg border-t border-t-line2">
          <DemoFill onFill={() => { setMsg(''); setBranding((b) => ({ ...b, ...demoBranding() })); setLanding((l) => ({ ...l, ...demoLanding() })); }} />
          <button type="button" className={btn} disabled={!dirty || save.isPending} onClick={() => save.mutate()} {...writeProps()}>{save.isPending ? 'Saving…' : 'Save'}</button>
          {dirty ? <span className="text-amber">Preview, not saved</span> : <span className="text-dim">Nothing to save</span>}
          {msg && <span className={msg.startsWith('Saved') ? 'text-green' : 'text-red'} role="status">{msg}</span>}
        </div>
      </div>

      <div className="sticky top-4 self-start phone:static phone:mt-8">
        <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
          <div className="flex gap-1.5">
            {[['/', 'Website'], ['/menu', 'Menu'], ['/admin/login', 'Admin sign-in']].map(([p, n]) => (
              <button key={p} type="button" aria-pressed={page === p} onClick={() => setPage(p)} className={'h-8 px-3 rounded-[16px] border text-[12.5px] font-medium ' + (page === p ? 'bg-fg text-bg border-fg' : 'border-edge text-muted bg-transparent')}>{n}</button>
            ))}
          </div>
          {dirty && <span className="text-amber text-[12.5px]">Preview, not saved</span>}
        </div>
        <iframe ref={frame} key={page} title="Preview of the restaurant" src={saved.url + page} onLoad={send} className="w-full h-[640px] border border-edge rounded-[12px] bg-bg phone:h-[480px]" />
        <div className="text-dim text-[12px] mt-1.5 break-all">{saved.url}{page}</div>
      </div>
    </div>
  );
}
