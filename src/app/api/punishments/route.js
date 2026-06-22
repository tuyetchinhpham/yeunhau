import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import db from '@/lib/db';

export async function GET(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const punishments = await db.prepare('SELECT * FROM punishments ORDER BY created_at DESC').all();
    return NextResponse.json({ punishments });
  } catch (error) {
    console.error('Error fetching punishments:', error);
    return NextResponse.json({ error: 'Lỗi tải hình phạt' }, { status: 500 });
  }
}

export async function POST(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const { content } = await req.json();
    if (!content || content.trim() === '') {
      return NextResponse.json({ error: 'Nội dung không được để trống' }, { status: 400 });
    }

    const stmt = db.prepare('INSERT INTO punishments (content) VALUES (?)');
    const result = await stmt.run(content);

    return NextResponse.json({ success: true, id: result.lastInsertRowid });
  } catch (error) {
    console.error('Error creating punishment:', error);
    return NextResponse.json({ error: 'Lỗi thêm hình phạt' }, { status: 500 });
  }
}
