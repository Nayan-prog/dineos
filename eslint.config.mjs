// Architecture rules (Phase 3): screens only talk to @dineos/core; core stays platform-neutral.
import tseslint from 'typescript-eslint';

const parser = { languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } };

export default [
  { ignores: ['**/dist/**', '**/node_modules/**', '**/.turbo/**', 'apps/mobile/**', 'apps/api/**', 'apps/platform/**', 'packages/shared/**'] },
  { files: ['apps/web/src/**/*.{ts,tsx}', 'packages/core/src/**/*.{ts,tsx}'], ...parser },

  // Web screens (pages, product site, shared UI): no API client, no fetch, no URLs, no raw react-query
  {
    files: ['apps/web/src/ui/**/*.{ts,tsx}', 'apps/web/src/product/**/*.{ts,tsx}', 'apps/web/src/ui.tsx', 'apps/web/src/routes.tsx', 'apps/web/src/gates.ts'],
    ignores: ['apps/web/src/product/main.tsx'], // the product site's entry point creates the core, like app.tsx
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['**/adapters', '**/adapters.*', '**/paused', '**/api', '**/api.*', '@dineos/core/*', '**/packages/core/*'], message: 'Screens get data only from the hooks of @dineos/core. The API client and web adapters are not for screens.' }],
        paths: [{ name: '@tanstack/react-query', importNames: ['useQuery', 'useMutation', 'useQueryClient', 'useInfiniteQuery', 'QueryClient'], message: 'Put the query or mutation in a @dineos/core hook.' }],
      }],
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Screens do not call fetch. Use a @dineos/core hook.' }, { name: 'XMLHttpRequest', message: 'Screens do not call the network. Use a @dineos/core hook.' }],
      'no-restricted-syntax': ['error',
        { selector: "CallExpression[callee.object.name=/^(window|globalThis)$/][callee.property.name='fetch']", message: 'Screens do not call fetch. Use a @dineos/core hook.' },
        { selector: "CallExpression[callee.property.name='api']", message: 'Screens do not call the API client. Use a @dineos/core hook.' },
        { selector: "Literal[value=/^.api(.|$)/]", message: 'Screens do not build API URLs. Use a @dineos/core hook.' },
        { selector: "TemplateElement[value.raw=/^.api(.|$)/]", message: 'Screens do not build API URLs. Use a @dineos/core hook.' },
      ],
    },
  },

  // Core is fully typed: no `any` (the response types come from @dineos/shared)
  { files: ['packages/core/src/**/*.{ts,tsx}'], plugins: { '@typescript-eslint': tseslint.plugin }, rules: { '@typescript-eslint/no-explicit-any': 'error' } },

  // Core: no browser, no react-native, nothing from the apps
  {
    files: ['packages/core/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['react-dom', 'react-dom/*', 'react-native', 'react-native/*', 'expo', 'expo-*', '**/apps/**', '@dineos/web', '@dineos/web/*', '@dineos/mobile', '@dineos/mobile/*', '@dineos/platform', '@dineos/platform/*', '@dineos/api', '@dineos/api/*'], message: 'core is platform-neutral: no react-dom, react-native or anything from apps/.' }],
      }],
      'no-restricted-globals': ['error', ...['window', 'document', 'localStorage', 'sessionStorage', 'location', 'navigator', 'history', 'XMLHttpRequest'].map((name) => ({ name, message: 'core must not use the browser. Use the storage adapter or an option passed to createCore.' }))],
    },
  },
];
