import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  const backendUrl = (process.env.BACKEND_URL || '').replace(/\/+$/, '');
  if (!backendUrl) {
    return NextResponse.json(
      { error: 'BACKEND_URL environment variable is not set.' },
      { status: 500 }
    );
  }

  try {
    const body = await request.text();
    const upstream = await fetch(`${backendUrl}/v0/check_email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return NextResponse.json(
      { error: `Backend unreachable: ${err.message}` },
      { status: 502 }
    );
  }
}
