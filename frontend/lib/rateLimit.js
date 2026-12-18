// Simple fixed-window rate limiter kept in memory.
//
// Limitation: on Vercel each server instance has its own memory, so limits are
// per instance, not global. It still stops casual abuse and password guessing.
// For strict global limits, swap this for Upstash Ratelimit (Redis).

const buckets = new Map();

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;

  if (buckets.size > 10000) {
    for (const [k, b] of buckets) if (now >= b.resetAt) buckets.delete(k);
  }

  return {
    ok: bucket.count <= limit,
    retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
  };
}

export function resetRateLimit(key) {
  buckets.delete(key);
}

// Vercel overwrites x-forwarded-for with the real client IP, so it can't be
// spoofed there. If you self-host, make sure your proxy does the same.
export function clientIp(request) {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}
