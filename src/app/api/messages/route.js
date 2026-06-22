import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import db from '@/lib/db';
import { enqueueNotification, processQueue } from '@/lib/queue';

export async function GET(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const messages = await db.prepare(`
      SELECT * FROM messages 
      WHERE sender = ? OR recipient = ? 
      ORDER BY created_at DESC
    `).all(user.key, user.key);
    
    return NextResponse.json({ messages });
  } catch (error) {
    console.error('Error fetching messages:', error);
    return NextResponse.json({ error: 'Lỗi tải lời nhắn' }, { status: 500 });
  }
}

export async function POST(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const { content, sendEmail, sendTelegram } = await req.json();
    if (!content || content.trim() === '') {
      return NextResponse.json({ error: 'Nội dung thư không được để trống' }, { status: 400 });
    }

    const recipient = user.partnerKey;

    const result = await db.prepare('INSERT INTO messages (sender, recipient, content) VALUES (?, ?, ?)').run(user.key, recipient, content);

    // Queue email notification if requested and email exists
    if (sendEmail && user.partnerEmail) {
      const emailBody = `
        <div style="font-family: sans-serif; padding: 20px; border: 2px dashed pink; border-radius: 12px; background-color: #fff5f7; max-width: 500px; margin: 0 auto;">
          <h2 style="color: #d81b60; text-align: center; margin-top: 0;">Thư tình từ ${user.name} 💖</h2>
          <div style="background: white; padding: 15px; border-radius: 8px; border: 1px solid #ffe4e1; min-height: 100px; font-size: 16px; color: #555; line-height: 1.6; white-space: pre-wrap;">${content}</div>
          <p style="font-size: 11px; color: #aaa; text-align: center; margin-top: 20px;">Lời nhắn được gửi tự động qua hệ thống Yêu Nhau</p>
        </div>
      `;
      await enqueueNotification({
        type: 'EMAIL',
        recipient: user.partnerEmail,
        subject: `Thư tình ngọt ngào từ ${user.name} 💌`,
        body: emailBody,
      });
    }

    // Queue Telegram notification if requested and telegram chat ID exists
    if (sendTelegram && user.partnerTelegramChatId) {
      const tgBody = `💌 <b>Thư tình ngọt ngào từ ${user.name}:</b>\n\n"${content}"`;
      await enqueueNotification({
        type: 'TELEGRAM',
        recipient: user.partnerTelegramChatId,
        body: tgBody,
      });
    }

    // Process queue asynchronously (fire and forget)
    processQueue().catch(err => console.error('Error background-processing queue:', err));

    return NextResponse.json({ success: true, id: result.lastInsertRowid });
  } catch (error) {
    console.error('Error sending message:', error);
    return NextResponse.json({ error: 'Lỗi gửi thư' }, { status: 500 });
  }
}
