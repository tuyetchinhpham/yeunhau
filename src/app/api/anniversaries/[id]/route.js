import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import db from '@/lib/db';

export async function DELETE(req, { params }) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const { id } = await params;
    
    // Check if trying to delete the primary anniversary
    const anniv = db.prepare('SELECT title FROM anniversaries WHERE id = ?').get(id);
    if (anniv && anniv.title === 'Ngày chúng mình chính thức bên nhau') {
      return NextResponse.json({ error: 'Không thể xóa ngày kỷ niệm chính thức của hai bạn! 🥺' }, { status: 400 });
    }

    const stmt = db.prepare('DELETE FROM anniversaries WHERE id = ?');
    stmt.run(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting anniversary:', error);
    return NextResponse.json({ error: 'Lỗi xóa ngày kỷ niệm' }, { status: 500 });
  }
}

export async function PUT(req, { params }) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const { title, date, icon } = await req.json();

    if (!title || !date) {
      return NextResponse.json({ error: 'Thiếu thông tin ngày kỷ niệm' }, { status: 400 });
    }

    const stmt = db.prepare('UPDATE anniversaries SET title = ?, date = ?, icon = ? WHERE id = ?');
    stmt.run(title, date, icon || '💖', id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error updating anniversary:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật ngày kỷ niệm' }, { status: 500 });
  }
}
