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
    const stmt = db.prepare('DELETE FROM rewards WHERE id = ?');
    await stmt.run(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting reward:', error);
    return NextResponse.json({ error: 'Lỗi xóa phần thưởng' }, { status: 500 });
  }
}
