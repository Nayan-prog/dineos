# Themes

A theme is a folder here: `ui/themes/<theme>/<ScreenName>.tsx` (themes: `modern`, `classic`, see `THEMES` in `@dineos/shared`).
A restaurant picks one in the platform panel (`restaurants.theme`). Only the screens a theme replaces need a file; every other screen falls back to the base one.

Resolution order for a screen (see `pickScreen` in `src/screens.ts`):

1. `ui/tenants/<slug>/<ScreenName>.tsx`   (one restaurant)
2. `ui/themes/<theme>/<ScreenName>.tsx`   (the restaurant's theme)
3. `ui/base/<ScreenName>.tsx`             (default)

A screen file default-exports a component with the props of that screen in `ScreenProps` (`src/screens.ts`). It gets its data from `@dineos/core` hooks and may use the shared UI pieces in `src/ui.tsx`. It must never import the API client.
