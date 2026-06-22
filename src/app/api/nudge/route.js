import { NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth';
import db from '@/lib/db';
import { enqueueNotification, processQueue } from '@/lib/queue';

export async function POST(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const recipient = user.partnerKey;

    // Create a special message in the message list to show in history
    await db.prepare('INSERT INTO messages (sender, recipient, content) VALUES (?, ?, ?)')
      .run(user.key, recipient, '🔔 Đã gửi một Lời Nhớ Thương! 🥰');

    // Queue Telegram notification
    if (user.partnerTelegramChatId) {
      const tgBody = `🔔 <b>Ting ting!</b>\n\nBé iu ơi, <b>${user.name}</b> đang rất nhớ bạn đó! Mau mau vào nựng người ta đi nha! 🥰💖`;
      await enqueueNotification({
        type: 'TELEGRAM',
        recipient: user.partnerTelegramChatId,
        body: tgBody,
      });
    }

    // Queue Email notification
    if (user.partnerEmail) {
      const emailBody = `
        <div style="font-family: sans-serif; padding: 25px; border: 2px dashed #ff69b4; border-radius: 15px; background-color: #fff0f5; text-align: center; max-width: 450px; margin: 0 auto;">
          <span style="font-size: 50px;">🔔</span>
          <h2 style="color: #ff69b4; margin-top: 10px;">Bạn nhận được Lời Nhớ!</h2>
          <p style="font-size: 16px; color: #555; line-height: 1.5;">
            Bé ơi, <strong>${user.name}</strong> đang nhớ bạn nhiều lắm và đã rung chuông nhắc nhở nè! 🥰
          </p>
          <div style="margin-top: 20px; font-size: 14px; color: #db7093;">
            Hãy truy cập vào web để gửi lại lời nhắn cho <strong>${user.name}</strong> nhé! 💖
          </div>
        </div>
      `;
      await enqueueNotification({
        type: 'EMAIL',
        recipient: user.partnerEmail,
        subject: `Bạn có một Lời Nhớ Thương từ ${user.name}! 🔔`,
        body: emailBody,
      });
    }

    // Process queue in the background
    processQueue().catch(err => console.error('Error background-processing queue:', err));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error triggering nudge:', error);
    return NextResponse.json({ error: 'Lỗi gửi chuông báo nhớ' }, { status: 500 });
  }
}
