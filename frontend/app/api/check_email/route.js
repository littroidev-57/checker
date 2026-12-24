import { NextResponse } from 'next/server';
import {
  applyOptimaVerifierResult,
  shouldVerifyCatchAll,
  verifyWithOptimaVerifier,
} from '../../../lib/optimaVerifier';
import { clientIp, rateLimit } from '../../../lib/rateLimit';

export const dynamic = 'force-dynamic';
// Some mail servers are slow; give the function room to wait for the backend.
export const maxDuration = 60;

const MAX_BODY_BYTES = 1024;
const BACKEND_TIMEOUT_MS = 35_000;
const TOTAL_BUDGET_MS = 55_000;
const MAX_FALLBACK_BUDGET_MS = 25_000;
const MIN_FALLBACK_BUDGET_MS = 5_000;
// Practical email check: no spaces or special characters, something@domain.tld
const EMAIL_PATTERN = /^[^\s@<>()[\]\\,;:"']+@[^\s@<>()[\]\\,;:"']+\.[^\s@<>()[\]\\,;:"']{2,}$/;

function errorResponse(message, status, headers) {
  return NextResponse.json({ error: message }, { status, headers });
}

export async function POST(request) {
  const backendUrl = (process.env.BACKEND_URL || '').replace(/\/+$/, '');
  if (!backendUrl) {
    console.error('BACKEND_URL environment variable is not set.');
    return errorResponse('The service is not configured. Please try again later.', 500);
  }

  // Only accept JSON. This also blocks simple cross-site form posts.
  if (!request.headers.get('content-type')?.includes('application/json')) {
    return errorResponse('Unsupported request.', 415);
  }

  // Rate limits per IP: 60 checks a minute, 500 an hour.
  const ip = clientIp(request);
  for (const [name, limit, windowMs] of [
    ['minute', 60, 60_000],
    ['hour', 500, 60 * 60_000],
  ]) {
    const result = rateLimit(`check:${name}:${ip}`, limit, windowMs);
    if (!result.ok) {
      return errorResponse('Too many checks. Please slow down and try again shortly.', 429, {
        'Retry-After': String(result.retryAfter),
      });
    }
  }

  const declaredLength = Number(request.headers.get('content-length') || 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return errorResponse('Request is too large.', 413);
  }

  let toEmail = '';
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return errorResponse('Request is too large.', 413);
    const body = JSON.parse(raw);
    if (typeof body?.to_email === 'string') toEmail = body.to_email.trim();
  } catch {
    return errorResponse('Invalid request.', 400);
  }

  if (!toEmail || toEmail.length > 254 || !EMAIL_PATTERN.test(toEmail)) {
    return errorResponse('Please enter a valid email address.', 400);
  }

  // Build the backend request ourselves: only to_email is forwarded, so callers
  // can't set proxy, smtp_port, from_email, hello_name or other backend options.
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.BACKEND_SECRET) headers['x-reacher-secret'] = process.env.BACKEND_SECRET;

  const startedAt = Date.now();
  const optimaApiKey = (process.env.OPTIMAVERIFIER_API_KEY || '').trim();
  const reacherTimeoutMs = optimaApiKey ? BACKEND_TIMEOUT_MS : 50_000;

  try {
    const upstream = await fetch(`${backendUrl}/v0/check_email`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ to_email: toEmail }),
      cache: 'no-store',
      signal: AbortSignal.timeout(reacherTimeoutMs),
    });
    const text = await upstream.text();

    if (!upstream.ok) {
      console.error(`Backend returned ${upstream.status}: ${text.slice(0, 500)}`);
      return errorResponse('Verification failed. Please try again later.', 502);
    }

    let responseBody = text;
    if (optimaApiKey) {
      try {
        const reacherData = JSON.parse(text);
        if (shouldVerifyCatchAll(reacherData)) {
          const remainingBudgetMs = TOTAL_BUDGET_MS - (Date.now() - startedAt);
          const timeoutMs = Math.min(MAX_FALLBACK_BUDGET_MS, remainingBudgetMs);
          if (timeoutMs >= MIN_FALLBACK_BUDGET_MS) {
            const verifierResult = await verifyWithOptimaVerifier(toEmail, optimaApiKey, {
              timeoutMs,
            });
            responseBody = JSON.stringify(
              applyOptimaVerifierResult(reacherData, verifierResult)
            );
          }
        }
      } catch (parseErr) {
        console.error('Failed to run catch-all fallback:', parseErr);
      }
    }

    return new NextResponse(responseBody, {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    if (err?.name === 'TimeoutError') {
      return errorResponse('The check took too long. Please try again.', 504);
    }
    console.error('Backend unreachable:', err);
    return errorResponse('The verification service is unavailable. Please try again later.', 502);
  }
}
