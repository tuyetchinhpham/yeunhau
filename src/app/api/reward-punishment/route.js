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
    const rows = await db.prepare('SELECT * FROM reward_punishment').all();
    const state = {};
    rows.forEach(row => {
      state[row.key] = row.value;
    });

    return NextResponse.json({
      heart_level: parseInt(state.heart_level || '0'),
      bomb_level: parseInt(state.bomb_level || '0'),
      last_heart_clicker: state.last_heart_clicker || '',
      last_bomb_clicker: state.last_bomb_clicker || '',
      heart_clicks_user1: parseInt(state.heart_clicks_user1 || '0'),
      heart_clicks_user2: parseInt(state.heart_clicks_user2 || '0'),
      bomb_clicks_user1: parseInt(state.bomb_clicks_user1 || '0'),
      bomb_clicks_user2: parseInt(state.bomb_clicks_user2 || '0'),
    });
  } catch (error) {
    console.error('Error fetching reward-punishment state:', error);
    return NextResponse.json({ error: 'Lỗi tải trạng thái' }, { status: 500 });
  }
}

export async function POST(req) {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  try {
    const { type } = await req.json();
    if (type !== 'heart' && type !== 'bomb') {
      return NextResponse.json({ error: 'Loại hình phạt/thưởng không hợp lệ' }, { status: 400 });
    }

    const keyLevel = `${type}_level`;
    const keyClicker = `last_${type}_clicker`;
    const keyClickUser1 = `${type}_clicks_user1`;
    const keyClickUser2 = `${type}_clicks_user2`;

    // 1. Fetch current levels & click counts
    const rows = await db.prepare('SELECT * FROM reward_punishment').all();
    const state = {};
    rows.forEach(row => {
      state[row.key] = row.value;
    });

    let level = parseInt(state[keyLevel] || '0');
    let clicksUser1 = parseInt(state[keyClickUser1] || '0');
    let clicksUser2 = parseInt(state[keyClickUser2] || '0');

    // 2. Increment level and click count
    level += 10;
    if (user.key === 'user1') {
      clicksUser1 += 1;
    } else {
      clicksUser2 += 1;
    }

    let triggerEffect = false;
    let recipientName = '';
    let selectedItem = '';

    if (level >= 100) {
      level = 0; // Reset
      triggerEffect = true;

      // Decide recipient: who clicked less
      let recipientKey = '';
      if (clicksUser1 < clicksUser2) {
        recipientKey = 'user1';
      } else if (clicksUser2 < clicksUser1) {
        recipientKey = 'user2';
      } else {
        // Equal clicks, pick randomly
        recipientKey = Math.random() < 0.5 ? 'user1' : 'user2';
      }

      const user1Name = process.env.USER1_NAME || 'Chingoaniu';
      const user2Name = process.env.USER2_NAME || 'Mạnh đẹp trai';
      recipientName = recipientKey === 'user1' ? user1Name : user2Name;

      // Select random reward / punishment
      if (type === 'heart') {
        const rewardRow = await db.prepare('SELECT content FROM rewards ORDER BY RANDOM() LIMIT 1').get();
        selectedItem = rewardRow?.content || 'Một cái ôm thật ấm áp 🫂';
        
        // Log in messages
        const logMsg = `🎉 Tích đầy Trái Tim Yêu Thương! Người nhận quà ngẫu nhiên là ${recipientName}. Quà tặng: "${selectedItem}" 🎁`;
        await db.prepare("INSERT INTO messages (sender, recipient, content) VALUES ('system', 'all', ?)")
          .run(logMsg);

        // Queue notifications
        const tgBody = `🎉 <b>Tích đầy Trái Tim!</b>\n\nNgười nhận quà ngẫu nhiên là <b>${recipientName}</b>.\n🎁 Quà tặng: <b>"${selectedItem}"</b>`;
        const emailBody = `
          <div style="font-family: sans-serif; padding: 25px; border: 2px dashed #ff8fa3; border-radius: 15px; background-color: #fff0f5; text-align: center; max-width: 450px; margin: 0 auto;">
            <span style="font-size: 50px;">🎉</span>
            <h2 style="color: #ff4d6d; margin-top: 10px;">Tích Đầy Trái Tim Yêu Thương!</h2>
            <p style="font-size: 16px; color: #5c3d46; line-height: 1.5;">
              Món quà ngẫu nhiên thuộc về: <strong>${recipientName}</strong> 🥰
            </p>
            <div style="background: white; padding: 15px; border-radius: 8px; border: 1px solid #ffe4e1; font-size: 16px; font-weight: bold; color: #e91e63; margin-top: 15px;">
              🎁 "${selectedItem}"
            </div>
          </div>
        `;

        if (process.env.USER1_TELEGRAM_CHAT_ID) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, body, status, attempts) VALUES ('TELEGRAM', ?, ?, 'PENDING', 0)`).run(process.env.USER1_TELEGRAM_CHAT_ID, tgBody);
        }
        if (process.env.USER1_EMAIL) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, subject, body, status, attempts) VALUES ('EMAIL', ?, ?, ?, 'PENDING', 0)`).run(process.env.USER1_EMAIL, 'Chúc mừng! Nhận quà tặng tình yêu 💖', emailBody);
        }

        if (process.env.USER2_TELEGRAM_CHAT_ID) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, body, status, attempts) VALUES ('TELEGRAM', ?, ?, 'PENDING', 0)`).run(process.env.USER2_TELEGRAM_CHAT_ID, tgBody);
        }
        if (process.env.USER2_EMAIL) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, subject, body, status, attempts) VALUES ('EMAIL', ?, ?, ?, 'PENDING', 0)`).run(process.env.USER2_EMAIL, 'Chúc mừng! Nhận quà tặng tình yêu 💖', emailBody);
        }

      } else {
        const punishmentRow = await db.prepare('SELECT content FROM punishments ORDER BY RANDOM() LIMIT 1').get();
        selectedItem = punishmentRow?.content || 'Nấu cơm và rửa bát hôm nay 🍳';

        // Log in messages
        const logMsg = `💣 BÙM! Quả bom cảnh cáo đã nổ tung! Người nhận hình phạt ngẫu nhiên là ${recipientName}. Hình phạt: "${selectedItem}" 💀`;
        await db.prepare("INSERT INTO messages (sender, recipient, content) VALUES ('system', 'all', ?)")
          .run(logMsg);

        // Queue notifications
        const tgBody = `💣 <b>BÙM! Bom đã nổ tung!</b>\n\nNgười bị nhận hình phạt ngẫu nhiên là <b>${recipientName}</b>.\n💀 Hình phạt: <b>"${selectedItem}"</b>`;
        const emailBody = `
          <div style="font-family: sans-serif; padding: 25px; border: 2px dashed #ff4d6d; border-radius: 15px; background-color: #fff0f5; text-align: center; max-width: 450px; margin: 0 auto;">
            <span style="font-size: 50px;">💣</span>
            <h2 style="color: #ff4d6d; margin-top: 10px;">Quả Bom Cảnh Cáo Đã Phát Nổ!</h2>
            <p style="font-size: 16px; color: #5c3d46; line-height: 1.5;">
              Người nhận hình phạt ngẫu nhiên: <strong>${recipientName}</strong> 💀
            </p>
            <div style="background: #f5f5f5; padding: 15px; border-radius: 8px; border: 1px solid #ddd; font-size: 16px; font-weight: bold; color: #333; margin-top: 15px;">
              ⚡ "${selectedItem}"
            </div>
          </div>
        `;

        if (process.env.USER1_TELEGRAM_CHAT_ID) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, body, status, attempts) VALUES ('TELEGRAM', ?, ?, 'PENDING', 0)`).run(process.env.USER1_TELEGRAM_CHAT_ID, tgBody);
        }
        if (process.env.USER1_EMAIL) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, subject, body, status, attempts) VALUES ('EMAIL', ?, ?, ?, 'PENDING', 0)`).run(process.env.USER1_EMAIL, 'Bùm! Cảnh cáo phạt bom 💀', emailBody);
        }

        if (process.env.USER2_TELEGRAM_CHAT_ID) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, body, status, attempts) VALUES ('TELEGRAM', ?, ?, 'PENDING', 0)`).run(process.env.USER2_TELEGRAM_CHAT_ID, tgBody);
        }
        if (process.env.USER2_EMAIL) {
          await db.prepare(`INSERT INTO notification_queue (type, recipient, subject, body, status, attempts) VALUES ('EMAIL', ?, ?, ?, 'PENDING', 0)`).run(process.env.USER2_EMAIL, 'Bùm! Cảnh cáo phạt bom 💀', emailBody);
        }
      }

      // Reset click counts in local variables
      clicksUser1 = 0;
      clicksUser2 = 0;

      // Process queue asynchronously
      processQueue().catch(err => console.error('Error background-processing queue:', err));
    }

    // 3. Save all changes back to database
    await db.prepare('UPDATE reward_punishment SET value = ? WHERE key = ?').run(String(level), keyLevel);
    await db.prepare('UPDATE reward_punishment SET value = ? WHERE key = ?').run(user.name, keyClicker);
    await db.prepare('UPDATE reward_punishment SET value = ? WHERE key = ?').run(String(clicksUser1), keyClickUser1);
    await db.prepare('UPDATE reward_punishment SET value = ? WHERE key = ?').run(String(clicksUser2), keyClickUser2);

    return NextResponse.json({
      success: true,
      level,
      last_clicker: user.name,
      triggerEffect,
      recipient: recipientName,
      reward: selectedItem,
    });
  } catch (error) {
    console.error('Error updating reward-punishment state:', error);
    return NextResponse.json({ error: 'Lỗi cập nhật trạng thái' }, { status: 500 });
  }
}
