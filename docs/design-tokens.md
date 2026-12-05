# Design tokens

A restaurant can change how its screens look without anyone editing a screen: colours, font, corner radius and spacing are **tokens**.
A restaurant with no branding looks exactly like DineOS today.

## Where they come from
`restaurants.branding` (JSON, set in the platform panel under "Look & website") -> `GET /api/tenant` -> `useTenant().branding` -> `apps/web/src/branding.ts`
`applyBranding()` turns it into CSS variables on `<html>` -> `apps/web/src/index.css` (`@theme`) reads those variables with today's value as the fallback.
Removing a variable brings the default back, so "not set" and "default" are the same thing.

| Token (branding) | Variable on `<html>` | What it controls |
|---|---|---|
| `primary` | `--brand-primary` | main brand colour: primary buttons, active tabs, the brand dot |
| (derived) | `--brand-primary-fg` | text on the primary colour (see contrast rule) |
| `accent` | `--brand-accent` | links, small highlights, focus borders |
| `background` | `--brand-background` | page background |
| `surface` | `--brand-surface` | cards, panels, inputs |
| `text` | `--brand-text` | main text |
| `font` | `--brand-font` | the brand font (headings, brand text, `font-brand`); body text stays Inter |
| `radius` | `--brand-radius` | corner scale: none 0, sm 0.5, md 1 (today), lg 1.6 |
| `density` | `--brand-density` | spacing scale: compact 0.88, comfortable 1 (today) |
| `logoUrl` | - | shown by the screens that draw a logo (not a CSS variable) |

Defaults (`DEFAULT_TOKENS` in `packages/shared/src/branding.ts`): primary `#3b82f6`, accent `#7db0f9`, background `#0b0b0c`, surface `#111113`, text `#f2f2f3`, font Comfortaa, radius md, density comfortable.

## Derived colours
When a restaurant sets any of background, surface or text, the neutrals are computed from the three (with `mix()`), so light and dark restaurants both get matching chips, borders and muted text:

| Variable | Utility | Formula (reproduces the default palette) |
|---|---|---|
| `--brand-chip` | `bg-chip` | surface -> text by 2.7 % |
| `--brand-chip2` | `bg-chip2` | surface -> text by 8 % |
| `--brand-line` | `border-line` | surface -> text by 4.9 % |
| `--brand-line2` | `border-line2` | surface -> text by 8 % |
| `--brand-edge` | `border-edge` | surface -> text by 12 % |
| `--brand-muted` | `text-muted` | text -> background by 35 % |
| `--brand-dim` | `text-dim` | text -> background by 44.6 % |

`color-scheme` (form controls, scrollbars) and the browser's `theme-color` follow the background: `light` when black text reads better on it than white.
Status colours (green, amber, red, taupe) are fixed: they carry meaning (cooking, ready, late) and never change with branding.

## Contrast rule
Text on the primary colour is chosen automatically: white if white-on-primary reaches WCAG AA (4.5:1); otherwise whichever of black and white contrasts better (`readableOn()` in shared). With no primary set it stays white, as today. The platform panel shows the ratio next to the colour picker.

## Fonts
`font` must be one of `FONTS` (Comfortaa, Inter, Poppins, Playfair Display, Lora, Montserrat, Roboto Slab, DM Sans, Merriweather, Nunito). Only the chosen font is downloaded (one Google Fonts stylesheet, replaced when the font changes). Inter is the body font for everyone and is linked in `index.html`; the brand font, Comfortaa by default, is loaded by `applyBranding`, so a restaurant that picked another font never downloads Comfortaa. The first paint waits for the font for at most 1.5 s.

## Using tokens in a screen
Use the utilities, never hard-coded colours (except the fixed status colours):

- colours: `bg-bg`, `bg-card`, `bg-chip`, `bg-chip2`, `text-fg`, `text-muted`, `text-dim`, `border-line`, `border-line2`, `border-edge`
- brand: `bg-brand`, `text-brand-fg` (text on `bg-brand`), `text-brand`, `border-brand`; accent: `text-accent`, `border-accent`, `focus:border-accent`
- radius: `rounded-brand-8`, `-10`, `-12`, `-16`, `-20`, `-24` (and side forms such as `rounded-t-brand-12`); pills stay `rounded-full`
- font: `font-brand` for headings and brand text
- density: just use the normal spacing utilities (`p-4`, `gap-3`, `h-11`); they scale with `--brand-density`
- inline styles: `var(--color-brand)`, `var(--color-brand-fg)`, `var(--color-accent)`, `var(--color-bg)`, ...
The old names `blue` (= accent) and `blue2` (= brand) still work as aliases.

## Live preview
The platform panel shows a restaurant's address in an iframe and posts the unsaved look:

```js
iframe.contentWindow.postMessage({ type: 'dineos-preview', theme, branding, landing }, restaurantOrigin)
```

`apps/web/src/preview.ts` accepts it only when the app is inside an iframe and the sender's origin host is the platform host (`VITE_PLATFORM_HOST`, default `platform-dineos.localhost` in development and `platform-dineos.scaleagee.com` otherwise). The values replace the tenant data in the query cache, so colours are re-applied and screens are re-picked for the new theme without a reload. Nothing is saved until the platform team presses Save.
