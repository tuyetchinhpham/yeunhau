import db from './db';
import nodemailer from 'nodemailer';

// Helper to add a notification to the database queue
export async function enqueueNotification({ type, recipient, subject = null, body }) {
  const stmt = db.prepare(`
    INSERT INTO notification_queue (type, recipient, subject, body, status, attempts)
    VALUES (?, ?, ?, ?, 'PENDING', 0)
  `);
  return await stmt.run(type, recipient, subject, body);
}

// Background processor for the queue
let isProcessing = false;

export async function processQueue() {
  if (isProcessing) return;
  isProcessing = true;

  try {
    // 0. Perform Daily Anniversary Check (Notify 1 day before)
    try {
      const todayStr = new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD
      const lastCheckRow = await db.prepare('SELECT value FROM reward_punishment WHERE key = ?').get('last_anniversary_check');
      const lastCheck = lastCheckRow?.value || '';

      if (lastCheck !== todayStr) {
        // Update database immediately to lock this day
        await db.prepare("UPDATE reward_punishment SET value = ? WHERE key = ?").run(todayStr, 'last_anniversary_check');

        // Calculate tomorrow's date
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const tomorrowMonth = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const tomorrowDay = String(tomorrow.getDate()).padStart(2, '0');
        const tomorrowMMDD = `${tomorrowMonth}-${tomorrowDay}`; // MM-DD

        // Scan all anniversaries
        const anniversaries = await db.prepare('SELECT * FROM anniversaries').all();
        const currentYear = tomorrow.getFullYear();

        for (const anniv of anniversaries) {
          // Check match (anniv.date is in YYYY-MM-DD format)
          const match = anniv.date.match(/\d{4}-(\d{2}-\d{2})/);
          if (!match) continue;
          const annivMMDD = match[1];

          if (annivMMDD === tomorrowMMDD) {
            // Check log
            const logExists = await db.prepare('SELECT 1 FROM anniversary_reminders_log WHERE anniversary_id = ? AND year = ?').get(anniv.id, currentYear);
            if (!logExists) {
              // Message content
              const tgBody = `🔔 <b>Nhắc nhở ngày kỷ niệm!</b>\n\nNgày mai (${tomorrowDay}/${tomorrowMonth}) là ngày lễ đặc biệt: <b>${anniv.icon} ${anniv.title}</b> đó nha! Hãy chuẩn bị quà hoặc lời chúc thật ngọt ngào cho đối phương nhé! 💖`;
              const emailBody = `
                <div style="font-family: sans-serif; padding: 25px; border: 2px dashed #ff8fa3; border-radius: 15px; background-color: #fff0f5; text-align: center; max-width: 450px; margin: 0 auto;">
                  <span style="font-size: 50px;">🔔</span>
                  <h2 style="color: #ff4d6d; margin-top: 10px;">Ngày mai có Sự Kiện Đặc Biệt!</h2>
                  <p style="font-size: 16px; color: #5c3d46; line-height: 1.5;">
                    Ngày mai (${tomorrowDay}/${tomorrowMonth}) là ngày lễ: <strong>${anniv.icon} ${anniv.title}</strong> đó! 🥰
                  </p>
                  <div style="margin-top: 20px; font-size: 14px; color: #db7093; font-weight: 600;">
                    Đừng quên chuẩn bị điều bất ngờ ngọt ngào cho nửa kia của mình nhé! 🎁💖
                  </div>
                </div>
              `;

              // Queue for User 1
              if (process.env.USER1_TELEGRAM_CHAT_ID) {
                await db.prepare(`INSERT INTO notification_queue (type, recipient, body, status, attempts) VALUES ('TELEGRAM', ?, ?, 'PENDING', 0)`).run(process.env.USER1_TELEGRAM_CHAT_ID, tgBody);
              }
              if (process.env.USER1_EMAIL) {
                await db.prepare(`INSERT INTO notification_queue (type, recipient, subject, body, status, attempts) VALUES ('EMAIL', ?, ?, ?, 'PENDING', 0)`).run(process.env.USER1_EMAIL, `Nhắc nhở ngày kỷ niệm ngày mai: ${anniv.title}! 🔔`, emailBody);
              }

              // Queue for User 2
              if (process.env.USER2_TELEGRAM_CHAT_ID) {
                await db.prepare(`INSERT INTO notification_queue (type, recipient, body, status, attempts) VALUES ('TELEGRAM', ?, ?, 'PENDING', 0)`).run(process.env.USER2_TELEGRAM_CHAT_ID, tgBody);
              }
              if (process.env.USER2_EMAIL) {
                await db.prepare(`INSERT INTO notification_queue (type, recipient, subject, body, status, attempts) VALUES ('EMAIL', ?, ?, ?, 'PENDING', 0)`).run(process.env.USER2_EMAIL, `Nhắc nhở ngày kỷ niệm ngày mai: ${anniv.title}! 🔔`, emailBody);
              }

              // Log
              await db.prepare('INSERT INTO anniversary_reminders_log (anniversary_id, year) VALUES (?, ?)').run(anniv.id, currentYear);
            }
          }
        }
      }
    } catch (schedErr) {
      console.error('Error scanning anniversaries for notifications:', schedErr);
    }

    // Select pending and retriable failed notifications
    const pending = await db.prepare(`
      SELECT * FROM notification_queue 
      WHERE status = 'PENDING' OR (status = 'FAILED' AND attempts < 5)
      LIMIT 10
    `).all();

    for (const job of pending) {
      // Mark as processing
      await db.prepare(`UPDATE notification_queue SET status = 'PROCESSING', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(job.id);
      
      const attempts = job.attempts + 1;
      let success = false;
      let errorMsg = null;

      try {
        if (job.type === 'EMAIL') {
          success = await sendEmail(job.recipient, job.subject, job.body);
        } else if (job.type === 'TELEGRAM') {
          success = await sendTelegram(job.recipient, job.body);
        }
      } catch (err) {
        errorMsg = err.message || String(err);
      }

      if (success) {
        await db.prepare(`
          UPDATE notification_queue 
          SET status = 'SENT', attempts = ?, updated_at = CURRENT_TIMESTAMP 
          WHERE id = ?
        `).run(attempts, job.id);
      } else {
        const nextStatus = attempts >= 5 ? 'FAILED' : 'PENDING';
        await db.prepare(`
          UPDATE notification_queue 
          SET status = ?, attempts = ?, error_message = ?, updated_at = CURRENT_TIMESTAMP 
          WHERE id = ?
        `).run(nextStatus, attempts, errorMsg || 'Unknown error', job.id);
      }
    }
  } catch (error) {
    console.error('Error in processQueue:', error);
  } finally {
    isProcessing = false;
  }
}

// Transmit Email helper
async function sendEmail(to, subject, htmlContent) {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!user || !pass || pass.trim() === '') {
    throw new Error('SMTP credentials not fully configured in .env');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  const info = await transporter.sendMail({
    from: `"Yêu Nhau App" <${user}>`,
    to,
    subject: subject || 'Lời nhắn ngọt ngào từ Yêu Nhau 💖',
    html: htmlContent,
  });

  return !!info.messageId;
}

// Transmit Telegram helper
async function sendTelegram(chatId, text) {
  let botToken = process.env.USER1_TELEGRAM_BOT_TOKEN;
  
  if (String(chatId) === String(process.env.USER2_TELEGRAM_CHAT_ID)) {
    botToken = process.env.USER2_TELEGRAM_BOT_TOKEN;
  } else if (String(chatId) === String(process.env.USER1_TELEGRAM_CHAT_ID)) {
    botToken = process.env.USER1_TELEGRAM_BOT_TOKEN;
  }

  if (!botToken) {
    throw new Error('Telegram bot token not configured in .env');
  }

  const url = `https://api.telegram.org/bot${botToken}/sendMessage`;
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: 'HTML',
    }),
  });

  const data = await response.json();
  if (!response.ok || !data.ok) {
    throw new Error(data.description || 'Telegram API returned an error');
  }

  return true;
}

// Start a background poller every 5 seconds on the server to process the queue
if (typeof window === 'undefined') {
  setInterval(() => {
    processQueue().catch(err => console.error('Error in background processQueue:', err));
  }, 5000);
}
