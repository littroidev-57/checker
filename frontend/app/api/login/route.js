import { NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'node:crypto';
import { SESSION_COOKIE, SESSION_MAX_AGE, createSessionToken } from '../../../lib/session';
import { clientIp, rateLimit, resetRateLimit } from '../../../lib/rateLimit';

export const dynamic = 'force-dynamic';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

const sha256 = (value) => createHash('sha256').update(value).digest();

export async function POST(request) {
  const appPassword = process.env.APP_PASSWORD;
  const sessionSecret = process.env.SESSION_SECRET;
  if (!appPassword || !sessionSecret || sessionSecret.length < 32) {
    console.error('Login misconfigured: set APP_PASSWORD and SESSION_SECRET (32+ chars).');
    return NextResponse.json({ error: 'Login is not configured on the server.' }, { status: 500 });
  }

  if (!request.headers.get('content-type')?.includes('application/json')) {
    return NextResponse.json({ error: 'Unsupported request.' }, { status: 415 });
  }

  const limitKey = `login:${clientIp(request)}`;
  const limit = rateLimit(limitKey, MAX_FAILED_ATTEMPTS, LOCKOUT_WINDOW_MS);
  if (!limit.ok) {
    return NextResponse.json(
      { error: 'Too many attempts. Please wait a few minutes and try again.' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfter) } }
    );
  }

  let password = '';
  try {
    const body = await request.json();
    if (typeof body?.password === 'string') password = body.password.slice(0, 256);
  } catch {
    // fall through with empty password
  }

  // Compare hashes so the comparison takes the same time whatever the input.
  const isValid = password.length > 0 && timingSafeEqual(sha256(password), sha256(appPassword));
  if (!isValid) {
    return NextResponse.json({ error: 'Wrong password.' }, { status: 401 });
  }

  resetRateLimit(limitKey);
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await createSessionToken(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}
