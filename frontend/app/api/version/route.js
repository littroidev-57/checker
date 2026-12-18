import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const backendUrl = (process.env.BACKEND_URL || '').replace(/\/+$/, '');
  if (!backendUrl) {
    console.error('BACKEND_URL environment variable is not set.');
    return NextResponse.json({ error: 'Not configured.' }, { status: 500 });
  }

  const headers = {};
  if (process.env.BACKEND_SECRET) headers['x-reacher-secret'] = process.env.BACKEND_SECRET;

  try {
    const upstream = await fetch(`${backendUrl}/version`, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) {
      console.error(`Backend /version returned ${upstream.status}`);
      return NextResponse.json({ error: 'Backend error.' }, { status: 502 });
    }
    const data = await upstream.json();
    // Only return the version number, nothing else from the backend.
    return NextResponse.json({ version: String(data?.version ?? 'unknown') });
  } catch (err) {
    console.error('Backend unreachable:', err);
    return NextResponse.json({ error: 'Backend unreachable.' }, { status: 502 });
  }
}
