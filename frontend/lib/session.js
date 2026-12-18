// Signed login-session tokens. Uses Web Crypto so it works both in middleware
// (Edge runtime) and in API routes (Node runtime).
//
// Token format: "v1.<expiry-unix-seconds>.<base64url HMAC-SHA256 signature>"
// Changing SESSION_SECRET logs everyone out.

export const SESSION_COOKIE = 'ec_session';
export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days, in seconds

const encoder = new TextEncoder();

function toBase64Url(buffer) {
  let binary = '';
  for (const byte of new Uint8Array(buffer)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '==='.slice((base64.length + 3) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function getKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) return null;
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function createSessionToken() {
  const key = await getKey();
  if (!key) throw new Error('SESSION_SECRET is missing or shorter than 32 characters');
  const expiry = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const payload = `v1.${expiry}`;
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload));
  return `${payload}.${toBase64Url(signature)}`;
}

export async function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false;
  const key = await getKey();
  if (!key) return false;

  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;

  const expiry = Number(parts[1]);
  if (!Number.isInteger(expiry) || expiry < Date.now() / 1000) return false;

  try {
    // crypto.subtle.verify compares in constant time.
    return await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(parts[2]),
      encoder.encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    return false;
  }
}
