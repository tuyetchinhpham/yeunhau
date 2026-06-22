import { NextResponse } from 'next/server';
import { signToken } from '@/lib/auth';
import cookie from 'cookie';

export async function POST(req) {
  try {
    const { passcode } = await req.json();

    const user1Passcode = process.env.USER1_PASSCODE || '2222';
    const user2Passcode = process.env.USER2_PASSCODE || '1111';

    let userKey = null;
    let userName = '';

    if (String(passcode) === String(user1Passcode)) {
      userKey = 'user1';
      userName = process.env.USER1_NAME || 'Chingoaniu';
    } else if (String(passcode) === String(user2Passcode)) {
      userKey = 'user2';
      userName = process.env.USER2_NAME || 'Mạnh đẹp trai';
    }

    if (!userKey) {
      return NextResponse.json({ error: 'Mật mã không đúng rồi bé ơi! ❌' }, { status: 401 });
    }

    const token = signToken({ userKey });

    const serializedCookie = cookie.serialize('session', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 1 week
      path: '/',
    });

    const response = NextResponse.json({
      success: true,
      user: {
        key: userKey,
        name: userName,
      },
    });

    response.headers.append('Set-Cookie', serializedCookie);
    return response;
  } catch (error) {
    console.error('Login error:', error);
    return NextResponse.json({ error: 'Đã xảy ra lỗi hệ thống' }, { status: 500 });
  }
}
