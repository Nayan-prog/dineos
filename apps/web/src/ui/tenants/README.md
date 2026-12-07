# Tenant overrides

`ui/tenants/<slug>/<ScreenName>.tsx` replaces one screen for one restaurant (the slug is the part of the address before `-dineos`, e.g. `demo`).
It wins over the restaurant's theme and over the base screen. Only that restaurant downloads the file.

Resolution order: tenant -> theme -> base (see `ui/themes/README.md` and `pickScreen` in `src/screens.ts`).
The platform panel lists which screens a restaurant has overridden (generated manifest of this folder).
