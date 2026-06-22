import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import db from '@/lib/db';

export async function GET(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const anniversaries = db.prepare('SELECT * FROM anniversaries ORDER BY date ASC').all();
    return NextResponse.json({ anniversaries });
  } catch (error) {
    console.error('Error fetching anniversaries:', error);
    return NextResponse.json({ error: 'Lỗi tải ngày kỷ niệm' }, { status: 500 });
  }
}

export async function POST(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const { title, date, icon } = await req.json();
    if (!title || !date) {
      return NextResponse.json({ error: 'Thiếu thông tin ngày kỷ niệm' }, { status: 400 });
    }

    const stmt = db.prepare('INSERT INTO anniversaries (title, date, icon) VALUES (?, ?, ?)');
    const result = stmt.run(title, date, icon || '💖');

    return NextResponse.json({ success: true, id: result.lastInsertRowid });
  } catch (error) {
    console.error('Error creating anniversary:', error);
    return NextResponse.json({ error: 'Lỗi thêm ngày kỷ niệm' }, { status: 500 });
  }
}
