export const PAGE_SIZE = 10;
export const HOLD_MINUTES = 10;

export const MAX_FAILED_LOGINS = 5;
export const LOCKOUT_MINUTES = 15;
export const SESSION_INACTIVITY_MINUTES = 30;
export const BCRYPT_ROUNDS = 10;

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

// 8+ characters with at least one letter and one digit
export const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;
export const PASSWORD_MESSAGE =
  'Password must be at least 8 characters and contain a letter and a digit';

// Access JWT lifetime; the refresh token (30 min sliding) renews it
export const ACCESS_TOKEN_MINUTES = 15;
