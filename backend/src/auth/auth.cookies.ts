import type { CookieOptions, Response } from 'express';
import {
  ACCESS_COOKIE,
  ACCESS_TOKEN_MINUTES,
  REFRESH_COOKIE,
  SESSION_INACTIVITY_MINUTES,
} from '../common/constants';

// ACC-19: httpOnly + Secure + SameSite. Set COOKIE_SECURE=false only if a
// browser refuses Secure cookies on plain http://localhost.
const base = (): CookieOptions => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.COOKIE_SECURE !== 'false',
});

// The refresh cookie is only sent to /api/auth/* endpoints
const REFRESH_PATH = '/api/auth';

export function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie(ACCESS_COOKIE, accessToken, {
    ...base(),
    path: '/',
    maxAge: ACCESS_TOKEN_MINUTES * 60_000,
  });
  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...base(),
    path: REFRESH_PATH,
    maxAge: SESSION_INACTIVITY_MINUTES * 60_000,
  });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(ACCESS_COOKIE, { ...base(), path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base(), path: REFRESH_PATH });
}
