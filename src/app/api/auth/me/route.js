import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import '@/lib/queue';

export async function GET(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  return NextResponse.json({ authenticated: true, user });
}
