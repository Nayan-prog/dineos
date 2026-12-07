/**
 * Signing secrets for sign-in tokens.
 * Development uses the built-in fallbacks below. With NODE_ENV=production the API refuses to start (see checkSecrets) unless
 * JWT_SECRET and PLATFORM_JWT_SECRET are each set, at least 32 characters long and not one of the known defaults.
 */
export const DEV_JWT_SECRET = 'dev-only-secret-change-me';
export const DEV_PLATFORM_JWT_SECRET = 'dev-only-platform-secret-change-me';

/** Values that are public (in the code or in .env.example) and must never sign real tokens */
const KNOWN_DEFAULTS = new Set([
  DEV_JWT_SECRET, DEV_PLATFORM_JWT_SECRET,
  'change-me-to-a-long-random-string', 'change-me-to-another-long-random-string',   // .env.example
  'test-secret', 'test-platform-secret', 'local-dev-jwt-secret', 'local-dev-secret-123',   // test and local setups
]);
const MIN_LENGTH = 32;

export const jwtSecret = () => process.env.JWT_SECRET || DEV_JWT_SECRET;
export const platformJwtSecret = () => process.env.PLATFORM_JWT_SECRET || DEV_PLATFORM_JWT_SECRET;

/** The problems with the secrets in production (empty list = fine, or not production) */
export function secretProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  if (env.NODE_ENV !== 'production') return [];
  const problems: string[] = [];
  for (const name of ['JWT_SECRET', 'PLATFORM_JWT_SECRET'] as const) {
    const v = env[name];
    if (!v) problems.push(`${name} is not set.`);
    else if (KNOWN_DEFAULTS.has(v)) problems.push(`${name} is a built-in or example value. Use a new random value.`);
    else if (v.length < MIN_LENGTH) problems.push(`${name} is only ${v.length} characters long. It must be at least ${MIN_LENGTH}.`);
  }
  return problems;
}

/** Called before the API starts: in production, missing or weak secrets stop it with a clear message */
export function checkSecrets() {
  const problems = secretProblems();
  if (!problems.length) return;
  console.error('DineOS API not started (NODE_ENV=production):\n' + problems.map((p) => '  - ' + p).join('\n') +
    '\nCreate each value with: openssl rand -hex 32  (JWT_SECRET and PLATFORM_JWT_SECRET must be different values).');
  process.exit(1);
}
