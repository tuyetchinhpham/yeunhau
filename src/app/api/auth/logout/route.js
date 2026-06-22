import { NextResponse } from 'next/server';
import cookie from 'cookie';

export async function POST() {
  const serializedCookie = cookie.serialize('session', '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 0,
    path: '/',
  });

  const response = NextResponse.json({ success: true });
  response.headers.append('Set-Cookie', serializedCookie);
  return response;
}
