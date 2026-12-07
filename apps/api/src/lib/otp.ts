import { randomInt } from 'node:crypto';

/**
 * Guest sign-in codes.
 *   DEMO_OTP=1  every code is 123456, on any NODE_ENV (the public live demo). A warning is printed at startup.
 *   DEV_OTP=1   the same, but only outside production (local development and the test scripts); ignored when NODE_ENV=production.
 *   neither     a real random 6-digit code.
 */
export const DEMO_CODE = '123456';
export const fixedOtp = () => process.env.DEMO_OTP === '1' || (!!process.env.DEV_OTP && process.env.NODE_ENV !== 'production');
export const newOtp = () => (fixedOtp() ? DEMO_CODE : String(randomInt(100000, 1000000)));

/** Printed once when the API starts */
export function otpStartupWarnings() {
  if (process.env.DEMO_OTP === '1') console.warn(`[otp] WARNING: DEMO_OTP=1, every guest sign-in code is ${DEMO_CODE} (live demo mode). Remove it for a real restaurant.`);
  else if (process.env.DEV_OTP && process.env.NODE_ENV === 'production') console.warn('[otp] DEV_OTP is ignored because NODE_ENV=production: guests get real random codes. Use DEMO_OTP=1 for a public demo.');
}
